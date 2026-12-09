import {statusCodex,statusIdFromName} from './status-codex.js';
import {subElements} from './advanced-elements.js';
const extra={
 'element boost':['Element Boost','Increases attack damage only for the element named by the source card. The source states the amount and duration.'],
 weakened:['Weakened','Reduces attack damage only for the named element. The source states the amount and duration.'],
 resistance:['Resistance','Reduces incoming attack damage of the named element by the printed amount.'],
 vulnerable:['Vulnerable','Increases incoming attack damage of the named element by the printed amount.'],
 grounded:['Grounded','A named defense buff. Read the source card for its DEF bonus and duration.'],
 regrowth:['Regrowth','A named healing and defense effect. Read the source card for its values and duration.'],
};
export function glossaryEntry(text){
 const name=String(text).match(/\[([^\]]+)\]/)?.[1]||String(text),key=name.trim().toLowerCase(),id=statusIdFromName(key),status=statusCodex[id];
 if(status)return {name:status.name,description:status.description};
 const sub=subElements[key.replace(/ /g,'-')];if(sub)return {name:sub.name,description:sub.name+' is a sub-element of ['+sub.parent+']. It uses that element’s mana, attachment identity and attack modifiers. '+(sub.auraBonus?'Deal +1 damage to a target carrying Burn, Scorch, Charged, Electrocute, Frozen or Midnight Frost.':sub.heal?'Restore 1 HP to self when declaring this attack.':sub.selfShield?'After dealing damage, apply 1 [Marked] and gain 1 Shield until your next turn. Following a Wind attack can trigger its printed Element Resonance.':sub.status==='charged'?'After dealing damage, apply 1 [Charged], or 2 when this attack activates Water-to-Wind Element Resonance.':'After dealing damage, apply [Midnight Frost] for 2 rounds.')};
 if(extra[key])return {name:extra[key][0],description:extra[key][1]};return null;
}
export function bindEffectGlossary(root,open){
 for(const element of root.querySelectorAll('.tcg-term,[class*="tcg-status-"]')){
  const entry=glossaryEntry(element.textContent);if(!entry||element.closest('button,[role="button"]')||element.closest('.maker-shell'))continue;
  element.tabIndex=0;element.setAttribute('role','button');element.classList.add('tcg-effect-help');element.title='Explain '+entry.name;
  const explain=e=>{e.preventDefault();e.stopPropagation();open(entry.name,entry.description);};element.onclick=explain;element.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')explain(e);};
 }
}
