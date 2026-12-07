import {statusCodex} from '../shared/status-codex.js';
import {statusLabels} from '../shared/modifiers.js';

// Describe actual instance data, including custom modifiers, without card-specific rules.
export function effectDetails(unit,label){
 for(const status of unit.statuses||[]){
  if(statusLabels({statuses:[status]},{includeShield:false,includeStats:false})[0]!==label)continue;
  const definition=statusCodex[status.id];
  return (definition?.description||'A custom status applied by a card effect.').replace(/\bX\b/g,String(status.amount??0))+' '+(status.id==='infinity-beans'?'Permanent.':status.turns+' affected turn(s) remaining.');
 }
 for(const modifier of unit.modifiers||[]){
  if(!statusLabels({modifiers:[modifier]},{includeShield:false,includeStats:false}).includes(label))continue;
  let text;
  if(modifier.kind==='element')text='['+modifier.affinity+'] attacks deal '+Math.abs(modifier.amount)+' '+(modifier.amount<0?'less':'more')+' damage.';
  else if(modifier.kind==='element-defense')text='Incoming ['+modifier.affinity+'] attack damage is '+(modifier.amount<0?'increased':'reduced')+' by '+Math.abs(modifier.amount)+'.';
  else text=Object.entries(modifier.stats||{}).map(([stat,amount])=>(amount>=0?'+':'')+amount+' '+stat.toUpperCase()).join(', ')+'.';
  return text+' '+(modifier.duration==='permanent'?'Permanent.':'Expires according to the source card’s duration.');
 }
 return 'An effect applied by a card. Open its source card to see its rules.';
}

export function bindEffectGlossary(root,open){
 for(const element of root.querySelectorAll('[class*="tcg-status-"]')){
  const definition=Object.values(statusCodex).find(d=>element.classList.contains('tcg-status-'+d.id));
  if(!definition||element.closest('button'))continue;
  element.tabIndex=0;element.setAttribute('role','button');element.title='Explain '+definition.name;
  const explain=e=>{e.preventDefault();e.stopPropagation();open(definition.name,definition.description);};
  element.onclick=explain;element.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')explain(e);};
 }
}
