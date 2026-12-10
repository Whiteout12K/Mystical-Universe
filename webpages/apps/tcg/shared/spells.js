export const isSpell=card=>card?.type==='skill'&&['mage','sage'].includes(card.spellMode);
export const isAttackSkill=card=>card?.type==='skill'&&!isSpell(card);
// An attachable Skill can drop its own attack (noAttack) and keep only its other effects.
export const skillHasAttack=card=>isAttackSkill(card)&&!card.noAttack;
export function refreshSageAuras(game,catalog){
 const auras=game.players.flatMap(p=>(p.spells||[]).filter(s=>catalog[s.id]?.spellMode==='sage').map(s=>catalog[s.id].sageAura).filter(Boolean));
 for(const p of game.players)p.globalAuras=auras;
}
export const sageAttackBonus=(player,affinity)=>(player.globalAuras||[]).filter(a=>a.affinity===affinity).reduce((n,a)=>n+(a.amount||0),0);
export function spellDefinitionError(d){
 if(!d.spellMode)return '';
 if(d.type!=='skill'||!['mage','sage'].includes(d.spellMode))return 'Choose Attack, Mage or Sage skill mode.';
 if(d.spellMode==='mage'&&!d.abilities?.length)return 'A Mage needs an ability to resolve.';
 if(d.sageAura){const a=d.sageAura;if(a.affinity&&!['colorless','water','wind','shadow','fire','light','earth'].includes(a.affinity))return 'Choose a supported Sage element.';if(a.amount!==undefined&&(!Number.isInteger(a.amount)||Math.abs(a.amount)>100))return 'Use a whole Sage bonus between -100 and 100.';if(Object.entries(a.stats||{}).some(([k,v])=>!['atk','def','int'].includes(k)||!Number.isInteger(v)))return 'Shared stat auras support whole ATK, DEF and INT changes.';}
 if(d.spellMode==='sage'&&!d.sageAura&&!d.abilities?.length)return 'A Sage needs a shared aura or an ability.';
 return '';
}
