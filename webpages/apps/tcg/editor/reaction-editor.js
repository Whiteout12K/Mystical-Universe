import {el,button,select,input,recordForm,arrayForm,conditionForm,reactionConditionForm} from './fields.js';
import {reactionElements,reactionAbility,reactionName,reactionOutcomeTypes} from '../shared/element-reactions.js';
import {links,setLinks} from './model.js';
const opened=new Set();
export const focusReaction=(entry,id)=>opened.add(entry.game.id+':'+id);
const field=(host,label,control)=>{const row=el('label','editor-field');row.append(el('span','',label),control);host.append(row);};
export function reactionEditor(host,entry,changed){
 if(!['character','skill','equipment'].includes(entry.game.type))return;
 const panel=el('section','editor-link editor-reaction-library');panel.append(el('h3','','Reactions'),el('p','editor-note','Set up reactions here without linking a paragraph. Nothing is added to card text automatically. Add [Name] to a paragraph yourself if you want a clickable effect explanation.'));
 let selected='custom';const tools=el('div','editor-row-actions');tools.append(select([['custom','Custom Reaction'],...Object.entries(reactionElements)],selected,'Reaction Template',v=>selected=v),button('+ Reaction',()=>{const a=reactionAbility(selected);a.id+='-'+Date.now().toString(36);entry.game.abilities??=[];entry.game.abilities.push(a);opened.add(entry.game.id+':'+a.id);changed(true);}));panel.append(tools);
 for(const a of entry.game.abilities||[]){
  if(!a.elementReaction)continue;const key=entry.game.id+':'+a.id,section=el('details','editor-effect-panel editor-link'),summary=el('summary','',reactionName(a.elementReaction));section.open=opened.has(key);section.addEventListener('toggle',()=>section.open?opened.add(key):opened.delete(key));section.append(summary);
  const effectHeading=el('legend','','2 · ['+reactionName(a.elementReaction)+'] Effect'),update=structural=>{a.name=reactionName(a.elementReaction);summary.textContent=a.name;effectHeading.textContent='2 · ['+a.name+'] Effect';changed(structural);};
  const when=el('fieldset','editor-guide-step');when.append(el('legend','','1 · Trigger & Recipient'));reactionConditionForm(when,a.elementReaction,update,{description:false});
  field(when,'Who receives [Name]',select([['self','Inflictor'],['enemy','Damaged Opponent']],a.target,'Reaction Recipient',v=>{a.target=v;update(true);}));field(when,'Use Limit',select([['none','Every Matching Hit'],['turn','Once Per Turn'],['summon','Once Per Summon']],a.limit||'none','Reaction Use Limit',v=>{a.limit=v;update(false);}));
  const more=el('details','editor-inline-more');more.append(el('summary','','Costs & Additional Conditions'));
  if(a.cost){recordForm(more,a.cost,update,{kind:'cost'});more.append(button('Remove Mana Cost',()=>{delete a.cost;update(true);}));}else more.append(button('+ Mana Cost',()=>{a.cost={colorless:1};update(true);}));
  if(a.condition)conditionForm(more,a.condition,(value,structural=true)=>{a.condition=value;update(structural);});else more.append(button('+ Additional Condition',()=>{a.condition={all:[]};update(true);}));
  if(a.additionalCosts||a.discardCost||a.exhaust){const costs={...(a.additionalCosts?{additionalCosts:a.additionalCosts}:{}),...(a.discardCost?{discardCost:a.discardCost}:{}),...(a.exhaust?{exhaust:a.exhaust}:{})};recordForm(more,costs,structural=>{for(const k of ['additionalCosts','discardCost','exhaust'])if(k in costs)a[k]=costs[k];else delete a[k];update(structural);});}
  when.append(more);section.append(when);
  const outcome=el('fieldset','editor-guide-step');outcome.append(effectHeading,el('p','editor-note','Only this description and these outcomes appear when [Name] is clicked. They apply to the recipient chosen above.'));
  const description=el('textarea');description.rows=3;description.value=a.elementReaction.description||'';description.setAttribute('aria-label','Reaction Description (Explanation Only)');description.oninput=()=>{a.elementReaction.description=description.value;update(false);};field(outcome,'Description · explanation only',description);
  arrayForm(outcome,'effects',a.effects,update,{target:a.target,allowed:reactionOutcomeTypes});section.append(outcome);
  section.append(button('Remove Reaction',()=>{entry.game.abilities=entry.game.abilities.filter(x=>x!==a);for(const row of entry.additional)setLinks(row,links(row).filter(id=>id!==a.id));entry.additional=entry.additional.filter(row=>row.text||!row.generated||links(row).length||row.ruleTag||row.cardFields?.length);changed(true);}));panel.append(section);
 }
 host.append(panel);
}
