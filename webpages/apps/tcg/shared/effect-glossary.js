import {elementEffectInfo} from './element-effects.js';
import {reactionDescriptions} from './reaction-descriptions.js';
import {findReaction,reactionSources} from './reaction-index.js';
import database from '../tcg-cards.json' with {type:'json'};
import {statusCodex,statusIdFromName,addedStatusAbilities} from './status-codex.js';
import {subElements} from './advanced-elements.js';
import {abilityText} from './abilities.js';
import {triggerSentence,statusWording} from './ability-explain.js';
const extra={
 bastion:['Bastion','A named stat buff. Its source card sets the stat changes and duration.'],
 'element resistance':['Element Resistance','Reduce incoming damage of the specified element by X, to a minimum of zero. Other elements are unaffected. The source card sets the element, amount and duration.'],
 'element boost':['Element Boost','Increases attack damage only for the element named by the source card. The source states the amount and duration.'],
 weakened:['Weakened','Reduces attack damage only for the named element. The source states the amount and duration.'],
 vulnerable:['Vulnerable','Increases incoming attack damage of the named element by the printed amount.'],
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
export function bindEffectGlossary(root,open){
 for(const element of root.querySelectorAll('.tcg-term,[class*="tcg-status-"]')){
  const bracket=element.textContent.match(/\[([^\]]+)\]/);if(!bracket||element.querySelector('.tcg-effect-help'))continue;const raw=bracket[1],text=bracket[0],context=effectContext(element),local=reactionDescriptions(raw,context),known=glossaryEntry(text),global=!local.length&&!known&&findReaction(raw)?reactionDescriptions(raw,reactionSources()):[],entry=local.length||global.length?{name:findReaction(raw)?.name||raw,description:known?.description||'A configured reaction. Its conditions and outcomes are listed below.'}:known;if(!entry||element.closest('button,[role="button"]')||element.closest('.maker-shell'))continue;
  const target=bracketTarget(element,bracket.index,bracket[0].length);
  target.tabIndex=0;target.setAttribute('role','button');target.classList.add('tcg-effect-help');target.title='Explain ['+entry.name+']';
  const explain=e=>{e.preventDefault();e.stopPropagation();let reactions=reactionDescriptions(entry.name,effectContext(target));if(!reactions.length&&!known)reactions=reactionDescriptions(entry.name,reactionSources());open('['+entry.name+']',(reactions.length?reactions:[entry.description]).join('\n\n'),{reaction:reactions.length>0});};target.onclick=explain;target.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')explain(e);};
 }
}

function bracketTarget(element,start,length){
 if(start===0&&length===element.textContent.length)return element;
 const walker=document.createTreeWalker(element,NodeFilter.SHOW_TEXT);let offset=0,first,last;
 while(walker.nextNode()){const node=walker.currentNode,end=offset+node.textContent.length;if(!first&&start<end)first=[node,start-offset];if(start+length<=end){last=[node,start+length-offset];break;}offset=end;}
 if(!first||!last)return element;const range=document.createRange();range.setStart(...first);range.setEnd(...last);const link=document.createElement('span');link.append(range.extractContents());range.insertNode(link);return link;
}
