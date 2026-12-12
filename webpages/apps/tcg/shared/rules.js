import {restingCondition} from './condition-display.js';
import {nameCase} from './name-case.js';
import {hasCardEffect} from './element-effects.js';
// Shared, data-only conditions and formulas for the editor and rules engine.
// No JavaScript expressions or eval: conditions compose with all / any / not.
import {fieldCards,matchesCard,shieldValue} from './modifiers.js';
export const automaticTriggers=['on-element-hit','on-element-reaction','on-incoming-attack','turn-start','turn-end','on-attack','after-attack','on-block','on-damage','on-heal','on-status-applied','on-rest','on-equip','on-defeat','on-card-play','on-draw'];
export const triggerOptions=['activated','on-summon','on-play','while-active',...automaticTriggers];
export const targetOptions=['character','self','ally','self-or-ally','self-and-ally','all-allies','leader','district','enemy-character','enemy','all-enemies','all-locations','all-enemy-locations','all-field','event-target'];
export {effectTypes as effectOptions} from './effects.js';
export const subjects=['self','target','event','leader','district','opponent-leader','opponent-district','allies','enemies','locations','enemy-locations','spells','enemy-spells','hand','deck','discard','enemy-hand','enemy-deck','enemy-discard'];
export const comparisons={gte:(a,b)=>a>=b,lte:(a,b)=>a<=b,eq:(a,b)=>a===b,ne:(a,b)=>a!==b,gt:(a,b)=>a>b,lt:(a,b)=>a<b};
export function subjectValue(subject,context){
 const {game:g,owner,host,event,target}=context,p=g.players[owner],enemy=g.players[1-owner];
 return ({self:host,target:target||host,event:event?.target||event?.card,leader:p.characters.find(c=>c.leader),district:p.district,'opponent-leader':enemy.characters.find(c=>c.leader),'opponent-district':enemy.district,allies:p.characters,enemies:enemy.characters,locations:p.locations,'enemy-locations':enemy.locations,spells:p.spells||[],'enemy-spells':enemy.spells||[],hand:p.hand,deck:p.deck,discard:p.discard,'enemy-hand':enemy.hand,'enemy-deck':enemy.deck,'enemy-discard':enemy.discard})[subject||'self'];
}
export function ruleValue(value,context){
 if(typeof value==='number')return value;
 if(!value||typeof value!=='object')return 0;
 const subject=subjectValue(value.of,context),{game:g,owner,definition,stats}=context,p=g.players[owner];let result=0;
 if(Array.isArray(subject)){const eligible=subject.filter(card=>!value.filter||matchesCard(definition(typeof card==='string'?{id:card}:card),value.filter,typeof card==='string'?{}:{...stats(g.players.find(p=>fieldCards(p).includes(card))||p,card),hp:card.hp,shield:shieldValue(card)}));result=!value.stat||value.stat==='count'?eligible.length:eligible.reduce((sum,card)=>sum+(typeof card==='string'?definition({id:card})[value.stat]||0:ruleValue({of:'target',stat:value.stat}, {...context,target:card})),0);}
 else if(value.stat==='dp'){const owner=(value.of||'').startsWith('opponent')?g.players[1-context.owner]:p;result=owner.locations.reduce((sum,c)=>sum+(definition(c).dp||0),0)+owner.characters.reduce((sum,c)=>sum+(c.rested?definition(c).restDP||0:0),0);}
 else if(value.stat?.startsWith('mana:')){const pool=g.players[(value.of||'').startsWith('opponent')?1-owner:owner].mana;result=value.stat==='mana:total'?Object.values(pool).reduce((n,v)=>n+v,0):pool[value.stat.slice(5)]||0;}
 else if(subject){const player=g.players.find(p=>fieldCards(p).includes(subject))||p;result=value.stat==='shield'?shieldValue(subject):['hp','rested','attacked','blocked','leader'].includes(value.stat)?Number(subject[value.stat]||0):stats(player,subject)[value.stat||'atk']||0;}
 result=result*(value.multiplier??1)+(value.add??0);
 if(value.round!=='none')result=Math[value.round==='ceil'?'ceil':value.round==='round'?'round':'floor'](result);
 return Math.max(value.min??-Infinity,Math.min(value.max??Infinity,result));
}
export function conditionMet(condition,context){
 if(!condition)return true;
 if(condition.reaction&&context.event?.reaction!==condition.reaction)return false;
 if(condition.all&&!condition.all.every(c=>conditionMet(c,context)))return false;
 if(condition.any&&!condition.any.some(c=>conditionMet(c,context)))return false;
 if(condition.not&&conditionMet(condition.not,context))return false;
 if(condition.stat&&ruleValue({of:'self',stat:condition.stat},context)<condition.gte)return false;
 if(condition.minAllies&&context.game.players[context.owner].characters.length<condition.minAllies)return false;
 if(condition.left!==undefined&&(!comparisons[condition.operator||'gte']||!comparisons[condition.operator||'gte'](ruleValue(condition.left,context),ruleValue(condition.right??0,context))))return false;
 const subject=subjectValue(condition.subject,context);
 if(condition.filter&&(!subject||Array.isArray(subject)||!matchesCard(context.definition(subject),condition.filter,context.stats(context.game.players[context.owner],subject))))return false;
 if(condition.status&&(hasCardEffect(subject,condition.status)!==(condition.present!==false)))return false;
 return true;
}
const subjectNames={self:'this character',target:'the chosen card',event:'the triggering card',leader:'your leader',district:'your district','opponent-leader':'the opposing leader','opponent-district':'the opposing district',allies:'allied characters',enemies:'opposing characters',locations:'your locations','enemy-locations':'opposing locations',spells:'your Sage spells in play','enemy-spells':'opposing Sage spells in play',hand:'cards in your hand',deck:'cards in your deck',discard:'cards in your discard','enemy-hand':'cards in the opponent’s hand','enemy-deck':'cards in the opponent’s deck','enemy-discard':'cards in the opponent’s discard'};
const statName=stat=>({hp:'HP',atk:'ATK',def:'DEF',int:'INT'})[stat]||stat.toUpperCase();
function filterText(filter){
 const parts=[];if(filter.construct!==undefined)parts.push(filter.construct?'construct':'non-construct');
 if(filter.id)parts.push('card '+filter.id);if(filter.type)parts.push(filter.type);if(filter.subtype)parts.push(filter.subtype);if(filter.affinity)parts.push('['+filter.affinity[0].toUpperCase()+filter.affinity.slice(1)+'] affinity');if(filter.affiliation)parts.push('affiliation '+filter.affiliation);if(filter.species)parts.push('species '+filter.species);if(filter.rarity)parts.push(filter.rarity+' rarity');
 for(const [stat,value]of Object.entries(filter.minStats||{}))parts.push(statName(stat)+' ≥ '+value);for(const [stat,value]of Object.entries(filter.maxStats||{}))parts.push(statName(stat)+' ≤ '+value);
 return parts.join(', ');
}
export function valueText(value){
 if(typeof value==='number')return String(value);if(!value)return '0';
 const of=value.of||'self',subject=subjectNames[of]||of,stat=value.stat||'count',group=['allies','enemies','locations','enemy-locations','hand','deck','discard','enemy-hand','enemy-deck','enemy-discard'].includes(of);
 let text=stat==='count'?'number of '+subject:stat.startsWith('mana:')?(of.startsWith('opponent')?'opponent’s ':'your ')+(stat==='mana:total'?'total mana':'['+stat.slice(5)[0].toUpperCase()+stat.slice(6)+'] mana'):group?'total '+statName(stat)+' of '+subject:subject+'’s '+statName(stat);
 if(value.filter)text+=' matching ('+filterText(value.filter)+')';
 return (value.multiplier!=null&&value.multiplier!==1?value.multiplier+' × ':'')+text+(value.add?' '+(value.add>0?'+':'−')+' '+Math.abs(value.add):'');
}
export function conditionText(c){
 if(!c)return '';
 const state=restingCondition(c);if(state)return (state.subject==='self'?'this character':'the chosen card')+(state.resting?' is resting':' is active');
 const parts=[];if(c.reaction)parts.push('a ['+nameCase(c.reaction.replace(/-/g,' '))+'] reaction occurs');if(c.all)parts.push('('+c.all.map(conditionText).join(' and ')+')');if(c.any)parts.push('('+c.any.map(conditionText).join(' or ')+')');if(c.not)parts.push('not '+conditionText(c.not));
 if(c.stat)parts.push(c.gte+' or more '+c.stat.toUpperCase());if(c.minAllies)parts.push(c.minAllies+' allied characters');
 if(c.left!==undefined)parts.push(valueText(c.left)+' '+({gte:'≥',lte:'≤',eq:'=',ne:'≠',gt:'>',lt:'<'})[c.operator||'gte']+' '+valueText(c.right??0));
 if(c.filter)parts.push((subjectNames[c.subject||'self']||c.subject)+' matches ('+filterText(c.filter)+')');
 if(c.status)parts.push((subjectNames[c.subject||'self']||c.subject)+(c.present===false?' does not have ':' has ')+'['+nameCase(c.status)+']');return parts.join(' and ');
}
