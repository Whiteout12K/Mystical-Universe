import {statusCodex,statusRules} from './status-codex.js';
// Canonical effect vocabulary: stored type, user-facing label, family and fields.
// Rule execution and generated wording use these same stable type identifiers.
const definitions=[
 ['mana','Create Mana','Mana & attachments',{amounts:{colorless:1}}],
 ['buff','Change Stats','Combat & protection',{stats:{atk:1},duration:{turns:2},label:''}],
 ['heal','Restore HP','Combat & protection',{amount:2}],
 ['draw','Draw Cards','Cards & constructs',{amount:1}],
 ['shield','Grant Shield','Combat & protection',{amount:2,duration:{turns:2}}],
 ['element-buff','Element Damage Bonus','Mana & attachments',{affinity:'light',amount:3,duration:{turns:2}}],
 ['element-weaken','Weaken Element Attacks','Combat & protection',{affinity:'water',amount:2,duration:{turns:2}}],
 ['element-resistance','Element Resistance','Combat & protection',{affinity:'water',amount:2,duration:{turns:2}}],
 ['element-vulnerable','Element Vulnerability','Combat & protection',{affinity:'water',amount:2,duration:{turns:2}}],
 ['reduce-damage','Reduce Incoming Damage','Combat & protection',{amount:2}],
 ['damage','Deal Damage','Combat & protection',{amount:2,affinity:''}],
 ['cleanse','Remove Statuses','Statuses',{}],
 ['remove-status','Remove Named Effects','Statuses',{mode:'random',category:'buff',amount:1}],
 ['status','Apply a Status','Statuses',{id:'burn',amount:3,turns:2}],
 ['search','Search Deck','Cards & constructs',{filter:{type:'character'},destination:'hand'}],
 ['recover','Recover from Discard','Cards & constructs',{filter:{type:'skill'},destination:'hand'}],
 ['discard','Discard Cards','Cards & constructs',{owner:'self',amount:1,random:false}],
 ['attach','Attach a Card','Mana & attachments',{cardTypes:['skill','artifact'],zone:'hand'}],
 ['summon-minions','Create Constructs','Cards & constructs',{name:'Construct',amount:2,hp:3,def:1,atk:0}],
 ['ready','Ready a Character','Combat & protection',{}],
 ['unequip','Unequip Equipment','Mana & attachments',{}],
 ['win-game','Win the Game','Cards & constructs',{}],
 ['mill','Mill Deck Cards','Cards & constructs',{amount:2,owner:'opponent'}],
 ['mana-drain','Drain Opposing Mana','Mana & attachments',{amounts:{colorless:2}}],
 ['return-hand','Return to Hand','Cards & constructs',{}],
 ['return-all-hand','Return Character & Attachments','Cards & constructs',{}],
 ['destroy','Defeat Non-Leader','Cards & constructs',{}],
 ['exile','Exile Non-Leader','Cards & constructs',{}],
 ['shield-break','Remove Shield','Combat & protection',{}],
 // Named-effect actions that stay on while the effect is active (trigger 'while-active').
 ['prevent-actions','Prevent Actions','While active',{actions:['attack']}],
 ['attack-damage-taken','Change Attack Damage Taken','While active',{amount:1,affinity:'',minStacks:0,removeAfter:false}],
 ['ignore-defense','Attacks Ignore Its DEF','While active',{}],
 ['prevent-damage','Prevent All Damage','While active',{}],
 ['prevent-destroy','Cannot Be Destroyed','While active',{}],
 ['prevent-targeting','Cannot Be Targeted by Opponents','While active',{}],
 ['prevent-return-hand','Cannot Be Returned to Hand','While active',{}],
 ['crit-roll','Roll a Crit Die on Attacks','While active',{}],
 ['attack-applies','Its Attacks Apply an Effect','While active',{affinity:'',id:'midnight-frost',turns:1}],
 ['transform','Turn Into Another Effect When Hit','While active',{affinity:'water',id:'frozen',turns:1}],
 ['grow','Grow Stronger Each Turn','While active',{amount:1,max:4}],
 ['keep-effects','Keep Other Effects Active','While active',{ids:[]}],
 ['must-be-hit-first','Incoming Attacks Must Hit It First','While active',{}],
 // Card abilities 'While this card is in play': always-on stat changes for matching cards.
 ['stat-aura','Stat Aura (always on)','While active',{stats:{atk:1},filter:{minStats:{int:5}}}]
];
// Allowed only under 'While this effect is active' (element bonus works both ways).
export const passiveEffectTypes=['must-be-hit-first','prevent-actions','attack-damage-taken','ignore-defense','prevent-damage','prevent-destroy','prevent-targeting','prevent-return-hand','crit-roll','attack-applies','transform','grow','keep-effects','stat-aura'];
// Allowed on a card's own 'While this card is in play' abilities.
export const cardWhileActiveEffectTypes=['stat-aura'];
export const whileActiveEffectTypes=[...passiveEffectTypes.filter(t=>t!=='stat-aura'),'element-buff'];
export const effectDefinitions=Object.fromEntries(definitions.map(([type,label,group,defaults])=>[type,{type,label,group,defaults,fields:['type','target',...Object.keys(defaults)]}]));
export const effectTypes=definitions.map(([type])=>type);
export const effectGroups=['Cards & constructs','Combat & protection','Mana & attachments','Statuses','While active'].map(name=>({name,items:definitions.filter(d=>d[2]===name).map(d=>d[0])}));
export function effectTemplate(type){if(type.startsWith('status:')){const id=type.slice(7);if(!statusCodex[id])throw Error('Choose a supported codex effect.');return {type:'status',id,amount:statusRules(id).noStacks?0:statusRules(id).defaultAmount||1};}if(!Object.hasOwn(effectDefinitions,type))throw Error('Choose a supported effect.');return{type,...structuredClone(effectDefinitions[type].defaults)};}
