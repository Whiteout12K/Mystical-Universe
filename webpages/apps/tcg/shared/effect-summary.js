import {additionalCostText} from './additional-costs.js';
import {abilitySequenceText,abilityText,attackText,triggerLabel,manaCostParts} from './abilities.js';
import {discardCostText} from './ability-costs.js';
import {conditionText} from './rules.js';
export function effectSummary(ability,{attack=false}={}){
 if(attack)return{heading:'Attack',text:attackText(ability),interaction:'Uses this character’s attack and rests it. The defender chooses an eligible blocker.'};
 const price=[...manaCostParts(ability.cost),discardCostText(ability),additionalCostText(ability)].filter(Boolean).join(' + ');
 const scope=ability.triggerScope&&ability.triggerScope!=='self'?' · '+ability.triggerScope+' events':'';
 return{heading:triggerLabel(ability.trigger)+scope,text:triggerLabel(ability.trigger)+(scope?' ('+ability.triggerScope+' events)':'')+': '+abilitySequenceText({...ability,text:''}),interaction:[price?'Pay '+price+' before resolving.':'No payment required.',ability.condition?'Only when '+conditionText(ability.condition)+'.':'',ability.exhaust?'Rests its character.':'',ability.limit==='none'?'No use limit.':(ability.limit==='summon'||!ability.limit&&['on-summon','on-play'].includes(ability.trigger))?'Once while its summon window is open.':'Once per turn.', 'Resolve steps from top to bottom; an effect target override applies only to that step.'].filter(Boolean).join(' ')};
}
