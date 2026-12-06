import {catalog} from '../shared/cards.js';
import {validateDeck} from './engine.js';
export function deckSections(deck){
 const draw=[...deck.deck],index=draw.indexOf(deck.leader);if(index>=0)draw.splice(index,1);
 return {leader:catalog[deck.leader]?.type==='character'?deck.leader:'',district:catalog[deck.district]?.type==='district'?deck.district:'',draw};
}
export function drawCopies(deck,id){return Math.max(0,deck.deck.filter(value=>value===id).length-(deck.leader===id?1:0));}
export function deckCompletionError(deck){
 if(catalog[deck.leader]?.type!=='character')return 'Choose a Character as your Leader.';
 if(catalog[deck.district]?.type!=='district')return 'Choose a District card.';
 return validateDeck(deck.deck,deck.leader);
}
export function setDeckRole(deck,id){
 const card=catalog[id];if(card?.type==='district'){deck.district=id;return;}
 if(card?.type!=='character')throw Error('Only Characters can be Leaders.');
 if(!deck.deck.includes(id)){if(deck.deck.length>=39)throw Error('Remove a card to make room for this Leader.');deck.deck.push(id);}
 deck.leader=id;
}

export function deckFromTemplate(template,name){
 const draft=structuredClone(template);const error=deckCompletionError(draft);if(error)throw Error(error);
 draft.id='';draft.name=name||template.name+' · My Deck';return draft;
}
