import test from 'node:test';import assert from 'node:assert/strict';
import {catalog,normalizeCard} from '../webpages/apps/tcg/shared/cards.js';
import {characterCards,characterTagOptions,galleryURL} from '../webpages/apps/tcg/shared/character-tags.js';
import roster from '../images/mlg-assets/data-character.json' with {type:'json'};
import {safeLobbyURL,returnFromDuel,listenForDuelReturn} from '../webpages/apps/tcg/game/navigation.js';
test('character libraries include tagged cards of every type and gallery links keep all types available',()=>{
 const [first,second]=characterTagOptions(roster).map(([tag])=>tag);
 const typed=new Map(Object.values(catalog).map(card=>[card.type,card]));
 const tagged=[...typed.values()].map(card=>normalizeCard({...card.print,character_tags:[first,second]}));
 for(const tag of [first,second]){
  const cards=characterCards(tagged,tag);
  assert.deepEqual(new Set(cards.map(c=>c.type)),new Set(typed.keys()));
  const link=new URL(galleryURL(tag,cards[0].id),'https://example.test');
  assert.equal(link.searchParams.get('character'),tag);
  assert.equal(link.searchParams.get('type'),null);
 }
});
test('editor character choices use roster names and share a tag across alternate forms',()=>{
 const options=new Map(characterTagOptions(roster));
 for(const [id,character] of Object.entries(roster)){
  const tag=(character.base_character||id).toUpperCase();
  assert(options.get(tag)?.includes(character.name),character.name);
  if(character.base_character)assert(!options.has(id.toUpperCase()));
 }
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
