import {reactionError} from './element-reactions.js';
import {automaticTriggers} from './rules.js';
import {attackDefinitionError} from './attack-patterns.js';
import {effectTypes} from './effects.js';
import {additionalCostError} from './additional-costs.js';
import {abilityText,attackText,triggerLabel} from './abilities.js';
const triggers=['activated','on-summon','on-play',...automaticTriggers];
export function constructError(effect,depth=0){
 if(effect.name!==undefined&&(typeof effect.name!=='string'||effect.name.trim().length>48||/[<>\u0000-\u001f]/.test(effect.name)))return 'Construct names must be plain text, up to 48 characters.';
 if(!Number.isInteger(effect.hp)||effect.hp<1||effect.hp>99||!Number.isInteger(effect.def)||effect.def<0||effect.def>99||!Number.isInteger(effect.atk)||effect.atk<0||effect.atk>99)return 'Constructs need 1–99 HP and 0–99 ATK / DEF.';
 if(depth>2)return 'Construct creation may nest at most two levels.';
 for(const key of ['abilities','attacks'])if(effect[key]!==undefined&&(!Array.isArray(effect[key])||effect[key].length>6))return 'Give constructs at most six effects or attacks.';
 const ids=new Set();for(const a of effect.abilities||[]){if(!a.id||ids.has(a.id)||!triggers.includes(a.trigger)||!a.effects?.length)return 'Construct effects need unique IDs, a trigger and effects.';ids.add(a.id);const reactionIssue=reactionError(a);if(reactionIssue)return reactionIssue;const costError=additionalCostError(a);if(costError)return costError;for(const e of a.effects){if(typeof e.amount==='number'&&(!Number.isInteger(e.amount)||e.amount<0))return 'Construct effect amounts must be nonnegative whole numbers.';if(!effectTypes.includes(e.type))return 'Choose a supported construct effect.';if(e.type==='summon-minions'){const error=constructError(e,depth+1);if(error)return error;}}}
 const attacks=new Set();for(const a of effect.attacks||[]){if(!a.id||attacks.has(a.id))return 'Construct attacks need unique IDs.';attacks.add(a.id);const error=attackDefinitionError(a);if(error)return error;}return '';
}
export function constructDefinition(base,custom){const attacks=custom.attacks??(custom.atk>0?base.attacks:[]),abilities=custom.abilities||[];return {...base,...custom,name:custom.name?.trim()||'Construct',attacks,abilities,rules:[...base.rules,...abilities.map(a=>({tag:triggerLabel(a.trigger),text:abilityText(a),abilityId:a.id})),...attacks.map(a=>({tag:'Attack',text:attackText(a),abilityId:'@printed-'+a.id}))]};}
