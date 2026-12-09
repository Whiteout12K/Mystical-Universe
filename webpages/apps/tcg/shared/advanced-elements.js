// TCG adaptations of ML Game lore. Sub-elements keep their parent mana identity.
export const subElements={'true-light':{name:'True Light',parent:'light',auraBonus:1},lightning:{name:'Lightning',parent:'wind',status:'charged',amount:1},glass:{name:'Glass',parent:'water',status:'marked',amount:1,selfShield:1},ice:{name:'Ice',parent:'water',status:'midnight-frost',amount:0},plant:{name:'Plant',parent:'earth',heal:1}};
const colors=['colorless','light','water','fire','wind','shadow','earth'];
export function advancedElementError(d){
 if(d.subElement&&(!subElements[d.subElement]||subElements[d.subElement].parent!==d.affinity))return 'Choose a sub-element matching the attack’s parent element.';
 if(d.overcharge){const o=d.overcharge;if(!o.cost||!Object.keys(o.cost).length||Object.entries(o.cost).some(([k,v])=>!colors.includes(k)||!Number.isInteger(v)||v<0)||!Object.values(o.cost).some(v=>v>0)||!Number.isInteger(o.bonus)||o.bonus<1||o.bonus>5)return 'Overcharge needs a positive mana cost and 1–5 bonus damage.';}
 if(d.resonance&&(!colors.includes(d.resonance.from)||d.resonance.from==='colorless'||d.resonance.from===d.affinity||!Number.isInteger(d.resonance.bonus)||d.resonance.bonus<1||d.resonance.bonus>3))return 'Resonance needs a different colored element and 1–3 bonus damage.';
 if(d.awakening&&(d.type!=='skill'||d.spellMode||typeof d.awakening.characterId!=='string'||!d.awakening.characterId.trim()||!d.awakening.characterName||Object.entries(d.awakening.stats||{}).some(([k,v])=>!['atk','def','int'].includes(k)||!Number.isInteger(v)||v<0||v>4)))return 'An awakening needs its character ID, display name and whole ATK/DEF/INT bonuses from 0–4.';
 return '';
}
export function resonanceBonus(player,d,turn){return d.resonance&&player.elementSequence?.turn===turn&&!player.elementSequence.resonated&&player.elementSequence.last===d.resonance.from?d.resonance.bonus:0;}
export function advancedAttackText(d){const lines=[];
 if(d.subElement){const s=subElements[d.subElement];if(s)lines.push('['+s.name+'] (['+s.parent+']): '+(s.auraBonus?'+1 damage against an elemental aura.':s.heal?'restore 1 HP to self on attack.':s.selfShield?'on hit, apply 1 [Marked] and gain 1 Shield until your next turn.':s.status==='charged'?'on hit, apply 1 [Charged], or 2 with [Water] resonance.':'on hit, apply [Midnight Frost] for 2 rounds.'));}
 if(d.overcharge)lines.push('Overcharge: you may pay '+Object.entries(d.overcharge.cost).map(([k,v])=>v+' ['+k+']').join(' + ')+' extra mana for +'+d.overcharge.bonus+' damage.');
 if(d.resonance)lines.push('Element Resonance: if your previous attack this turn was ['+d.resonance.from+'], gain +'+d.resonance.bonus+' damage. One resonance per turn.');
 return lines.join(' ');
}
export function awakeningText(d){const a=d.awakening;return 'Only '+a.characterName+' can awaken with this Skill. One awakening per character per match. '+Object.entries(a.stats||{}).map(([k,v])=>'+'+v+' '+k.toUpperCase()).join(', ')+'. Bonuses remain while attached; this Skill also provides its printed attack.';}

export const subElementDamage=(pending,target)=>pending.subElement==='true-light'&&(target.statuses||[]).some(s=>['burn','scorch','charged','electrocute','frozen','midnight-frost'].includes(s.id))?1:0;
