import {matchesCard,addModifier} from './modifiers.js';
export const additionalCostTypes=['rest','hp','stat','discard-in-play'];
export function additionalCostError(ability){
 if(ability.additionalCosts===undefined)return '';
 if(!Array.isArray(ability.additionalCosts)||ability.additionalCosts.length>6)return 'Use at most six additional costs.';
 for(const c of ability.additionalCosts){if(!additionalCostTypes.includes(c.type)||!['self','other','ally','all-allies'].includes(c.who||'self')||!Number.isInteger(c.amount)||c.amount<1||c.amount>24||!['characters','constructs','cards'].includes(c.subjects||'characters'))return 'Choose a cost, eligible side, and whole amount from 1–24.';if(c.type==='stat'&&!['atk','def','int','hp'].includes(c.stat))return 'Stat costs support ATK, DEF, INT or the HP pool.';if(['rest','discard-in-play'].includes(c.type)&&c.who==='all-allies')return 'Choose individual cards for rest or discard costs.';if(c.type==='rest'&&c.who==='self'&&c.amount!==1)return 'Rest self costs exactly one action.';if(c.type==='discard-in-play'&&c.who==='self')return 'Discard costs must choose another non-leader, non-district card.';}
 return '';
}
export function additionalCostText(ability){return (ability.additionalCosts||[]).map(c=>{
 const who=c.who==='self'?'self':c.who==='all-allies'?'each allied '+(c.subjects==='cards'?'field card':c.subjects==='constructs'?'construct':'character'):c.who==='other'?'another allied '+(c.subjects==='constructs'?'construct':c.subjects==='cards'?'card':'character'):'an allied '+(c.subjects==='constructs'?'construct':c.subjects==='cards'?'card':'character');
 if(c.type==='rest'&&c.who==='self')return 'Rest self';
 if(c.type==='rest')return 'Rest '+c.amount+' '+(c.who==='other'?'other ':'')+'active allied '+(c.subjects==='constructs'?'constructs':'characters');
 if(c.type==='hp')return 'Pay '+c.amount+' HP from '+who+' (must leave at least 1 HP)';
 if(c.type==='stat')return 'Permanently reduce '+who+'’s '+(c.stat==='hp'?'HP pool':c.stat.toUpperCase())+' by '+c.amount;
 return 'Sacrifice '+c.amount+' other allied '+(c.subjects==='constructs'?'construct'+(c.amount===1?'':'s'):'non-leader, non-district cards in play');
 }).join('; ');}
const cardsInPlay=p=>[p.district,...p.characters,...p.locations,...(p.spells||[])].flatMap(c=>[c,...(c.skills||[]),...(c.equipment||[])]);
export function costCandidates(player,host,cost,definition,stats){
 return cardsInPlay(player).filter(c=>{
  const d=definition(c),who=cost.who||'self';
  if(c.discarded||c.hp===0)return false;
  if(who==='self'&&c!==host||who==='other'&&c===host)return false;
  if(cost.type==='discard-in-play'&&(c===host||c.leader||d.type==='district'))return false;
  if((cost.subjects||'characters')==='characters'&&d.type!=='character'||cost.subjects==='constructs'&&!c.minion)return false;
  if(cost.filter&&!matchesCard(d,cost.filter,{...stats(player,c),hp:c.hp}))return false;
  if(cost.type==='rest'&&(d.type!=='character'||c.rested||c.attacked||(c.statuses||[]).some(s=>s.id==='frozen')))return false;
  if(cost.type==='hp'&&(!Number.isFinite(c.hp)||c.hp<=cost.amount))return false;
  if(cost.type==='stat'&&d.type!=='character')return false;
  if(cost.type==='stat'&&(cost.stat==='hp'?c.hp<=cost.amount:(stats(player,c)[cost.stat]||0)<cost.amount))return false;
  return true;
 });
}
export function additionalCostChoices(player,host,ability,definition,stats){
 return (ability.additionalCosts||[]).flatMap((cost,index)=>cost.who==='self'||cost.who==='all-allies'?[]:Array.from({length:['rest','discard-in-play'].includes(cost.type)?cost.amount:1},(_,slot)=>({key:'cost:'+index+':'+slot,exclusive:['rest','discard-in-play'].includes(cost.type),label:'Cost '+(index+1)+' · '+cost.type+' · Choose '+(slot+1),options:costCandidates(player,host,cost,definition,stats).filter(c=>!(ability.exhaust&&cost.type==='rest'&&c===host)).map(c=>[c.uid,definition(c).name+' · '+(c.hp??'—')+' HP'+(c.minion?' · Construct':'')])})));
}
export function planAdditionalCosts(player,host,ability,choices,definition,stats,{exhaust=false}={}){
 const error=additionalCostError(ability);if(error)throw Error(error);if(!ability.additionalCosts?.length)return [];
 const plan=[],budget=new Map(),reserved=new Map();
 const balance=c=>{if(!budget.has(c.uid))budget.set(c.uid,{hp:c.hp,...stats(player,c)});return budget.get(c.uid);};
 for(const [index,cost]of (ability.additionalCosts||[]).entries()){
  const eligible=costCandidates(player,host,cost.who==='all-allies'&&['hp','stat'].includes(cost.type)?{...cost,amount:0}:cost,definition,stats),count=['rest','discard-in-play'].includes(cost.type)?cost.amount:1;
  const selected=cost.who==='self'?[host]:cost.who==='all-allies'?eligible:Array.from({length:count},(_,slot)=>eligible.find(c=>c.uid===choices['cost:'+index+':'+slot]));
  if(!selected.length||selected.some(c=>!c||!eligible.includes(c))||new Set(selected).size!==selected.length||cost.who==='self'&&count!==1)throw Error('Choose distinct eligible cards for additional cost '+(index+1)+'.');
  for(const c of selected){const b=balance(c);if(reserved.get(c.uid)==='discard-in-play'||cost.type==='rest'&&reserved.has(c.uid)||exhaust&&c===host&&cost.type==='rest')throw Error('A card cannot pay overlapping rest or discard costs.');
   if(cost.type==='rest'||cost.type==='discard-in-play'){reserved.set(c.uid,cost.type);if(cost.type==='discard-in-play'&&budget.has(c.uid)&&plan.some(p=>p.card===c))throw Error('A discarded card cannot also pay another cost.');}
   else if(cost.type==='hp'||cost.type==='stat'&&cost.stat==='hp'){b.hp-=cost.amount;if(b.hp<1)throw Error('HP costs must leave each card with at least 1 HP.');}
   else{b[cost.stat]-=cost.amount;if(b[cost.stat]<0)throw Error('Not enough '+cost.stat.toUpperCase()+' to pay the combined costs.');}
   plan.push({cost,card:c});
  }
 }
 return plan;
}
export function additionalCostState(player,host,ability,definition,stats){
 const error=additionalCostError(ability);if(error)return error;if(!ability.additionalCosts?.length)return '';
 let manual=false;
 for(const cost of ability.additionalCosts||[]){
  if(cost.who==='self'||cost.who==='all-allies')continue;manual=true;
  const count=['rest','discard-in-play'].includes(cost.type)?cost.amount:1;if(costCandidates(player,host,cost,definition,stats).filter(c=>!(ability.exhaust&&cost.type==='rest'&&c===host)).length<count)return 'Not enough eligible cards for '+cost.type+' cost.';
 }
 try{planAdditionalCosts(player,host,{...ability,additionalCosts:(ability.additionalCosts||[]).filter(c=>c.who==='self'||c.who==='all-allies')},{},definition,stats,{exhaust:ability.exhaust});}catch(e){return e.message;}
 if(manual)return '';
 try{planAdditionalCosts(player,host,ability,{},definition,stats,{exhaust:ability.exhaust});return '';}catch(e){return e.message;}
}
export function commitAdditionalCosts(plan,owner,{discard,rest}){for(const {cost,card}of plan){
 if(cost.type==='hp')card.hp-=cost.amount;
 else if(cost.type==='stat')addModifier(card,{kind:'stats',stats:{[cost.stat]:-cost.amount},label:'Ability Cost',paidCost:true},owner,'permanent');
 else if(cost.type==='rest'){card.rested=true;card.attacked=true;rest(card);}
 else discard(card);
}}
