import {upgradeSavedDeck} from '../shared/card-aliases.js';
import {maxTCGDecks,tcgDecksError} from '../../../../data/tcg-decks.mjs';
import {manaIdentity,skillIdentity} from '../shared/mana-identity.js';
import {catalog,deckPresets} from '../shared/cards.js';
import {validateDeck} from './engine.js';
const key='mystical-tcg-decks-v1';
export function readDecks(storage){try{const data=JSON.parse(storage.getItem(key)||'[]');return Array.isArray(data)?data.map(d=>upgradeSavedDeck(d,catalog,deckPresets)).filter(d=>d&&typeof d.id==='string'&&typeof d.name==='string'&&catalog[d.district]?.type==='district'&&Array.isArray(d.deck)&&!validateDeck(d.deck,d.leader)):[];}catch{return [];}}
export function saveDeck(storage,deck,{id='',name='My Deck'}={}){
 const error=validateDeck(deck.deck,deck.leader);if(error)throw Error(error);if(catalog[deck.district]?.type!=='district')throw Error('Choose a district.');
 const records=readDecks(storage),saved={id:id||'saved-'+crypto.randomUUID(),name:name.trim().slice(0,60)||'My Deck',leader:deck.leader,district:deck.district,deck:[...deck.deck]};
 const index=records.findIndex(d=>d.id===saved.id);if(index<0){if(records.length>=maxTCGDecks)throw Error('A profile can save up to 10 decks. Edit or delete an existing deck first.');records.push(saved);}else records[index]=saved;
 const invalid=tcgDecksError(records);if(invalid)throw Error(invalid);storage.setItem(key,JSON.stringify(records));return saved;
}
export function deleteDeck(storage,id){storage.setItem(key,JSON.stringify(readDecks(storage).filter(d=>d.id!==id)));}
export const availableDecks=storage=>[...deckPresets.map(d=>({...d,preset:true})),...readDecks(storage)];
export function deckAnalysis(deck,leader,district){
 const types={character:0,location:0,skill:0,equipment:0,district:catalog[district]?.type==='district'?1:0},curve=Array(8).fill(0),affinities={},sources={};let skippedLeader=false;
 for(const id of deck){const c=catalog[id];if(!c)continue;types[c.type]++;if(!skippedLeader&&id===leader){skippedLeader=true;continue;}
  const cost=Object.values(c.cost||{}).reduce((n,v)=>n+v,0);curve[Math.min(7,cost)]++;
  for(const [color,n]of Object.entries(c.cost||{}))if(color!=='colorless'&&n>0)affinities[color]=(affinities[color]||0)+n;
  for(const [color,n]of Object.entries(c.production||{}))if(n>0)sources[color]=(sources[color]||0)+n;
 }
 return {total:deck.length+types.district,types,curve,affinities,sources,error:validateDeck(deck,leader)};
}
export function matchingCards(cards,{query='',type='',affinity='',cost=''}={}){
 const words=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
 return cards.filter(c=>(!type||c.type===type)&&(!affinity||(c.type==='character'?manaIdentity(c):c.type==='skill'?skillIdentity(c):[c.affinity]).includes(affinity))&&(!cost||Math.min(7,Object.values(c.cost||{}).reduce((n,v)=>n+v,0))===Number(cost))&&words.every(word=>[c.name,c.type,c.subtype,c.text,c.print?.subtype,...(c.identity?.species||[]),...(c.identity?.affiliations||[]),...(c.characterTags||[])].filter(Boolean).join(' ').toLowerCase().includes(word)));
}
