import test from 'node:test';import assert from 'node:assert/strict';
import {catalog} from '../webpages/apps/tcg/shared/cards.js';
import {characterPortraitCards,galleryURL} from '../webpages/apps/tcg/shared/character-tags.js';
import {cardThemeCSS,cardThemeSheets,cardThemeVersion} from '../webpages/apps/tcg/shared/card-theme.js';
import {safeLobbyURL,returnFromDuel,listenForDuelReturn} from '../webpages/apps/tcg/game/navigation.js';
test('character profile previews contain only character cards and link to a matching gallery filter',()=>{
 const cards=characterPortraitCards(Object.values(catalog),'C10');assert.ok(cards.some(c=>c.id==='kiara'));assert.ok(cards.every(c=>c.type==='character'));assert.ok(cards.every(c=>c.characterTags.includes('C10')));assert.match(galleryURL('C10','kiara','character'),/character=C10&card=kiara&type=character/);
});
test('the image printer loads one complete current theme independent of host stylesheets, retries failures and shares the bundle',async()=>{
 await assert.rejects(cardThemeCSS(async()=>({ok:false})),/Card styles/);
 const requests=[],fetcher=async path=>{requests.push(path);return{ok:true,text:async()=>path};};const [a,b]=await Promise.all([cardThemeCSS(fetcher),cardThemeCSS(fetcher)]);assert.equal(a,b);assert.deepEqual(requests,cardThemeSheets.map(path=>path+'?v='+cardThemeVersion));assert.match(a,/formatter.css/);assert.match(a,/card-face.css/);
});
test('returning from a duel notifies its original lobby, closes its tab and has a safe fallback for direct-open tabs',()=>{
 const calls=[],host={location:{origin:'https://example.org',replace:url=>calls.push(['replace',url])},close:()=>calls.push(['close']),setTimeout:fn=>fn()};
 class Channel{constructor(name){calls.push(['channel',name]);}postMessage(data){calls.push(['message',data]);}close(){calls.push(['channel-close']);}}
 returnFromDuel({token:'duel-42',returnTo:'https://evil.example/',host,Channel});assert.ok(calls.some(c=>c[0]==='close'));assert.ok(calls.some(c=>c[0]==='message'&&c[1]==='return'));assert.deepEqual(calls.at(-1),['replace','https://example.org/webpages/apps/tcg/#play']);assert.equal(safeLobbyURL('/webpages/apps/tcg/#play','https://example.org'),'https://example.org/webpages/apps/tcg/#play');
});
test('only the corresponding return channel resets a launcher and messaging is optional',()=>{
 let returned=0,closed=0;class Channel{constructor(name){this.name=name;}close(){closed++;}}
 const channel=listenForDuelReturn('one',()=>returned++,Channel);assert.equal(channel.name,'tcg-return-one');channel.onmessage({data:'other'});assert.equal(returned,0);channel.onmessage({data:'return'});assert.equal(returned,1);assert.equal(closed,1);assert.equal(listenForDuelReturn('one',()=>{},null),null);
});
