// Online rooms follow the website's current card file without redeploying the worker.
import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog,cardDatabase,deckPresets} from '../webpages/apps/tcg/shared/cards.js';
import {useRoomLibrary,latestLibrary} from '../workers/tcg-rooms/src/card-library.js';
import {newRoom,setParticipant,applyRoomCommand,projectGame} from '../workers/tcg-rooms/src/game-room.js';
const site=structuredClone(cardDatabase),leader=deckPresets[0].deck.find(id=>catalog[id]?.type==='character');
const key=Object.entries(site.cards).find(([,c])=>c.game?.id===leader)[0];
site.cards[key]={...site.cards[key],name:'Renamed On The Website'};
const served=db=>async url=>{assert.match(url,/\/webpages\/apps\/tcg\/tcg-cards\.json$/);return new Response(JSON.stringify(db),{status:200,headers:{'Content-Type':'application/json'}});};
test('a room uses the cards the website serves, and keeps its own snapshot',async()=>{
 const latest=await latestLibrary('https://example.test',{fetcher:served(site),now:1});
 assert.equal(latest.cards[key].name,'Renamed On The Website');
 useRoomLibrary(latest);assert.equal(catalog[leader].name,'Renamed On The Website','room A sees the website’s edit');
 useRoomLibrary(null);assert.notEqual(catalog[leader].name,'Renamed On The Website','a room without a snapshot uses the bundled cards');
 useRoomLibrary(latest);assert.equal(catalog[leader].name,'Renamed On The Website');useRoomLibrary(null);
});
test('a site that cannot be reached or serves a broken file falls back safely',async()=>{
 assert.equal(await latestLibrary('https://down.test',{fetcher:async()=>new Response('nope',{status:500})}),null);
 assert.equal(await latestLibrary('https://broken.test',{fetcher:async()=>new Response('{"cards":5}',{status:200})}),null);
 assert.equal(await latestLibrary('not a url',{fetcher:served(site)}),null);
 assert(catalog[leader],'bundled cards still loaded');
});
test('starting a match rechecks the site even if it has a recently cached library',async()=>{
 const origin='https://fresh.test';
 await latestLibrary(origin,{fetcher:served(site),now:1});
 const revised=structuredClone(site);
 revised.cards[key].name='Changed after Ready';
 const latest=await latestLibrary(origin,{fetcher:served(revised),now:2,requireFresh:true});
 assert.equal(latest.cards[key].name,revised.cards[key].name);
 const unavailable=await latestLibrary(origin,{fetcher:async()=>new Response('offline',{status:503}),now:3,requireFresh:true});
 assert.equal(unavailable,null);
});
test('a full online match runs on a website library',async()=>{
 const latest=await latestLibrary('https://match.test',{fetcher:served(site),now:2});useRoomLibrary(latest);
 const host=['guest:'+'a'.repeat(64)],guest=['guest:'+'b'.repeat(64)];let serial=0,room=setParticipant(newRoom('ABCD23',host),guest).room;
 const send=(r,seat,action)=>applyRoomCommand(r,seat,{id:'l'+(++serial),revision:r.revision,action}).room;
 [deckPresets[0],deckPresets[1]].forEach((deck,seat)=>{room=send(room,seat,{kind:'configure',name:'S'+seat,deck});room=send(room,seat,{kind:'ready',ready:true});});
 assert.equal(room.status,'playing');assert(projectGame(room.game,0).players.some(p=>p.characters.some(c=>c.id===leader)));
 useRoomLibrary(null);
});
