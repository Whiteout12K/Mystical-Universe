import {catalog} from './cards.js';
import {inspectDeck} from '../game/features/deck-insights.js';
export function validateOnlineDeck(input){
 if(!input||!Array.isArray(input.deck)||input.deck.length>40)throw Error('Import a deck with a Leader, District, and 39 selected cards.');
 const deck={id:typeof input.id==='string'?input.id.slice(0,80):'imported',name:String(input.name||input.deckName||'Imported Deck').trim().slice(0,60),leader:input.leader,district:input.district,deck:[...input.deck]};
 if(deck.deck.length===40&&deck.deck.includes(deck.district))deck.deck.splice(deck.deck.indexOf(deck.district),1);
 if(!deck.deck.every(id=>typeof id==='string'&&Object.hasOwn(catalog,id))||!Object.hasOwn(catalog,deck.leader)||!Object.hasOwn(catalog,deck.district))throw Error('This deck contains cards that are not in the current online library.');
 const error=inspectDeck(deck).errors[0];if(error)throw Error(error);return deck;
}
export function exportDeckCode(input){const d=validateOnlineDeck(input);return 'MLD1.'+btoa(unescape(encodeURIComponent(JSON.stringify(d))));}
export function importDeckCode(text){
 if(typeof text!=='string'||text.length>16384)throw Error('Deck import is too large.');
 try{const source=text.trim(),data=JSON.parse(source.startsWith('MLD1.')?decodeURIComponent(escape(atob(source.slice(5)))):source);return validateOnlineDeck(data);}catch(error){if(error instanceof SyntaxError)throw Error('Paste a valid MLD1 deck code or deck JSON file.');throw error;}
}
