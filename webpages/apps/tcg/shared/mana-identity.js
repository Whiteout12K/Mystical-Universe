// Element counts pay the cost; element membership determines attachment identity.
export const manaElements=['colorless','light','shadow','fire','water','wind','earth'];
const colored=manaElements.filter(element=>element!=='colorless');
const data=card=>card?.game||card||{};
export const manaIdentity=card=>{const d=data(card);return colored.filter(element=>(d.cost?.[element]||0)>0);};
export function skillIdentity(card){const d=data(card),identity=manaIdentity(d);return identity.length?identity:colored.includes(d.affinity)?[d.affinity]:[];}
export function canAttachSkill(skill,character){const s=data(skill),c=data(character);return s.type==='skill'&&!s.spellMode&&c.type==='character'&&skillIdentity(s).every(element=>manaIdentity(c).includes(element));}
export function skillIdentityText(skill){if(data(skill).spellMode)return data(skill).spellMode==='mage'?'Mage · Pay to cast once, then discard. Does not attach.':'Sage · Pay to place between fields. Its aura affects both sides.';const elements=skillIdentity(skill);return elements.length?'Requires '+elements.map(e=>'['+e[0].toUpperCase()+e.slice(1)+']').join(' + ')+' in the character’s mana cost.':'No elemental identity restriction.';}
