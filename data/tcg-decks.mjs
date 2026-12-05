export const maxTCGDecks=10;
// Shared guard for browser saves, local D1 and hosted D1 profiles.
export function tcgDecksError(records){
 if(records===undefined)return '';
 if(!Array.isArray(records)||records.length>maxTCGDecks)return 'A profile can save up to 10 decks.';
 const ids=new Set(),validId=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(value);
 for(const deck of records){
  if(!deck||!validId(deck.id)||ids.has(deck.id)||typeof deck.name!=='string'||!deck.name.trim()||deck.name.length>60||!validId(deck.leader)||!validId(deck.district)||!Array.isArray(deck.deck)||deck.deck.length!==39||!deck.deck.includes(deck.leader))return 'Choose a valid 40-card deck, leader, district and name.';
  ids.add(deck.id);const counts=new Map();
  for(const id of deck.deck){
   if(!validId(id))return 'Choose a valid card.';
   const count=(counts.get(id)||0)+1;counts.set(id,count);
   if(count>2)return 'Each card may appear at most twice.';
  }
 }
 return '';
}
