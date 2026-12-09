import {statusCodex} from './status-codex.js';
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
 ['status','Apply a Status','Statuses',{id:'burn',amount:3,turns:2}],
 ['search','Search Deck','Cards & constructs',{filter:{type:'character'},destination:'hand'}],
 ['recover','Recover from Discard','Cards & constructs',{filter:{type:'skill'},destination:'hand'}],
 ['discard','Discard Cards','Cards & constructs',{owner:'self',amount:1,random:false}],
 ['attach','Attach a Card','Mana & attachments',{cardTypes:['skill','artifact'],zone:'hand'}],
 ['summon-minions','Create Constructs','Cards & constructs',{name:'Construct',amount:2,hp:3,def:1,atk:0}],
 ['ready','Ready a Character','Combat & protection',{}],
 ['mill','Mill Deck Cards','Cards & constructs',{amount:2,owner:'opponent'}],
 ['mana-drain','Drain Opposing Mana','Mana & attachments',{amounts:{colorless:2}}],
 ['return-hand','Return to Hand','Cards & constructs',{}],
 ['return-all-hand','Return Character & Attachments','Cards & constructs',{}],
 ['destroy','Defeat Non-Leader','Cards & constructs',{}],
 ['exile','Exile Non-Leader','Cards & constructs',{}],
 ['shield-break','Remove Shield','Combat & protection',{}]
];
export const effectDefinitions=Object.fromEntries(definitions.map(([type,label,group,defaults])=>[type,{type,label,group,defaults,fields:['type','target',...Object.keys(defaults)]}]));
export const effectTypes=definitions.map(([type])=>type);
export const effectGroups=['Cards & constructs','Combat & protection','Mana & attachments','Statuses'].map(name=>({name,items:definitions.filter(d=>d[2]===name).map(d=>d[0])}));
export function effectTemplate(type){if(type.startsWith('status:')){const id=type.slice(7);if(!statusCodex[id])throw Error('Choose a supported codex effect.');return {type:'status',id,amount:['blind','frozen','crit','invincibility','indestructible','armor-weakness','midnight-frost'].includes(id)?0:id==='hp-increase'?3:1,turns:2};}if(!Object.hasOwn(effectDefinitions,type))throw Error('Choose a supported effect.');return{type,...structuredClone(effectDefinitions[type].defaults)};}
