import {nameCase} from './name-case.js';
export const manaCostParts=cost=>Object.entries(cost||{}).filter(([,amount])=>amount>0).map(([color,amount])=>amount+' ['+color.charAt(0).toUpperCase()+color.slice(1)+']');
import {matchesCard} from './modifiers.js';
export function eligibleDiscards(player,ability,catalog){return player.hand.flatMap((id,index)=>matchesCard(catalog[id],ability.discardCost?.filter||{})?[[String(index),catalog[id].name]]:[]);}
export function discardCostText(ability){const c=ability.discardCost;if(!c)return '';return 'Discard '+c.amount+' '+(c.filter?.id?'specified ':c.filter?.affinity?'['+nameCase(c.filter.affinity)+'] ':c.filter?.type?c.filter.type+' ':'')+'card'+(c.amount===1?'':'s');}
export function discardCostChoices(player,ability,catalog){return Array.from({length:ability.discardCost?.amount||0},(_,i)=>({key:'discard:'+i,label:'Discard Cost · Card '+(i+1),options:eligibleDiscards(player,ability,catalog)}));}
export function validateDiscardCost(player,ability,choices,catalog){
 const c=ability.discardCost;if(!c)return [];
 if(!Number.isInteger(c.amount)||c.amount<1||c.amount>5)throw Error('Discard costs require one to five cards.');
 const eligible=new Set(eligibleDiscards(player,ability,catalog).map(([index])=>Number(index))),indices=Array.from({length:c.amount},(_,i)=>choices['discard:'+i]===undefined?-1:Number(choices['discard:'+i]));
 if(new Set(indices).size!==indices.length||indices.some(i=>!Number.isInteger(i)||!eligible.has(i)))throw Error('Choose distinct eligible cards for the discard cost.');
 return indices.sort((a,b)=>b-a);
}
export const abilityIsPaid=ability=>!!ability.additionalCosts?.length||!!ability.discardCost||Object.values(ability.cost||{}).some(amount=>amount>0);
