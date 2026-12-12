import {el,button,select,recordForm,arrayForm,conditionForm,reactionConditionForm,formattedInput} from './fields.js';
import {reactionName,reactionOutcomeTypes} from '../shared/element-reactions.js';
import {links,setLinks} from './model.js';
// Reactions are added from a section's “+ Effect” control and edited inside that section.
// Their placement is remembered in the paragraph's reactionIds; they are never printed automatically.
const opened=new Set();
export const focusReaction=(entry,id)=>opened.add(entry.game.id+':'+id);
const field=(host,label,control)=>{const row=el('label','editor-field');row.append(el('span','',label),control);host.append(row);};
export const reactionRefs=row=>Array.isArray(row?.reactionIds)?row.reactionIds:[];
export function placeReaction(row,id){row.reactionIds=[...new Set([...reactionRefs(row),id])];}
export function unplaceReaction(entry,id){for(const row of entry.additional){if(!row.reactionIds)continue;row.reactionIds=row.reactionIds.filter(x=>x!==id);if(!row.reactionIds.length)delete row.reactionIds;}}
export function reactionPanel(entry,a,changed,{onRemove=null,onUnplace=null,moveControl=null}={}){
 const key=entry.game.id+':'+a.id,section=el('details','editor-effect-panel editor-link editor-reaction-panel'),summary=el('summary');
 section.open=opened.has(key);section.addEventListener('toggle',()=>section.open?opened.add(key):opened.delete(key));
 const title=el('h3','',reactionName(a.elementReaction));summary.append(title,el('span','editor-reaction-tag','Reaction'));section.append(summary);
 const effectHeading=el('legend','','2 · ['+reactionName(a.elementReaction)+'] Effect'),update=structural=>{a.name=reactionName(a.elementReaction);title.textContent=a.name;effectHeading.textContent='2 · ['+a.name+'] Effect';changed(structural);};
 const when=el('fieldset','editor-guide-step');when.append(el('legend','','1 · Trigger & Recipient'));reactionConditionForm(when,a.elementReaction,update,{description:false});
 // Who sets it off: this card's own hits, or any ally's (lets locations and supports hold reactions).
 field(when,'Who sets it off?',select([['self','This card’s hits (or its holder’s)'],['ally','Any ally’s hits']],a.triggerScope||'self','Reaction Trigger Scope',v=>{if(v==='self')delete a.triggerScope;else a.triggerScope=v;update(true);}));
 field(when,'Who receives [Name]',select([['self','This card'],['self-or-ally','The ally that hit'],['all-allies','All allies'],['leader','Your leader'],['enemy','Damaged opponent'],['all-enemies','Every enemy character']],a.target,'Reaction Recipient',v=>{a.target=v;update(true);}));field(when,'Use Limit',select([['none','Every Matching Hit'],['turn','Once Per Turn'],['summon','Once Per Summon']],a.limit||'none','Reaction Use Limit',v=>{a.limit=v;update(false);}));
 const more=el('details','editor-inline-more');more.append(el('summary','','Costs & Additional Conditions'));
 if(a.cost){recordForm(more,a.cost,update,{kind:'cost'});more.append(button('Remove Mana Cost',()=>{delete a.cost;update(true);}));}else more.append(button('+ Mana Cost',()=>{a.cost={colorless:1};update(true);}));
 if(a.condition)conditionForm(more,a.condition,(value,structural=true)=>{a.condition=value;update(structural);});else more.append(button('+ Additional Condition',()=>{a.condition={all:[]};update(true);}));
 if(a.additionalCosts||a.discardCost||a.exhaust){const costs={...(a.additionalCosts?{additionalCosts:a.additionalCosts}:{}),...(a.discardCost?{discardCost:a.discardCost}:{}),...(a.exhaust?{exhaust:a.exhaust}:{})};recordForm(more,costs,structural=>{for(const k of ['additionalCosts','discardCost','exhaust'])if(k in costs)a[k]=costs[k];else delete a[k];update(structural);});}
 when.append(more);section.append(when);
 const outcome=el('fieldset','editor-guide-step');outcome.append(effectHeading,el('p','editor-note','Only this description and these outcomes appear when [Name] is tapped. They apply to the recipient chosen above. Write [Name] in the card wording to make it tappable.'));
 const description=formattedInput(a.elementReaction.description||'','Reaction Description (Explanation Only)',v=>{a.elementReaction.description=v;update(false);},{placeholder:'Optional explanation, e.g. Gain 1 ATK and apply [Glass].'});field(outcome,'Description · explanation only',description);
 arrayForm(outcome,'effects',a.effects,update,{target:a.target,allowed:reactionOutcomeTypes});section.append(outcome);
 const tools=el('div','editor-row-actions');
 if(moveControl)tools.append(moveControl);
 if(onUnplace)tools.append(button('Move out of this section',onUnplace));
 tools.append(button('Remove Reaction',()=>{entry.game.abilities=entry.game.abilities.filter(x=>x!==a);unplaceReaction(entry,a.id);for(const row of entry.additional)setLinks(row,links(row).filter(id=>id!==a.id));onRemove?.();changed(true);}));
 section.append(tools);return section;
}
