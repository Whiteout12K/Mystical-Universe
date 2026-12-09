import {paymentPlan} from './mana-payment.js';
import {canAttachSkill} from './mana-identity.js';
export function awakeningState(player,character,catalog,{showHand=false}={}){
 const skills=Object.values(catalog).filter(d=>d.awakening?.characterId===character.id);if(!skills.length)return null;
 const active=(character.skills||[]).map(s=>catalog[s.id]).find(d=>d?.awakening?.characterId===character.id);
 if(active)return {state:'awakened',label:'Awakened',description:'Awakening is active. Its bonuses last while the Skill remains attached.'};
 if(player.awakeningsUsed?.includes(character.id))return {state:'spent',label:'Used',description:'This character’s awakening has already been used this match.'};
 const held=showHand?skills.filter(d=>player.hand.includes(d.id)):[],ready=held.find(d=>canAttachSkill(d,catalog[character.id])&&paymentPlan(player.mana,d.cost));
 if(ready)return {state:'ready',label:'Ready',description:'An awakening Skill is in your hand and its cost is payable.'};
 if(held.length)return {state:'in-hand',label:'In Hand',description:'An awakening Skill is in your hand. Check its mana and attachment requirements.'};
 return {state:'available',label:'Available',description:'This character can still awaken this match.'};
}
