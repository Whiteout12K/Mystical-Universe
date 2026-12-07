import test from 'node:test';import assert from 'node:assert/strict';
import {ProfileDeckStorage} from '../webpages/apps/tcg/game/deck-profile.js';
import {saveDeck,readDecks} from '../webpages/apps/tcg/game/deck-tools.js';
import {deckPresets} from '../webpages/apps/tcg/shared/cards.js';
import {tcgDecksError} from '../data/tcg-decks.mjs';
import {titleCaseBrackets} from '../webpages/apps/tcg/shared/formatter.js';
import {confirmTurn} from '../webpages/apps/tcg/game/turn-confirm.js';
const memory=()=>{const data=new Map();return{getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};};
function profile({connected=false,request}={}){
 const account={id:'local-one',mode:'local',username:'One',userId:42,connected};let active=account,record={data:{gold:123,tcg_decks:[]},revision:'revision-one',dirty:false};
 const store={localAccount:()=>active,record:()=>record,stage:(a,data)=>record={...record,data,dirty:true},markUploaded:(a,sent,revision)=>record={...record,revision,dirty:false}};
 const storage=new ProfileDeckStorage({storage:memory(),loadSession:async()=>account,playerStore:()=>store,request});
 return{storage,record:()=>record,switchProfile:()=>active={...account,id:'two'}};
}
test('guest and profile decks stay separate, with ten slots and overwrite allowed at capacity',async()=>{
 const local=memory(),guest=new ProfileDeckStorage({storage:local,loadSession:async()=>null,playerStore:()=>({localAccount:()=>null})});await guest.initialize();
 for(let i=0;i<10;i++)saveDeck(guest,deckPresets[0],{name:'Deck '+i});assert.equal(readDecks(guest).length,10);assert.throws(()=>saveDeck(guest,deckPresets[0]),/10 decks/);
 const first=readDecks(guest)[0];saveDeck(guest,deckPresets[0],{id:first.id,name:'Revised'});assert.equal(readDecks(guest).length,10);
 const own=profile();await own.storage.initialize();saveDeck(own.storage,deckPresets[0],{name:'Own'});assert.equal(readDecks(own.storage).length,1);assert.equal(readDecks(guest).length,10);assert.equal(own.record().data.gold,123);
});
test('linked local D1 and hosted D1 sync use the authenticated user id and preserve unrelated data',async()=>{
 let sent;const own=profile({connected:true,request:async(url,options)=>{sent=JSON.parse(options.body);return{ok:true,json:async()=>({success:true,revision:'revision-two'})};}});
 await own.storage.initialize();saveDeck(own.storage,deckPresets[0],{name:'Cloud Deck'});await own.storage.flush();assert.equal(sent.userId,42);assert.equal(sent.revision,'revision-one');assert.equal(sent.data.gold,123);assert.equal(sent.data.tcg_decks.length,1);assert.equal(own.record().revision,'revision-two');assert(!own.record().dirty);
});
test('sync failure retains an offline deck and profile switches reject further writes',async()=>{
 const own=profile({connected:true,request:async()=>{throw Error('offline');}});await own.storage.initialize();saveDeck(own.storage,deckPresets[0],{name:'Safe'});await own.storage.flush();assert(own.record().dirty);assert.equal(readDecks(own.storage).length,1);assert.match(own.storage.message,/offline/);own.switchProfile();assert.throws(()=>saveDeck(own.storage,deckPresets[0]),/profile changed/);
});
test('shared D1 validator rejects eleven decks, duplicate ids, and illegal counts',()=>{
 const records=Array.from({length:10},(_,i)=>({...deckPresets[0],id:'deck-'+i}));assert.equal(tcgDecksError(records),'');assert.match(tcgDecksError([...records,{...records[0],id:'extra'}]),/10 decks/);assert(tcgDecksError([records[0],records[0]]));assert(tcgDecksError([{...records[0],deck:Array(39).fill('avery')}]));
});
test('bracketed text uses title case without changing surrounding words or effects',()=>{assert.equal(titleCaseBrackets('Pay 2 [WIND] for [charged] and [SOUL LINK].'),'Pay 2 [Wind] for [Charged] and [Soul Link].');});
test('menu return uses a second-click confirmation instead of a browser dialog',()=>{
 const button={textContent:'Go Back to Menu',classList:{add(){},remove(){}},setAttribute(){}};let committed=0;const reset=confirmTurn(button,()=>committed++,{confirmation:'Confirm Go Back to Menu'});button.onclick();assert.equal(committed,0);assert.equal(button.textContent,'Confirm Go Back to Menu');button.onclick();assert.equal(committed,1);assert.equal(button.textContent,'Go Back to Menu');reset();
});

test('end turn keeps its label and commits only on the second click',()=>{
 const classes=new Set(),button={textContent:'End Turn',classList:{add:v=>classes.add(v),remove:v=>classes.delete(v)},setAttribute(){}};let committed=0;const reset=confirmTurn(button,()=>committed++,{confirmation:'End Turn'});button.onclick();assert.equal(button.textContent,'End Turn');assert(classes.has('tcg-turn-armed'));assert.equal(committed,0);button.onclick();assert.equal(committed,1);assert(!classes.has('tcg-turn-armed'));reset();
});
