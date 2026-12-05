// Timed effects stay on their target; each records whose turn expires it.
export const fieldCards=player=>[player.district,...player.characters,...player.locations].filter(c=>c.hp>0);
export const modifierStats=card=>{const result={};for(const m of card.modifiers||[])if(m.kind==='stats')for(const [key,value]of Object.entries(m.stats))result[key]=(result[key]||0)+value;return result;};
export const shieldValue=card=>(card.modifiers||[]).filter(m=>m.kind==='shield').reduce((sum,m)=>sum+m.amount,0);
export const elementBonus=(card,affinity)=>(card.modifiers||[]).filter(m=>m.kind==='element'&&m.affinity===affinity).reduce((sum,m)=>sum+m.amount,0);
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
 card.statuses||=[];const old=card.statuses.find(s=>s.id===effect.id),status={id:effect.id,amount:effect.amount||0,turns:effect.turns||1,sourceId:source.id,sourceUid:source.uid};
 if(old){old.amount=effect.id==='charged'?Math.min(5,old.amount+status.amount):Math.max(old.amount,status.amount);old.turns=Math.max(old.turns,status.turns);old.sourceId=source.id;old.sourceUid=source.uid;delete old.endsThisTurn;}
 else{if(effect.id==='charged')status.amount=Math.min(5,status.amount);card.statuses.push(status);}
}
export function statusLabels(card,{includeShield=true}={}){
 const labels=(card.statuses||[]).map(s=>s.id==='burn'?'Burn '+s.amount+' · '+s.turns+' Turn'+(s.turns===1?'':'s'):s.id==='frozen'?'Frozen':s.id==='marked'?'Marked +'+s.amount:s.id==='charged'?'Charged '+s.amount+'/5':s.id==='electrocute'?'Electrocute '+s.amount+' · '+s.turns+' Turns':s.id);
 const shield=shieldValue(card);if(includeShield&&shield)labels.push('Shield '+shield);
 for(const m of card.modifiers||[])if(m.kind==='element')labels.push(m.affinity[0].toUpperCase()+m.affinity.slice(1)+' Damage +'+m.amount);
 return labels;
}
export function matchesCard(definition,filter={},live={}){
 if(filter.type&&definition.type!==filter.type||filter.subtype&&definition.subtype!==filter.subtype||filter.id&&definition.id!==filter.id||filter.affinity&&definition.affinity!==filter.affinity)return false;
 if(filter.affiliation){const affiliations=(definition.print?.subtype||'').replace(/<[^>]*>/g,'').split('/').map(s=>s.trim().toLowerCase());if(!affiliations.includes(filter.affiliation.toLowerCase()))return false;}
 for(const [stat,min]of Object.entries(filter.minStats||{}))if((live[stat]??definition[stat]??0)<min)return false;
 for(const [stat,max]of Object.entries(filter.maxStats||{}))if((live[stat]??definition[stat]??0)>max)return false;
 if(filter.rarity&&definition.rarity!==filter.rarity)return false;
 if(filter.species&&!(definition.print?.subtype||'').replace(/<[^>]*>/g,'').split('/').some(s=>s.trim().toLowerCase()===filter.species.toLowerCase()))return false;
 return true;
}
