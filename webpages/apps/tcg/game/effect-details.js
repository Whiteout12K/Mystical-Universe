import {statusCodex,statusRules,addedStatusAbilities,statusPermanent,statusKeptIds,statusPassives} from '../shared/status-codex.js';
import {nameCase} from '../shared/name-case.js';
import {statusLabels} from '../shared/modifiers.js';
import {abilityText} from '../shared/abilities.js';
import {triggerSentence,statusWording} from '../shared/ability-explain.js';

// Describe actual instance data, including custom modifiers, without card-specific rules.
export function effectDetails(unit,label){
 for(const status of unit.statuses||[]){
  if(statusLabels({statuses:[status,...(unit.statuses||[]).filter(s=>s!==status&&statusKeptIds(s.id).includes(status.id))]},{includeShield:false,includeStats:false})[0]!==label)continue;
  const definition=statusCodex[status.id];
  const extra=addedStatusAbilities(status.id).map(a=>triggerSentence(a,{status:true})+': '+statusWording(abilityText(a))).join(' ');
  return (definition?.description||'A custom status applied by a card effect.').replace(/\bX\b/g,String(status.amount??0))+(extra?' '+extra:'')+' '+(statusPermanent(status)?(statusPassives(status).some(e=>e.removeAfter)?'Lasts until it discharges or is removed.':'Permanent until removed by another effect.'):status.turns+' affected turn(s) remaining.');
 }
 for(const modifier of unit.modifiers||[]){
  if(!statusLabels({modifiers:[modifier]},{includeShield:false,includeStats:false}).includes(label))continue;
  let text;
  if(modifier.kind==='element')text='['+nameCase(modifier.affinity)+'] attacks deal '+Math.abs(modifier.amount)+' '+(modifier.amount<0?'less':'more')+' damage.';
  else if(modifier.kind==='element-resistance')text='Incoming ['+modifier.affinity+'] damage is reduced by '+modifier.amount+'.';
  else if(modifier.kind==='element-defense')text='Incoming ['+modifier.affinity+'] attack damage is '+(modifier.amount<0?'increased':'reduced')+' by '+Math.abs(modifier.amount)+'.';
  else text=Object.entries(modifier.stats||{}).map(([stat,amount])=>(amount>=0?'+':'')+amount+' '+stat.toUpperCase()).join(', ')+'.';
  return text+' '+(modifier.expires==='never'||modifier.duration==='permanent'?'Permanent.':'Expires according to the source card’s duration.');
 }
 return 'An effect applied by a card. Open its source card to see its rules.';
}

export {bindEffectGlossary} from '../shared/effect-glossary.js';
