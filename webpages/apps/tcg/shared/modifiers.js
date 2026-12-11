import {identityFor} from './identity-tags.js';
import {bracketCase} from './name-case.js';
import {statusStats,statusCodex,statusRules,statusElementBoost,statusMaxStacks,statusDuration,statusPermanent,statusKeeper,statusPassives} from './status-codex.js';
import {elementModifierLabel} from './element-effects.js';
// Timed effects stay on their target; each records whose turn expires it.
export const fieldCards=player=>[player.district,...player.characters,...player.locations,...(player.spells||[])].filter(c=>c.hp>0&&c.spellMode!=='mage');
export const modifierStats=card=>{const result=statusStats(card);for(const m of card.modifiers||[])if(m.kind==='stats')for(const [key,value]of Object.entries(m.stats))result[key]=(result[key]||0)+value;return result;};
export const shieldValue=card=>(card.modifiers||[]).filter(m=>m.kind==='shield').reduce((sum,m)=>sum+m.amount,0);
export const elementBonus=(card,affinity)=>(card.modifiers||[]).filter(m=>m.kind==='element'&&m.affinity===affinity).reduce((sum,m)=>sum+m.amount,0)+statusElementBoost(card,affinity);
export function addModifier(card,modifier,owner,duration='turn'){
 const item={...modifier,owner,expires:duration==='permanent'?'never':duration==='next-turn'||typeof duration==='object'?'start':'end',...(typeof duration==='object'?{remainingTurns:duration.turns}:{})};card.modifiers||=[];card.modifiers.push(item);
 if(item.kind==='stats'&&item.stats.hp)card.hp+=item.stats.hp;
 return item;
}
export function expireModifiers(players,owner,phase){
 for(const player of players)for(const card of fieldCards(player)){
  const expired=(card.modifiers||[]).filter(m=>m.owner===owner&&m.expires===phase&&(!m.remainingTurns||--m.remainingTurns<=0)),hp=expired.reduce((sum,m)=>sum+(m.kind==='stats'?m.stats.hp||0:0),0);
  card.modifiers=(card.modifiers||[]).filter(m=>!expired.includes(m));if(hp)card.hp=Math.max(1,card.hp-hp);
 }
}
export function absorbShield(card,damage){for(const m of card.modifiers||[]){if(m.kind!=='shield')continue;const used=Math.min(damage,m.amount);damage-=used;m.amount-=used;if(!damage)break;}card.modifiers=(card.modifiers||[]).filter(m=>m.kind!=='shield'||m.amount>0);return damage;}
export function addStatus(card,effect,source){
 const previousHp=statusStats(card).hp||0;card.statuses||=[];const old=card.statuses.find(s=>s.id===effect.id),duration=statusDuration(effect.id),permanent=duration==='permanent',status={id:effect.id,amount:effect.amount||0,turns:permanent?0:effect.turns||duration,...(permanent?{permanent:true}:{}),sourceId:source.id,sourceUid:source.uid};
 const max=statusMaxStacks(effect.id);
 if(old){old.amount=max?Math.min(max,old.amount+status.amount):Math.max(old.amount,status.amount);old.turns=Math.max(old.turns,status.turns);if(permanent)old.permanent=true;old.sourceId=source.id;old.sourceUid=source.uid;delete old.endsThisTurn;}
 else{if(max)status.amount=Math.min(max,status.amount);card.statuses.push(status);}
 const hpGain=(statusStats(card).hp||0)-previousHp;if(hpGain>0)card.hp+=hpGain;
}
// Expanded card view: “[Frozen]” or “[Frozen] - 1 Turn”, keeping any stack amount.
export function expandedStatusLabel(label){const [head,duration]=String(label).split(' · ');return /^\d+ Turns?$/.test(duration||'')?head+' - '+duration:head;}
export const compactStatusLabel=label=>label.match(/\[[^\]]+\]/)?.[0]||label;
export function statusLabels(card,{includeShield=true,includeStats=true,compact=false}={}){
 const turnLabel=n=>n+' Turn'+(n===1?'':'s');
 const keeper=s=>statusKeeper(card,s.id);
 const labels=(card.statuses||[]).map(s=>{const name=statusCodex[s.id]?.name||s.id,r=statusRules(s.id),max=statusMaxStacks(s.id),amount=max?' '+s.amount+'/'+max:s.amount?' '+(statusPassives(s).some(e=>e.type==='attack-damage-taken'&&e.amount>0&&!e.removeAfter)?'+':'')+s.amount:'',kept=keeper(s);return '['+name+']'+amount+' · '+(statusPermanent(s)?(statusPassives(s).some(e=>e.removeAfter)?'Until discharge':'Permanent'):kept?'While '+(statusCodex[kept.id]?.name||kept.id):s.endsThisTurn?'This turn':turnLabel(s.turns||1));});
 const expiry=m=>m.expires==='never'?'Permanent':m.remainingTurns?turnLabel(m.remainingTurns):m.expires==='start'?'Next turn':'This turn';

 const shield=shieldValue(card);if(includeShield&&shield)labels.push('Shield '+shield);
 for(const m of card.modifiers||[]){if(m.kind==='element-defense'&&m.amount>=0)continue;if(['element','element-defense','element-resistance'].includes(m.kind))labels.push(elementModifierLabel(m)+' · '+expiry(m));else if(m.kind==='stats'&&includeStats)labels.push((m.label?'['+m.label+'] ':'')+Object.entries(m.stats).map(([k,v])=>(v>=0?'+':'−')+Math.abs(v)+' '+k.toUpperCase()).join(' / ')+' · '+expiry(m));else if(m.kind==='stats'&&m.label)labels.push('['+m.label+'] · '+expiry(m));}
 const cased=labels.map(bracketCase);
 return compact?cased.map(compactStatusLabel):cased;
}
export function matchesCard(definition,filter={},live={}){
 if(filter.construct!==undefined&&!!definition.minion!==!!filter.construct)return false;
 if(filter.type&&definition.type!==filter.type||filter.subtype&&definition.subtype!==filter.subtype&&definition.spellMode!==filter.subtype||filter.id&&definition.id!==filter.id||filter.affinity&&definition.affinity!==filter.affinity)return false;
 if(filter.affiliation&&!identityFor(definition).affiliations.some(name=>name.toLowerCase()===filter.affiliation.toLowerCase()))return false;
 for(const [stat,min]of Object.entries(filter.minStats||{}))if((live[stat]??definition[stat]??0)<min)return false;
 for(const [stat,max]of Object.entries(filter.maxStats||{}))if((live[stat]??definition[stat]??0)>max)return false;
 if(filter.rarity&&definition.rarity!==filter.rarity)return false;
 if(filter.species&&!identityFor(definition).species.some(name=>name.toLowerCase()===filter.species.toLowerCase()))return false;
 return true;
}
