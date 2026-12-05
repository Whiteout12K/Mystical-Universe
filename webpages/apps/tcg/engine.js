import {catalog,defaultDeck} from './cards.js';
import {cardAbilities,attachmentAbility,triggerLabel,manaCostParts} from './abilities.js';
import {recordLog} from './battle-log.js';
let serial=0;
const randomSources=new WeakMap();
export const definition=card=>catalog[card.id];
const cardType=d=>d.type.charAt(0).toUpperCase()+d.type.slice(1)+(d.subtype?' · '+d.subtype.charAt(0).toUpperCase()+d.subtype.slice(1):'');
const cardName=c=>definition(c).name+' ('+cardType(definition(c))+(c.leader?', Leader':'')+')';
const price=cost=>manaCostParts(cost).join(' + ');
const ownerOf=(g,source)=>g.players.findIndex(p=>[p.district,...p.characters,...p.locations,...p.ruins,...p.armory].some(c=>c===source||(c.skills||[]).includes(source)||(c.equipment||[]).includes(source)));
const sourceDetails=c=>({cardId:c.id,sourceUid:c.uid,cardType:cardType(definition(c))});
const discardCards=(player,cards)=>player.discard.push(...cards.map(card=>card.id));
const unit=(id,leader=false)=>({uid:'card-'+(++serial),id,hp:catalog[id].hp,leader,attacked:false,rested:false,blocked:false,tempAtk:0,tempHp:0,tempStats:{},summonWindow:true,abilityUses:{},skills:[],equipment:[]});
export function validateDeck(deck,leader){
 if(deck.length!==39)return 'A deck must contain exactly 40 cards including the district: 39 selected cards (including your leader) plus 1 district.';
 const counts={};for(const id of deck){if(!Object.hasOwn(catalog,id)||catalog[id].type==='district')return 'Choose valid deck cards.';if((counts[id]=(counts[id]||0)+1)>2)return 'A card can have at most two copies.';}
 if(catalog[leader]?.type!=='character'||!deck.includes(leader))return 'Your chosen leader must be a character in your deck.';
 return '';
}
const shuffle=(array,rng)=>{const a=[...array];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
export function createGame(config,rng=Math.random,{startingPlayer=0,mulligan=false}={}){
 if(![0,1].includes(startingPlayer))throw Error('Choose a starting player.');
 const players=config.map((c,i)=>{
  const deck=[...(c.deck||defaultDeck())],error=validateDeck(deck,c.leader);if(error)throw Error(error);
  if(catalog[c.district]?.type!=='district')throw Error('Choose a district.');
  deck.splice(deck.indexOf(c.leader),1);
  const pile=shuffle(deck,rng);
  return {name:c.name?.trim()||'Player '+(i+1),leaderUid:null,district:unit(c.district),characters:[unit(c.leader,true)],locations:[],ruins:[],armory:[],hand:pile.splice(0,7),deck:pile,discard:[],mana:{},drawSerial:0,drawEvents:[]};
 });
 if(players.length!==2)throw Error('Two players are required.');
 for(const p of players)p.leaderUid=p.characters[0].uid;
 const game={players,active:startingPlayer,startingPlayer,phase:mulligan?'opening':'play',openingPlayer:startingPlayer,openingComplete:[false,false],turn:0,pending:null,winner:null,log:[],triggerSerial:0,triggerEvents:[]};randomSources.set(game,rng);if(!mulligan)startTurn(game);return game;
}
export function resolveOpening(g,indexes=[]){
 if(g.phase!=='opening')throw Error('Opening hands are already settled.');
 const player=g.openingPlayer,p=g.players[player];
 if(!Array.isArray(indexes)||new Set(indexes).size!==indexes.length||indexes.some(i=>!Number.isInteger(i)||i<0||i>=p.hand.length)||indexes.length>p.deck.length)throw Error('Choose valid opening cards.');
 const returned=indexes.map(i=>p.hand[i]),replacements=p.deck.splice(0,indexes.length);indexes.forEach((index,i)=>p.hand[index]=replacements[i]);
 if(indexes.length)p.deck=shuffle([...p.deck,...returned],randomSources.get(g)||Math.random);
 recordLog(g,'Opening',p.name+(indexes.length?' replaces '+indexes.length+' opening card'+(indexes.length===1?'':'s')+'.':' keeps their opening hand.'),{player});g.openingComplete[player]=true;
 if(g.openingComplete.every(Boolean)){g.phase='play';startTurn(g);}else g.openingPlayer=1-player;
}
export const dp=p=>p.locations.reduce((n,c)=>n+definition(c).dp,0)+p.characters.reduce((n,c)=>n+(c.rested?definition(c).restDP||0:0),0);
const maxHp=c=>definition(c).hp+(c.tempHp||0);
const heal=(c,n)=>{const before=c.hp;c.hp=Math.min(maxHp(c),c.hp+n);return c.hp>before;};
function passive(g,source,trigger,visual=source,detail=''){
 g.triggerEvents.push({sequence:++g.triggerSerial,sourceUid:source.uid,visualUid:visual.uid,trigger});if(g.triggerEvents.length>32)g.triggerEvents.shift();
 const player=ownerOf(g,source),owner=player<0?g.active:player;
 recordLog(g,'Ability',g.players[owner].name+"’s "+cardName(source)+' triggers '+triggerLabel(trigger)+(detail?' — '+detail:'.'),{...sourceDetails(source),player:owner,trigger});
}
const draw=(p,n=1)=>{while(n-->0&&p.deck.length){p.hand.push(p.deck.shift());p.drawEvents.push({sequence:++p.drawSerial,index:p.hand.length-1});if(p.drawEvents.length>16)p.drawEvents.shift();}};
function takeHand(p,index){const [id]=p.hand.splice(index,1);p.drawEvents=p.drawEvents.filter(event=>event.index!==index).map(event=>event.index>index?{...event,index:event.index-1}:event);return id;}
export function stats(p,card){const d=definition(card),result={atk:d.atk||0,def:d.def||0,int:d.int||0};for(const k of ['atk','def','int'])result[k]+=card.tempStats?.[k]||0;for(const e of card.equipment||[])for(const k of ['atk','def','int'])result[k]+=definition(e)[k]||0;
 if(d.type==='character'){result.atk+=card.tempAtk||0;for(const loc of p.locations){const site=definition(loc);result.int+=site.intAura||0;result.def+=site.guardAura||0;if(d.affinity===site.affinity)result.atk+=site.matchAttack||0;}if(d.affinityAttack&&p.locations.some(l=>definition(l).affinity===d.affinity))result.atk+=d.affinityAttack;}
 if(d.type==='character'&&p.district.hp>0)for(const [stat,value]of Object.entries(definition(p.district).governingStats||{}))if(Object.hasOwn(result,stat))result[stat]+=value;
 return result;
}
export function pay(pool,cost,commit=true){const remaining={...pool};
 for(const [color,amount]of Object.entries(cost||{}))if(color!=='colorless'){if((remaining[color]||0)<amount)return false;remaining[color]-=amount;}
 let generic=cost?.colorless||0;
 for(const color of ['colorless','light','shadow','fire','water','wind','earth']){const use=Math.min(generic,remaining[color]||0);remaining[color]=(remaining[color]||0)-use;generic-=use;}
 if(generic)return false;if(commit){for(const k of Object.keys(pool))delete pool[k];Object.assign(pool,remaining);}return true;
}
function checkWin(g){if(g.winner!==null)return;for(let i=0;i<2;i++){const p=g.players[i],enemy=g.players[1-i],leaderDefeated=!enemy.characters.some(c=>c.uid===enemy.leaderUid&&c.hp>0),districtDefeated=enemy.district.hp<=0;if(dp(p)>=12||leaderDefeated||districtDefeated){g.winner=i;recordLog(g,'Victory',p.name+' wins'+(dp(p)>=12?' with 12 District Points!':leaderDefeated?' by defeating the opposing leader!':' by defeating the opposing district!'),{player:i});return;}}}
export function startTurn(g){if(g.winner!==null||g.phase==='opening')return;const p=g.players[g.active];g.turn++;p.mana={};recordLog(g,'Turn',p.name+' begins turn '+g.turn+'.');
 for(const card of [p.district,...p.locations]){card.attacked=false;card.rested=false;}
 for(const source of [p.district,...p.locations,...p.ruins]){if(source===p.district&&source.hp<=0)continue;const production=definition(source).production||{};for(const [k,v]of Object.entries(production))p.mana[k]=(p.mana[k]||0)+v;if(Object.values(production).some(v=>v>0))passive(g,source,'turn-start',p.ruins.includes(source)?p.district:source,'produces '+price(production)+' mana'+(p.ruins.includes(source)?' from its retained mana source':'')+'.');}
 for(const enemy of g.players[1-g.active].characters)enemy.blocked=false;
 for(const loc of p.locations){const d=definition(loc);if(d.turnMana){p.mana.colorless=(p.mana.colorless||0)+d.turnMana;passive(g,loc,'turn-start',loc,'produces '+d.turnMana+' [Colorless] mana.');}if(d.turnHeal){const leader=p.characters.find(c=>c.leader);if(leader){const before=leader.hp;if(heal(leader,d.turnHeal))passive(g,loc,'turn-start',loc,'restores '+(leader.hp-before)+' HP to '+cardName(leader)+'.');}}}
 for(const c of p.characters){c.attacked=false;c.rested=false;if(definition(c).passive==='heal'&&heal(c,1))passive(g,c,'turn-start',c,'restores 1 HP to self.');}
 if(g.turn>1){const before=p.hand.length;draw(p);recordLog(g,'Draw',p.name+(p.hand.length>before?' draws 1 card.':' cannot draw: the deck is empty.'));}else recordLog(g,'Draw',p.name+' skips the opening-turn draw.');checkWin(g);
}
const ready=g=>{if(g.winner!==null)throw Error('The match has ended.');if(g.phase==='opening')throw Error('Settle both opening hands first.');if(g.pending)throw Error('Resolve the pending attack first.');};
export function play(g,index,targetUid){ready(g);const p=g.players[g.active],id=p.hand[index],d=catalog[id];if(!d)throw Error('Select a card from your hand.');const target=p.characters.find(c=>c.uid===targetUid);
 if(d.type==='skill'&&!target)throw Error('Choose a character for this skill.');
 if(d.type!=='equipment'&&!pay(p.mana,d.cost))throw Error('Not enough mana.');
 takeHand(p,index);const card=unit(id);
 if(d.type==='character')p.characters.push(card);else if(d.type==='location')p.locations.push(card);else if(d.type==='skill')target.skills.push(card);else p.armory.push(card);
 recordLog(g,cardType(d),p.name+' plays '+cardName(card)+(d.type==='skill'?' onto '+cardName(target):d.type==='equipment'?' into the armory':'')+(d.type==='equipment'?' for no mana':price(d.cost)?' for '+price(d.cost)+' mana':'')+'.', {...sourceDetails(card),targetUid:d.type==='skill'?target.uid:undefined});
 if(d.summonDraw&&p.deck.length){const count=Math.min(d.summonDraw,p.deck.length);draw(p,d.summonDraw);passive(g,card,d.type==='character'?'on-summon':'on-play',card,'draws '+count+' card'+(count===1?'':'s')+'.');}
 if(d.type==='character'){
  if(p.district.hp>0)passive(g,p.district,'passive-effect');
  for(const loc of p.locations){const site=definition(loc);if(site.intAura||site.guardAura||site.matchAttack&&site.affinity===d.affinity)passive(g,loc,'passive-effect');}
  if(d.affinityAttack&&p.locations.some(loc=>definition(loc).affinity===d.affinity))passive(g,card,'passive-effect');
 }
 if(d.type==='location'){
  if(p.characters.some(c=>d.intAura||d.guardAura||d.matchAttack&&definition(c).affinity===d.affinity))passive(g,card,'passive-effect');
  for(const c of p.characters)if(definition(c).affinityAttack&&definition(c).affinity===d.affinity&&p.locations.filter(loc=>definition(loc).affinity===d.affinity).length===1)passive(g,c,'passive-effect');
 }
 checkWin(g);
}
export function equip(g,equipmentUid,targetUid){ready(g);const p=g.players[g.active],index=p.armory.findIndex(c=>c.uid===equipmentUid),target=p.characters.find(c=>c.uid===targetUid),item=p.armory[index];if(!item||!target)throw Error('Choose equipment and a character.');
 if(target.equipment.some(c=>definition(c).subtype===definition(item).subtype))throw Error('Only one '+definition(item).subtype+' may be equipped.');
 if(!pay(p.mana,definition(item).cost))throw Error('Not enough mana to equip.');p.armory.splice(index,1);target.equipment.push(item);recordLog(g,'Equip',p.name+' equips '+cardName(item)+' to '+cardName(target)+(price(definition(item).cost)?' for '+price(definition(item).cost)+' mana':'')+'.',{...sourceDetails(item),targetUid:target.uid});if(definition(item).onEquipHeal){const before=target.hp;if(heal(target,definition(item).onEquipHeal))passive(g,item,'on-equip',target,'restores '+(target.hp-before)+' HP to '+cardName(target)+'.');}
}
export function attack(g,uid,attackId=''){
 ready(g);const p=g.players[g.active],c=p.characters.find(c=>c.uid===uid);
 if(!c||c.attacked)throw Error('That character cannot attack again this turn.');
 const skill=c.skills.find(s=>s.uid===attackId),printed=(definition(c).attacks||[]).find(a=>'card:'+a.id===attackId);
 if(!skill&&!printed)throw Error('An attached attack skill or an explicitly printed card attack is required.');
 const s=stats(p,c),d=skill?definition(skill):printed;c.attacked=true;
 g.pending={attacker:uid,name:definition(c).name,skill:d.name,power:s.atk+(d.bonus||0),pierce:!!d.pierceInt&&s.int>=d.pierceInt};
 recordLog(g,'Attack',p.name+' attacks with '+cardName(c)+' using '+d.name+(skill?' (Skill)':' (Printed Attack)')+' — '+g.pending.power+' attack power'+(g.pending.pierce?', ignores DEF':'')+'.',{...sourceDetails(c),attackId:skill?.id||printed.id});
 if(definition(c).onAttackHeal){const before=c.hp;if(heal(c,definition(c).onAttackHeal))passive(g,c,'on-attack',c,'restores '+(c.hp-before)+' HP to self.');}
 if(d.attackHeal){const before=c.hp;if(heal(c,d.attackHeal))passive(g,skill||c,'after-attack',c,'restores '+(c.hp-before)+' HP to '+cardName(c)+'.');}
}
export function legalTargets(g){if(!g.pending||g.winner!==null)return [];const p=g.players[1-g.active];return [...p.characters,...p.locations,p.district].filter(c=>c.hp>0);}
export function defend(g,uid,{drawOnBlock=false}={}){if(!g.pending||g.winner!==null)throw Error('No attack to defend.');const p=g.players[1-g.active],target=legalTargets(g).find(c=>c.uid===uid);if(!target)throw Error('Choose a legal defender.');const guard=definition(target).guard||0,restBlock=target.rested&&!target.blocked?definition(target).restBlock||0:0,raw=Math.max(0,g.pending.power-(g.pending.pierce?0:stats(p,target).def)),hit=Math.max(0,raw-guard-restBlock),listeners=p.characters.filter(c=>c.uid!==uid&&c.rested&&definition(c).allyBlockDraw);
 if(guard&&raw>0)passive(g,target,'on-block',target,'reduces incoming damage by '+Math.min(raw,guard)+'.');if(restBlock&&raw>guard)passive(g,target,'while-resting',target,'reduces incoming damage by '+Math.min(raw-guard,restBlock)+'.');
 target.blocked=true;target.hp=Math.max(0,target.hp-hit);recordLog(g,'Damage',p.name+' chooses '+cardName(target)+' to receive '+g.pending.name+'’s '+g.pending.skill+': '+hit+' damage; '+target.hp+' HP remaining'+(target.hp===0?' — defeated.':'.'),{...sourceDetails(target),player:1-g.active});
 if(!target.hp){const d=definition(target);if(d.type==='character'){p.characters=p.characters.filter(c=>c!==target);const equipment=target.equipment.splice(0),skills=target.skills.splice(0);p.armory.push(...equipment);discardCards(p,[...skills,target]);recordLog(g,'Discard',cardName(target)+' goes to discard'+(skills.length?' with '+skills.map(cardName).join(', '):'')+'.'+(equipment.length?' '+equipment.map(cardName).join(', ')+' return'+(equipment.length===1?'s':'')+' to '+p.name+'’s armory.':''),{...sourceDetails(target),player:1-g.active});}else if(d.type==='location'){p.locations=p.locations.filter(c=>c!==target);p.ruins.push({id:target.id,uid:'mana-'+target.uid});discardCards(p,[target]);recordLog(g,'Discard',cardName(target)+' goes to discard; loses '+d.dp+' DP but retains '+price(d.production)+' mana production.',{...sourceDetails(target),player:1-g.active});}else{discardCards(p,[target]);recordLog(g,'Discard',cardName(target)+' goes to discard.',{...sourceDetails(target),player:1-g.active});}}
 if(drawOnBlock&&definition(target).type==='character'&&listeners.length&&pay(p.mana,{light:1})){const deckBefore=p.deck.length;draw(p);passive(g,listeners[0],'on-ally-block',listeners[0],p.name+' spends 1 [Light] mana to draw '+(p.deck.length<deckBefore?'1 card':'no cards (empty deck)')+' after '+cardName(target)+' blocks.');}
 g.pending=null;checkWin(g);
}
export function endTurn(g){ready(g);recordLog(g,'Turn',g.players[g.active].name+' ends turn '+g.turn+'. Unspent mana expires; temporary buffs end.');for(const {source:c}of sourceEntries(g.players[g.active])){c.tempAtk=0;c.tempStats={};if(c.tempHp){c.hp=Math.max(1,c.hp-c.tempHp);c.tempHp=0;}c.summonWindow=false;}g.players[g.active].mana={};g.active=1-g.active;startTurn(g);}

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
 if(ability.exhaust){const wasRested=host.rested;host.rested=true;host.attacked=true;if(!wasRested&&definition(host).restDP)passive(g,host,'while-resting',host,'contributes +'+definition(host).restDP+' DP while resting.');}
 const results=[];
 for(const effect of effects){
  if(effect.type==='mana'){for(const [color,value]of Object.entries(effect.amounts))p.mana[color]=(p.mana[color]||0)+value;results.push('creates '+price(effect.amounts)+' mana');}
  if(effect.type==='draw'){const count=Math.min(effect.amount,p.deck.length);draw(p,effect.amount);results.push('draws '+count+' card'+(count===1?'':'s'));}
  if(effect.type==='heal')for(const c of targets){const before=c.hp;heal(c,effect.amount);results.push('restores '+(c.hp-before)+' HP to '+cardName(c));}
  if(effect.type==='buff'){results.push('grants '+targets.map(cardName).join(' and ')+' '+Object.entries(effect.stats).map(([stat,value])=>'+'+value+' '+stat.toUpperCase()).join(', ')+' until turn end');for(const c of targets)for(const [stat,value]of Object.entries(effect.stats)){
   if(stat==='hp'){c.tempHp=(c.tempHp||0)+value;c.hp+=value;}
   else if(stat==='atk')c.tempAtk=(c.tempAtk||0)+value;
   else{c.tempStats||={};c.tempStats[stat]=(c.tempStats[stat]||0)+value;}
  }}
  if(effect.type==='attach'){const id=takeHand(p,handIndex),d=catalog[id],item=unit(id);(d.type==='skill'?host.skills:host.equipment).push(item);results.push('attaches '+cardName(item)+' to '+cardName(host)+' for no mana');if(d.onEquipHeal&&heal(host,d.onEquipHeal))passive(g,item,'on-equip',host);}
 }
 source.abilityUses||={};source.abilityUses[ability.id]=abilityLimit(ability)==='turn'?g.turn:true;
 recordLog(g,'Ability',p.name+' uses '+cardName(source)+' — '+(ability.name||triggerLabel(ability.trigger))+(host!==source?' on '+cardName(host):'')+(ability.exhaust?' (Rest)':'')+(price(ability.cost)?' for '+price(ability.cost)+' mana':'')+': '+results.join('; ')+'.',{...sourceDetails(source),abilityId:ability.id,trigger:ability.trigger,targetUids:targets.map(c=>c.uid)});checkWin(g);
}
// Compatibility entry points use the same generic effect execution.
export const rest=(g,uid)=>activateAbility(g,uid,'channel');
export const summonBlessing=(g,uid,allyUid='')=>activateAbility(g,uid,'summon-effect',{targetUid:allyUid});
export const attachSummonGift=(g,uid,handIndex)=>activateAbility(g,uid,'summon-attachment',{handIndex});
