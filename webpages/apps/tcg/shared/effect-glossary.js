import {elementEffectInfo} from './element-effects.js';
import {reactionDescriptions} from './reaction-descriptions.js';
import {findReaction,reactionSources} from './reaction-index.js';
import database from '../tcg-cards.json' with {type:'json'};
import {statusCodex,statusIdFromName,addedStatusAbilities,statusRuleText,statusRules} from './status-codex.js';
import {subElements} from './advanced-elements.js';
import {abilityText} from './abilities.js';
import {effectText,statusText} from './effect-text.js';
import {elements} from './elements.js';
import {triggerSentence,statusWording} from './ability-explain.js';
const extra={
 bastion:['Bastion','A named stat buff. Its source card sets the stat changes and duration.'],
 'element resistance':['Element Resistance','Reduce incoming damage of the specified element by X, to a minimum of zero. Other elements are unaffected. The source card sets the element, amount and duration.'],
 'element boost':['Element Boost','Increases attack damage only for the element named by the source card. The source states the amount and duration.'],
 weakened:['Weakened','Reduces attack damage only for the named element. The source states the amount and duration.'],
 vulnerable:['Vulnerable','Increases incoming attack damage from one element. The card applying it sets the element, amount and duration.'],
 grounded:['Grounded','A named defense buff. Read the source card for its DEF bonus and duration.'],
 regrowth:['Regrowth','A named healing and defense effect. Read the source card for its values and duration.'],
};
export const extraEffectNames=Object.values(extra).map(d=>d[0]);
export const effectGlossaryNames=[...new Set([...Object.values(statusCodex).map(d=>d.name),...Object.keys(statusCodex).map(id=>id.replace(/-/g,' ')),...Object.values(subElements).map(d=>d.name),...Object.values(extra).map(d=>d[0])])];
const descriptions={...database.effectDescriptions};
export function configureEffectDescriptions(value={}){for(const key of Object.keys(descriptions))delete descriptions[key];Object.assign(descriptions,value);}
export function glossaryEntry(text){
 const base=baseEntry(text);if(!base)return null;
 return {...base,description:descriptions[base.name.toLowerCase()]||base.description};
}
function baseEntry(text){
 const name=String(text).match(/\[([^\]]+)\]/)?.[1]||String(text),key=name.trim().toLowerCase(),id=statusIdFromName(key),status=statusCodex[id];
 if(status)return {name:status.name,description:status.description+(addedStatusAbilities(status.id).length?' '+addedStatusAbilities(status.id).map(a=>triggerSentence(a,{status:true})+': '+statusWording(abilityText(a))).join(' '):'')};
 const sub=subElements[key.replace(/ /g,'-')];if(sub)return {name:sub.name,description:sub.name+' is a sub-element of ['+sub.parent+']. It uses that element’s mana, attachment identity and attack modifiers. '+(sub.auraBonus?'Deal +1 damage to a target carrying Burn, Scorch, Charged, Electrocute, Frozen or Midnight Frost.':sub.heal?'Restore 1 HP to self when declaring this attack.':sub.selfShield?'After dealing damage, apply 1 [Marked] and gain 1 Shield until your next turn. Following a Wind attack can trigger its printed Element Resonance.':sub.status==='charged'?'After dealing damage, apply 1 [Charged], or 2 when this attack activates Water-to-Wind Element Resonance.':'After dealing damage, apply [Midnight Frost] for 2 turns.')};
 const modifier=elementEffectInfo(name);if(modifier)return modifier;
 if(extra[key])return {name:extra[key][0],description:extra[key][1]};return null;
}
const effectContexts=new WeakMap();
export function setEffectContext(root,definitions){effectContexts.set(root,definitions);}
function effectContext(element){for(let node=element;node;node=node.parentElement)if(effectContexts.has(node))return effectContexts.get(node);return [];}
const modifiers={'element boost':'element-buff',weakened:'element-weaken','element resistance':'element-resistance',vulnerable:'element-vulnerable'};
function applicationDetails(name,definitions){
 const id=statusIdFromName(name),key=name.toLowerCase(),modifier=elementEffectInfo(name),lines=new Set();
 function visitEffect(effect,target,source){
  let detail='';
  if(effect.type==='status'&&effect.id===id)detail=statusText(effect);
  if(effect.type===modifiers[key]||modifier&&modifier.type===effect.type&&modifier.affinity===effect.affinity||effect.label?.toLowerCase()===key)detail=effectText(effect,target).replace(/^\[[^\]]+\]:\s*/,'');
  if(detail)lines.add(source+': '+detail);
  if(effect.type==='summon-minions')visit(effect,effect.name||'Construct');
 }
 function visit(definition,source){
  for(const a of definition.abilities||[])if(!a.elementReaction)for(const effect of a.effects||[])visitEffect(effect,a.target,a.name||source);
  for(const a of definition.attacks||[])for(const effect of a.onHit||[])visitEffect(effect,'event-target',a.name||source);
  for(const effect of definition.onHit||[])visitEffect(effect,'event-target',source);
 }
 for(const card of definitions)if(card)visit(card,card.name||'This card');
 return [...lines];
}
export function effectPopupDetails(name,context=[]){
 const known=glossaryEntry(name),reactions=reactionDescriptions(name,context,{full:true});
 if(!reactions.length&&!known&&findReaction(name))reactions.push(...reactionDescriptions(name,reactionSources(),{full:true}));
 const applications=applicationDetails(known?.name||name,context);
 if(!known&&!reactions.length&&!applications.length)return null;
 const status=statusCodex[statusIdFromName(name)],text=[];
 if(reactions.length)text.push(...reactions);
 if(known)text.push([reactions.length&&status?'['+status.name+'] status.':'',known.description,...(status&&(status.id!=='crit'||applications.length)?statusRuleText(statusRules(status.id)):[])].filter(Boolean).join(' '));
 text.push(...applications);
 return {name:known?.name||findReaction(name)?.name||name,text:text.join('\n\n'),reaction:reactions.length>0};
}
export function bindEffectGlossary(root,open,{exclude=''}={}){
 for(const element of root.querySelectorAll('.tcg-term,[class*="tcg-status-"]')){
  const bracket=element.textContent.match(/\[([^\]]+)\]/);if(!bracket||element.querySelector('.tcg-effect-help')||element.closest('button,[role="button"],.maker-shell'))continue;
  const raw=bracket[1],known=glossaryEntry(raw),reaction=findReaction(raw);
  if(bracket[0].toLowerCase()===exclude.toLowerCase())continue;
  if(!known&&!reaction&&elements.includes(raw.toLowerCase()))continue;
  if(!known&&!reaction&&!applicationDetails(raw,effectContext(element)).length)continue;
  const target=bracketTarget(element,bracket.index,bracket[0].length);
  target.tabIndex=0;target.setAttribute('role','button');target.classList.add('tcg-effect-help');target.title='Explain ['+(known?.name||reaction?.name||raw)+']';
  const explain=e=>{e.preventDefault();e.stopPropagation();const context=effectContext(target),detail=effectPopupDetails(raw,context);if(detail)open('['+detail.name+']',detail.text,{reaction:detail.reaction,context});};target.onclick=explain;target.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')explain(e);};
 }
}

function bracketTarget(element,start,length){
 if(start===0&&length===element.textContent.length)return element;
 const walker=document.createTreeWalker(element,NodeFilter.SHOW_TEXT);let offset=0,first,last;
 while(walker.nextNode()){const node=walker.currentNode,end=offset+node.textContent.length;if(!first&&start<end)first=[node,start-offset];if(start+length<=end){last=[node,start+length-offset];break;}offset=end;}
 if(!first||!last)return element;const range=document.createRange();range.setStart(...first);range.setEnd(...last);const link=document.createElement('span');link.append(range.extractContents());range.insertNode(link);return link;
}
