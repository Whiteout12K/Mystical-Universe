import {identityFor} from '../shared/identity-tags.js';
import {compareCards} from '../shared/card-order.js';
import {manaIdentity,skillIdentity} from '../shared/mana-identity.js';
import {abilityText} from '../shared/abilities.js';

// Build search wording once per edit, not once per card type per keystroke.
export function libraryIndex(cards){
 return Object.entries(cards).sort((a,b)=>compareCards(a[1],b[1])).map(([id,card])=>{
  const identity=card.game.type==='character'?manaIdentity(card):card.game.type==='skill'?skillIdentity(card):[card.game.affinity];
  const subtitle=(identity.join(' + ')||'colorless')+' · '+(card.collection||id);
  const tags=identityFor(card);
  const search=[...tags.species,...tags.affiliations,id,card.name,card.category,card.subtype,card.game.affinity,identity.join(' '),card.collection,...(card.character_tags||[]),...(card.additional||[]).map(row=>(row.text||'').replace(/<[^>]*>/g,' ')),...(card.game.abilities||[]).flatMap(ability=>[ability.name,abilityText(ability),...(ability.effects||[]).map(effect=>effect.type)])].join(' ').toLowerCase();
  return {id,card,subtitle,search};
 });
}
