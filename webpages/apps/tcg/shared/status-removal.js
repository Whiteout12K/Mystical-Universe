import {statusCodex,statusIds} from './status-codex.js';
import {nameCase} from './name-case.js';
// “Remove Named Effects”: take effects off a card — a specific one, a random pick,
// one the player chooses, or all of a kind (buffs, debuffs, markers or any).
export const removalModes=[['choose','One you choose'],['random','Random'],['specific','A specific effect'],['all','All of them']];
export const removalCategories=[['buff','Buffs'],['debuff','Debuffs'],['neutral','Markers'],['any','Any effect']];
export const removalMode=effect=>effect.mode||(effect.id?'specific':'random');
const category=effect=>effect.category||'any';
export function removalError(effect){
 const mode=removalMode(effect);
 if(effect.stacks!==undefined&&(mode!=='specific'||!Number.isInteger(effect.stacks)||effect.stacks<0||effect.stacks>20))return 'Stacks to remove: 0–20, and only for a specific effect.';
 if(!removalModes.some(([id])=>id===mode))return 'Choose how effects are picked for removal.';
 if(mode==='specific')return statusIds.includes(effect.id)?'':'Choose a named effect to remove.';
 if(!removalCategories.some(([id])=>id===category(effect)))return 'Choose which kind of effect to remove.';
 if(mode==='random'&&(!Number.isInteger(effect.amount)||effect.amount<1||effect.amount>20))return 'Remove 1–20 random effects.';
 return '';
}
// Statuses on a card that this removal may take off.
export function removable(card,effect){
 const mode=removalMode(effect),kind=category(effect);
 return (card?.statuses||[]).filter(s=>mode==='specific'?s.id===effect.id:kind==='any'||statusCodex[s.id]?.kind===kind);
}
// Removes and returns the statuses taken off. `choice` is a status id for “One you choose”.
export function removeStatuses(card,effect,{random=Math.random,choice=''}={}){
 const pool=removable(card,effect),mode=removalMode(effect);let removed;
 // "Stacks": take that many stacks off a specific effect instead of removing it whole.
 if(mode==='specific'&&effect.stacks>0){const taken=[];for(const s of pool){const before=Math.max(1,Number(s.amount)||1);s.amount=before-effect.stacks;taken.push({...s,amount:Math.min(before,effect.stacks)});}card.statuses=(card.statuses||[]).filter(s=>!pool.includes(s)||s.amount>0);return taken;}
 if(mode==='specific'||mode==='all')removed=pool;
 else if(mode==='random'){const left=[...pool];removed=[];while(left.length&&removed.length<(effect.amount||1))removed.push(left.splice(Math.floor(random()*left.length),1)[0]);}
 else removed=[pool.find(s=>s.id===choice)||[...pool].sort((a,b)=>(b.amount||0)-(a.amount||0))[0]].filter(Boolean);
 card.statuses=(card.statuses||[]).filter(s=>!removed.includes(s));
 return removed;
}
const plural=(kind,n)=>({buff:'buff',debuff:'debuff',neutral:'marker',any:'effect'}[kind]||'effect')+(n===1?'':'s');
export function removalText(effect,target){
 const mode=removalMode(effect),kind=category(effect);
 if(mode==='specific')return 'Remove '+(effect.stacks>0?effect.stacks+' stack'+(effect.stacks===1?'':'s')+' of ':'')+'['+nameCase(statusCodex[effect.id]?.name||effect.id)+'] from '+target+'.';
 if(mode==='all')return 'Remove all '+plural(kind,2)+' from '+target+'.';
 if(mode==='random')return 'Remove '+(effect.amount||1)+' random '+plural(kind,effect.amount||1)+' from '+target+'.';
 return 'Remove 1 '+plural(kind,1)+' of your choice from '+target+'.';
}
