import {catalog,defaultDeck} from './cards.js';
import {cardAbilities,attachmentAbility,triggerLabel} from './abilities.js';
let serial=0;
export const definition=card=>catalog[card.id];
const unit=(id,leader=false)=>({uid:'card-'+(++serial),id,hp:catalog[id].hp,leader,attacked:false,rested:false,blocked:false,tempAtk:0,tempHp:0,tempStats:{},summonWindow:true,abilityUses:{},skills:[],equipment:[]});
export function validateDeck(deck,leader){
 if(deck.length!==39)return 'A deck must contain exactly 40 cards including the district: 39 selected cards (including your leader) plus 1 district.';
 const counts={};for(const id of deck){if(!catalog[id]||catalog[id].type==='district')return 'Choose valid deck cards.';if((counts[id]=(counts[id]||0)+1)>2)return 'A card can have at most two copies.';}
 if(catalog[leader]?.type!=='character'||!deck.includes(leader))return 'Your chosen leader must be a character in your deck.';
 return '';
}
const shuffle=(array,rng)=>{const a=[...array];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
export function createGame(config,rng=Math.random){
 const players=config.map((c,i)=>{
  const deck=[...(c.deck||defaultDeck())],error=validateDeck(deck,c.leader);if(error)throw Error(error);
  if(!['regnum','agency'].includes(c.district))throw Error('Choose a district.');
  deck.splice(deck.indexOf(c.leader),1);
  const pile=shuffle(deck,rng);
  return {name:c.name?.trim()||'Player '+(i+1),leaderUid:null,district:unit(c.district),characters:[unit(c.leader,true)],locations:[],ruins:[],armory:[],hand:pile.splice(0,7),deck:pile,discard:[],mana:{}};
 });
 if(players.length!==2)throw Error('Two players are required.');
 for(const p of players)p.leaderUid=p.characters[0].uid;
 const game={players,active:0,turn:0,pending:null,winner:null,log:[]};startTurn(game);return game;
}
export const dp=p=>p.locations.reduce((n,c)=>n+definition(c).dp,0)+p.characters.reduce((n,c)=>n+(c.rested?definition(c).restDP||0:0),0);
const maxHp=c=>definition(c).hp+(c.tempHp||0);
const heal=(c,n)=>{c.hp=Math.min(maxHp(c),c.hp+n);};
const draw=(p,n=1)=>{while(n-->0&&p.deck.length)p.hand.push(p.deck.shift());};
export function stats(p,card){const d=definition(card),result={atk:d.atk||0,def:d.def||0,int:d.int||0};for(const k of ['atk','def','int'])result[k]+=card.tempStats?.[k]||0;for(const e of card.equipment||[])for(const k of ['atk','def','int'])result[k]+=definition(e)[k]||0;
 if(d.type==='character'){result.atk+=card.tempAtk||0;for(const loc of p.locations){const site=definition(loc);result.int+=site.intAura||0;result.def+=site.guardAura||0;if(d.affinity===site.affinity)result.atk+=site.matchAttack||0;}if(d.affinityAttack&&p.locations.some(l=>definition(l).affinity===d.affinity))result.atk+=d.affinityAttack;}
 if(d.type==='character'&&p.district.hp>0)result[p.district.id==='agency'?'def':'int']++;
 return result;
}
export function pay(pool,cost,commit=true){const remaining={...pool};
 for(const [color,amount]of Object.entries(cost||{}))if(color!=='colorless'){if((remaining[color]||0)<amount)return false;remaining[color]-=amount;}
 let generic=cost?.colorless||0;
 for(const color of ['colorless','light','shadow','fire','water','wind','earth']){const use=Math.min(generic,remaining[color]||0);remaining[color]=(remaining[color]||0)-use;generic-=use;}
 if(generic)return false;if(commit){for(const k of Object.keys(pool))delete pool[k];Object.assign(pool,remaining);}return true;
}
function checkWin(g){for(let i=0;i<2;i++){const p=g.players[i],enemy=g.players[1-i];if(dp(p)>=12||(!enemy.characters.some(c=>c.leader)&&enemy.district.hp<=0)){g.winner=i;g.log.push(p.name+' wins'+(dp(p)>=12?' with 12 District Points!':' by defeating the leader and district!'));return;}}}
export function startTurn(g){if(g.winner!==null)return;const p=g.players[g.active];g.turn++;p.mana={};
 for(const card of [p.district,...p.locations]){card.attacked=false;card.rested=false;}
 for(const source of [p.district,...p.locations,...p.ruins]){if(source===p.district&&source.hp<=0)continue;for(const [k,v]of Object.entries(definition(source).production||{}))p.mana[k]=(p.mana[k]||0)+v;}
 for(const enemy of g.players[1-g.active].characters)enemy.blocked=false;
 for(const loc of p.locations){const d=definition(loc);if(d.turnMana)p.mana.colorless=(p.mana.colorless||0)+d.turnMana;if(d.turnHeal){const leader=p.characters.find(c=>c.leader);if(leader)heal(leader,d.turnHeal);}}
 for(const c of p.characters){c.attacked=false;c.rested=false;if(definition(c).passive==='heal')c.hp=Math.min(definition(c).hp,c.hp+1);}
 if(g.turn>1&&p.deck.length)p.hand.push(p.deck.shift());g.log.push(p.name+' begins turn '+g.turn+'.');checkWin(g);
}
const ready=g=>{if(g.winner!==null)throw Error('The match has ended.');if(g.pending)throw Error('Resolve the pending attack first.');};
export function play(g,index,targetUid){ready(g);const p=g.players[g.active],id=p.hand[index],d=catalog[id];if(!d)throw Error('Select a card from your hand.');const target=p.characters.find(c=>c.uid===targetUid);
 if(d.type==='skill'&&!target)throw Error('Choose a character for this skill.');
 if(d.type!=='equipment'&&!pay(p.mana,d.cost))throw Error('Not enough mana.');
 p.hand.splice(index,1);const card=unit(id);
 if(d.type==='character')p.characters.push(card);else if(d.type==='location')p.locations.push(card);else if(d.type==='skill')target.skills.push(card);else p.armory.push(card);
 if(d.summonDraw)draw(p,d.summonDraw);
 g.log.push(p.name+' plays '+d.name+'.');checkWin(g);
}
export function equip(g,equipmentUid,targetUid){ready(g);const p=g.players[g.active],index=p.armory.findIndex(c=>c.uid===equipmentUid),target=p.characters.find(c=>c.uid===targetUid),item=p.armory[index];if(!item||!target)throw Error('Choose equipment and a character.');
 if(target.equipment.some(c=>definition(c).subtype===definition(item).subtype))throw Error('Only one '+definition(item).subtype+' may be equipped.');
 if(!pay(p.mana,definition(item).cost))throw Error('Not enough mana to equip.');p.armory.splice(index,1);target.equipment.push(item);if(definition(item).onEquipHeal)heal(target,definition(item).onEquipHeal);g.log.push(p.name+' equips '+definition(item).name+'.');
}
export function attack(g,uid,attackId=''){
 ready(g);const p=g.players[g.active],c=p.characters.find(c=>c.uid===uid);
 if(!c||c.attacked)throw Error('That character cannot attack again this turn.');
 const skill=c.skills.find(s=>s.uid===attackId),printed=(definition(c).attacks||[]).find(a=>'card:'+a.id===attackId);
 if(!skill&&!printed)throw Error('An attached attack skill or an explicitly printed card attack is required.');
 const s=stats(p,c),d=skill?definition(skill):printed;c.attacked=true;
 if(definition(c).onAttackHeal||d.attackHeal)heal(c,(definition(c).onAttackHeal||0)+(d.attackHeal||0));
 g.pending={attacker:uid,name:definition(c).name,skill:d.name,power:s.atk+(d.bonus||0),pierce:!!d.pierceInt&&s.int>=d.pierceInt};
 g.log.push(p.name+' attacks with '+definition(c).name+' — '+d.name+'.');
}
export function legalTargets(g){if(!g.pending)return [];const p=g.players[1-g.active];let targets=p.characters.length?p.characters.filter(c=>!c.rested||definition(c).restBlock&&!c.blocked):p.locations.length?[...p.locations]:p.district.hp>0?[p.district]:[];
 if(!targets.length&&p.locations.length)targets=[...p.locations];
 // A surviving district may take the hit instead of the leader, even with allies.
 if((p.characters.some(c=>c.leader)||!targets.length)&&p.district.hp>0)targets.push(p.district);
 // With no surviving structures, an undefended resting character still takes hits.
 if(!targets.length)targets=[...p.characters];
 return targets;
}
export function defend(g,uid,{drawOnBlock=false}={}){if(!g.pending||g.winner!==null)throw Error('No attack to defend.');const p=g.players[1-g.active],target=legalTargets(g).find(c=>c.uid===uid);if(!target)throw Error('Choose a legal defender.');const reduction=(definition(target).guard||0)+(target.rested&&!target.blocked?definition(target).restBlock||0:0);const hit=Math.max(0,g.pending.power-(g.pending.pierce?0:stats(p,target).def)-reduction);target.blocked=true;target.hp=Math.max(0,target.hp-hit);g.log.push(definition(target).name+' takes '+hit+' damage'+(target.hp===0?' and is defeated.':'.'));
 if(!target.hp){const d=definition(target);if(d.type==='character'){p.characters=p.characters.filter(c=>c!==target);p.armory.push(...target.equipment);p.discard.push(target.id,...target.skills.map(s=>s.id));}else if(d.type==='location'){p.locations=p.locations.filter(c=>c!==target);p.ruins.push(target);}else p.discard.push(target.id);}
 if(drawOnBlock&&definition(target).type==='character'&&p.characters.some(c=>c.uid!==uid&&c.rested&&definition(c).allyBlockDraw)&&pay(p.mana,{light:1})){draw(p);g.log.push(p.name+' spends 1 light mana to draw a card.');}
 g.pending=null;checkWin(g);
}
export function endTurn(g){ready(g);for(const {source:c}of sourceEntries(g.players[g.active])){c.tempAtk=0;c.tempStats={};if(c.tempHp){c.hp=Math.max(1,c.hp-c.tempHp);c.tempHp=0;}c.summonWindow=false;}g.players[g.active].mana={};g.active=1-g.active;startTurn(g);}

// Activated effects share one interpreter. Cards supply their trigger, targets and values.
const sourceEntries=p=>[p.district,...p.characters,...p.locations].flatMap(host=>[{source:host,host},...[...(host.skills||[]),...(host.equipment||[])].map(source=>({source,host}))]);
const abilityLimit=a=>a.limit||(['on-summon','on-play'].includes(a.trigger)?'summon':'turn');
export function abilityState(g,source,ability){
 const entry=sourceEntries(g.players[g.active]).find(e=>e.source===source);
 let reason='';
 if(g.winner!==null||g.pending)reason='Finish the current action first.';
 else if(!entry||source.hp===0)reason='This card is not active on your field.';
 else if(!['activated','on-summon','on-play'].includes(ability.trigger))reason='This is an automatic effect.';
 else if((abilityLimit(ability)==='summon'||['on-summon','on-play'].includes(ability.trigger))&&!source.summonWindow)reason='This effect is no longer available.';
 else if(ability.exhaust&&entry.host.attacked)reason='That character cannot act again this turn.';
 else if(abilityLimit(ability)!=='none'&&source.abilityUses?.[ability.id]===(abilityLimit(ability)==='turn'?g.turn:true))reason='This effect has already been used.';
 else if(!pay(g.players[g.active].mana,ability.cost||{},false))reason='Not enough mana.';
 return {enabled:!reason,reason};
}
export function attachmentChoices(g,card){return sourceEntries(g.players[g.active]).flatMap(({source,host})=>cardAbilities(definition(source)).filter(ability=>attachmentAbility(ability)&&abilityState(g,source,ability).enabled&&(ability.effects||[]).filter(e=>e.type==='attach').every(effect=>(effect.cardTypes||[]).includes(card.type==='equipment'?card.subtype:card.type)&&(card.type!=='equipment'||!host.equipment.some(e=>definition(e).subtype===card.subtype)))).map(ability=>({source,host,ability})));}
export function activateAbility(g,uid,abilityId,{targetUid='',handIndex=-1}={}){
 ready(g);const p=g.players[g.active],entry=sourceEntries(p).find(e=>e.source.uid===uid),source=entry?.source,host=entry?.host,ability=source&&cardAbilities(definition(source)).find(a=>a.id===abilityId);
 if(!ability)throw Error('Choose an available effect.');
 const state=abilityState(g,source,ability);if(!state.enabled)throw Error(state.reason);
 const ally=p.characters.find(c=>c.uid===targetUid),target=ability.target||'self';
 if(targetUid&&!ally)throw Error('Choose an allied character.');
 if(target==='ally'&&(!ally||ally===host))throw Error('Choose another allied character.');
 const targets=target==='self'?[host]:target==='ally'?[ally]:target==='self-and-ally'?[...new Set([host,ally].filter(Boolean))]:target==='all-allies'?p.characters:target==='leader'?p.characters.filter(c=>c.leader):null;
 if(!targets)throw Error('Unsupported effect target.');
 const effects=ability.effects||[],colors=['colorless','light','shadow','fire','water','wind','earth'];
 const values=(object,allowed)=>object&&Object.keys(object).length&&Object.entries(object).every(([key,value])=>allowed.includes(key)&&Number.isFinite(value)&&value>=0);
 if(!effects.length)throw Error('This effect has no actions.');
 if(ability.cost&&!values(ability.cost,colors)&&Object.keys(ability.cost).length)throw Error('Invalid effect cost.');
 // Check the complete effect before paying or changing any cards.
 for(const effect of effects){
  if(effect.type==='mana'){if(!values(effect.amounts,colors))throw Error('Invalid mana effect.');}
  else if(effect.type==='buff'){if(!values(effect.stats,['atk','def','int','hp']))throw Error('Invalid stat effect.');if(effect.duration&&effect.duration!=='turn')throw Error('Unsupported effect duration.');}
  else if(['heal','draw'].includes(effect.type)){if(!Number.isInteger(effect.amount)||effect.amount<0)throw Error('Invalid effect amount.');}
  else if(effect.type==='attach'){
   const d=catalog[p.hand[handIndex]];
   if(effects.filter(e=>e.type==='attach').length>1||definition(host).type!=='character')throw Error('Choose a character for this attachment.');
   if(!Number.isInteger(handIndex)||handIndex<0||!d||!['skill','equipment'].includes(d.type)||!(effect.cardTypes||[]).includes(d.type==='equipment'?d.subtype:d.type))throw Error('Choose a skill or artifact from your hand.');
   if(d.type==='equipment'&&host.equipment.some(e=>definition(e).subtype===d.subtype))throw Error('An '+d.subtype+' is already equipped.');
  }else throw Error('Unsupported effect action: '+effect.type);
 }
 if(Object.values(ability.cost||{}).some(value=>value>0))pay(p.mana,ability.cost);
 if(ability.exhaust){host.rested=true;host.attacked=true;}
 for(const effect of effects){
  if(effect.type==='mana')for(const [color,value]of Object.entries(effect.amounts))p.mana[color]=(p.mana[color]||0)+value;
  if(effect.type==='draw')draw(p,effect.amount);
  if(effect.type==='heal')for(const c of targets)heal(c,effect.amount);
  if(effect.type==='buff')for(const c of targets)for(const [stat,value]of Object.entries(effect.stats)){
   if(stat==='hp'){c.tempHp=(c.tempHp||0)+value;c.hp+=value;}
   else if(stat==='atk')c.tempAtk=(c.tempAtk||0)+value;
   else{c.tempStats||={};c.tempStats[stat]=(c.tempStats[stat]||0)+value;}
  }
  if(effect.type==='attach'){const id=p.hand.splice(handIndex,1)[0],d=catalog[id],item=unit(id);(d.type==='skill'?host.skills:host.equipment).push(item);if(d.onEquipHeal)heal(host,d.onEquipHeal);}
 }
 source.abilityUses||={};source.abilityUses[ability.id]=abilityLimit(ability)==='turn'?g.turn:true;
 g.log.push(definition(source).name+' activates '+triggerLabel(ability.trigger)+'.');checkWin(g);
}
// Compatibility entry points use the same generic effect execution.
export const rest=(g,uid)=>activateAbility(g,uid,'channel');
export const summonBlessing=(g,uid,allyUid='')=>activateAbility(g,uid,'summon-effect',{targetUid:allyUid});
export const attachSummonGift=(g,uid,handIndex)=>activateAbility(g,uid,'summon-attachment',{handIndex});
