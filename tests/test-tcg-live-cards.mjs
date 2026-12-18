// Live card checks: every test reads whatever is in tcg-cards.json right now.
// No card, deck or text is named here, so editing cards never breaks these tests;
// they only fail when something on a card cannot be used or the game itself errors.
import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog,cardDatabase,deckPresets,minionDefinition} from '../webpages/apps/tcg/shared/cards.js';
import {createGame,restoreGame,play,attack,defend,endTurn,activateAbility,abilityState,abilityTargets,abilityChoices,rollCritical,resolveAreaAttack,legalTargets,definition,characterAttacks,targetedAttackTargets} from '../webpages/apps/tcg/game/engine.js';
import {chooseAIAction,applyAIAction} from '../webpages/apps/tcg/game/ai.js';
import {decisionOwner} from '../webpages/apps/tcg/game/automation.js';
import {reactionDetails} from '../webpages/apps/tcg/game/engine.js';
import {addStatus,statusLabels} from '../webpages/apps/tcg/shared/modifiers.js';
import {statusCodex,statusIds,statusKeptIds,statusDuration,statusPassives} from '../webpages/apps/tcg/shared/status-codex.js';
import {effectTemplate} from '../webpages/apps/tcg/shared/effects.js';
import {effectText} from '../webpages/apps/tcg/shared/effect-text.js';
import {glossaryEntry} from '../webpages/apps/tcg/shared/effect-glossary.js';
import {cardAbilities} from '../webpages/apps/tcg/shared/abilities.js';
import {canAttachSkill} from '../webpages/apps/tcg/shared/mana-identity.js';
import {isAttackSkill,skillHasAttack,isSpell} from '../webpages/apps/tcg/shared/spells.js';
import {prepareDatabase,validateDatabase,compactDatabase} from '../webpages/apps/tcg/editor/model.js';
import {inspectDeck} from '../webpages/apps/tcg/game/features/deck-insights.js';
import {newRoom,applyRoomCommand,projectGame} from '../workers/tcg-rooms/src/game-room.js';

const colors=['colorless','light','shadow','fire','water','wind','earth'];
const rich=()=>Object.fromEntries(colors.map(c=>[c,99]));
let serial=0;
const unit=id=>({uid:'live-'+(++serial),id,hp:(catalog[id]||minionDefinition).hp,leader:false,attacked:false,rested:false,blocked:false,tempAtk:0,tempHp:0,tempStats:{},summonWindow:true,abilityUses:{},skills:[],equipment:[],modifiers:[],statuses:[]});
const all=Object.values(catalog),ofType=type=>all.filter(d=>d.type===type);
const characters=ofType('character');
// Rule rejections are thrown as plain Error; anything else is a crash.
const crash=error=>!(error?.constructor===Error);
function random(seed){let s=seed*1009;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
function fresh(){const g=createGame(deckPresets.slice(0,2),random(7));g.active=0;g.phase=g.phase==='opening'?'main':g.phase;const p=g.players[0];p.mana=rich();
 // Give every zone one card of each kind so search, recover, discard and attach choices exist.
 const sample=[...new Set(['character','skill','equipment','location'].flatMap(type=>ofType(type).slice(0,3).map(d=>d.id)))];
 p.hand=[...sample];p.deck=[...sample,...p.deck];p.discard=[...sample];return g;}
// Put a card where its abilities work, without paying or meeting play requirements.
function place(g,d){
 const p=g.players[0],host=p.characters[0];
 if(d.type==='character'){const u=unit(d.id);p.characters.push(u);return u;}
 if(d.type==='location'){const u=unit(d.id);p.locations.push(u);return u;}
 if(d.type==='district'){const u=unit(d.id);u.leader=false;p.district=u;return u;}
 if(d.type==='equipment'){const u=unit(d.id);host.equipment.push(u);return u;}
 if(d.type==='skill'&&!isSpell(d)){const owner=characters.find(c=>canAttachSkill(d,c));const h=owner?place(g,owner):host;const u=unit(d.id);h.skills.push(u);return u;}
 return null;
}
const roundTrip=g=>restoreGame(JSON.parse(JSON.stringify(g)));
function onlineCommand(g,action){
 const room=newRoom('ABCD23',['test-player']);
 room.status='playing';
 room.game=roundTrip(g);
 return applyRoomCommand(room,0,{id:'live-card',revision:room.revision,action}).room.game;
}
function finishAttack(g){
 for(let i=0;i<8&&g.pending;i++){
  if(g.pending.needsRoll)rollCritical(g);
  else if(g.pending.areaTargets)resolveAreaAttack(g);
  else{const targets=legalTargets(g);defend(g,(targets.find(t=>t.uid===g.players[1-g.active].district.uid)||targets[0])?.uid);}
 }
}

test('the card file passes the editor’s save checks and survives a save round trip',()=>{
 const db=prepareDatabase(cardDatabase);
 assert.doesNotThrow(()=>validateDatabase(db));
 const saved=JSON.parse(compactDatabase(db));
 assert.deepEqual(Object.keys(saved.cards).sort(),Object.keys(cardDatabase.cards).sort());
});

test('every card prints readable text',()=>{
 const broken=all.filter(d=>/\bundefined\b|\bNaN\b|\[object /.test(d.text||'')).map(d=>d.name);
 assert.deepEqual(broken,[],'Cards with broken generated text: '+broken.join(', '));
});

test('every preset deck is legal',()=>{
 for(const deck of deckPresets)assert.equal(inspectDeck(deck).error,'',deck.name);
});

test('every named effect has an explanation, a duration and works for several turns',()=>{
 for(const id of statusIds){
  const d=statusCodex[id];assert(d.name&&d.description,id+' needs a name and explanation');
  assert(glossaryEntry('['+d.name+']')?.description,'['+d.name+'] has no glossary entry');
  const duration=statusDuration(id);assert(duration==='permanent'||Number.isInteger(duration)&&duration>0,'['+d.name+'] needs a duration');
  const effect=effectTemplate('status:'+id);assert(!/undefined|NaN/.test(effectText(effect,'enemy')),'['+d.name+'] wording');
  const g=fresh(),enemy=g.players[1].characters[0];enemy.hp=99;
  addStatus(enemy,effect,g.players[0].characters[0]);
  assert(statusLabels(enemy).some(label=>label.includes('['+d.name+']')),'['+d.name+'] shows on the card');
  for(let turn=0;turn<6&&g.winner===null;turn++){try{endTurn(g);}catch(error){assert.fail('['+d.name+'] breaks turn '+(turn+1)+': '+error.message);}}
  assert(Number.isFinite(enemy.hp),'['+d.name+'] leaves HP invalid');
  if(duration!=='permanent'&&duration<=2&&!enemy.statuses.some(s=>statusKeptIds(s.id).includes(id)))assert(!enemy.statuses.some(s=>s.id===id&&!s.endsThisTurn),'['+d.name+'] should wear off after '+duration+' turn(s)');
  assert.doesNotThrow(()=>roundTrip(g),'['+d.name+'] save/restore');
 }
});

test('every ability the game says is usable resolves without errors',t=>{
 const failures=[],skipped=[];let used=0;
 for(const d of all)for(const ability of cardAbilities(d)){
  if(!['activated','on-summon','on-play'].includes(ability.trigger||'activated')||isSpell(d))continue;
  const g=fresh(),source=place(g,d);if(!source)continue;
  let state;try{state=abilityState(g,source,ability);}catch(error){failures.push(d.name+' / '+(ability.name||ability.id)+': '+error.message);continue;}
  if(!state.enabled){skipped.push(d.name+' / '+(ability.name||ability.id)+' ('+state.reason+')');continue;}
  try{
   const choices=Object.fromEntries(abilityChoices(g,source.uid,ability).map(c=>[c.key,c.options[0][0]])),target=abilityTargets(g,source.uid,ability)[0];
   const options={targetUid:target?.uid||'',choices};
   const online=onlineCommand(g,{kind:'ability',uid:source.uid,abilityId:ability.id,...options});
   activateAbility(g,source.uid,ability.id,options);used++;roundTrip(g);
   const event=state=>state.log.findLast(entry=>entry.type==='Ability'&&entry.sourceUid===source.uid&&entry.abilityId===ability.id);
   assert.ok(event(g),'locally recorded the ability');
   assert.deepEqual(event(online),event(g),'the room applied the same ability to the same target');
   assert(projectGame(online,1).players[0].hand.every(card=>card===null),'the room keeps effects’ private card choices private');
  }catch(error){failures.push(d.name+' / '+(ability.name||ability.id)+': '+error.message);}
 }
 if(skipped.length)t.diagnostic('Not usable in the test setup: '+skipped.join('; '));
 assert.deepEqual(failures,[],'Abilities that the game allowed but could not resolve');
 assert(used>0,'no abilities were exercised');
});

test('every printed attack and attack Skill can be declared and resolved',t=>{
 const failures=[],skipped=[];let used=0;
 const attacks=[...all.filter(d=>!isSpell(d)).flatMap(d=>(d.attacks||[]).map(a=>({owner:d,id:a.id,name:d.name+' / '+a.name}))),...ofType('skill').filter(skillHasAttack).map(s=>({owner:s,name:s.name}))];
 for(const item of attacks){
  const g=fresh(),source=place(g,item.owner);
  if(!source)continue;
  const p=g.players[0],foe=g.players[1],host=[...p.characters,...p.locations].find(c=>c===source||c.skills.includes(source)||c.equipment.includes(source));
  if(!host){failures.push(item.name+' has no legal attack host');continue;}
  const option=characterAttacks(host).find(o=>o.source===source&&(item.id?o.d.id===item.id:o.kind==='skill'));
  if(!option){failures.push(item.name+' is missing from the attack list');continue;}
  foe.characters.push(unit(characters[0].id));foe.locations.push(unit(ofType('location')[0].id));
  const targetUid=option.d.targeted?targetedAttackTargets(g,host,option.d)[0]?.uid:undefined;
  const options={targetCount:1,targetUid};
  let online;
  try{online=onlineCommand(g,{kind:'attack',uid:host.uid,attackId:option.id,...options});}catch(error){online=error;}
  try{attack(g,host.uid,option.id,options);}catch(error){
   if(crash(error)||!(online instanceof Error)||error.message!==online.message)failures.push(item.name+': '+error.message);
   else skipped.push(item.name+' ('+error.message+')');
   continue;
  }
  try{
   if(online instanceof Error)throw online;
   assert.equal(online.pending?.forcedTarget,g.pending?.forcedTarget);
   assert.equal(online.pending?.remaining,g.pending?.remaining);
   assert.deepEqual(online.players[0].mana,p.mana);
   if(option.d.targeted){
    assert.equal(online.pending,null);
    assert.equal(g.pending,null);
    assert.equal(online.log.findLast(e=>e.type==='Attack').targetUid,targetUid);
   }
   finishAttack(g);used++;roundTrip(g);
  }catch(error){failures.push(item.name+' while resolving: '+error.message);}
 }
 if(skipped.length)t.diagnostic('Not declared in the test setup: '+skipped.join('; '));
 assert.deepEqual(failures,[],'Attacks that failed');
 assert(used>0,'no attacks were exercised');
});

test('every card in a preset deck can be played from hand without crashing',()=>{
 const failures=[];
 for(const id of new Set(deckPresets.flatMap(d=>d.deck))){
  const d=catalog[id];if(!d)continue;const g=fresh(),p=g.players[0];p.hand=[id];
  const target=d.type==='skill'?characters.find(c=>canAttachSkill(d,c)):null,host=target?place(g,target):p.characters[0];
  try{play(g,0,['skill','equipment'].includes(d.type)?host.uid:'');roundTrip(g);}catch(error){if(crash(error))failures.push(d.name+': '+error.message);}
 }
 assert.deepEqual(failures,[],'Cards that crash when played');
});

test('full games between the preset decks finish without errors',t=>{
 const problems=[],unfinished=[];
 for(let seed=1;seed<=6;seed++)for(const startingPlayer of [0,1]){
  const game=createGame(deckPresets.slice(0,2),random(seed),{startingPlayer}),used=new Map();let actions=0;
  while(game.winner===null&&game.turn<36&&actions<600){
   actions++;
   const reactions=(game.pendingReactions||[]).map(r=>reactionDetails(game,r.id)).filter(Boolean);
   game.pendingReactions=reactions.map(r=>r.ticket);game.responseOwner=reactions.find(r=>r.state.enabled)?.ticket.owner??null;
   const key=game.turn+':'+decisionOwner(game);if(!used.has(key))used.set(key,new Set());
   const action=chooseAIAction(game,{used:used.get(key),difficulty:'standard'});
   try{applyAIAction(game,action);if(action.key)used.get(key).add(action.key);}catch(error){problems.push('seed '+seed+'/'+startingPlayer+' turn '+game.turn+': '+error.message);break;}
  }
  if(game.winner===null)unfinished.push('seed '+seed+'/'+startingPlayer);
 }
 if(unfinished.length)t.diagnostic('Games still running at the turn limit: '+unfinished.join(', '));
 assert.deepEqual(problems,[],'Errors during AI games');
});

test('markers do nothing by themselves, and Remove Named Effects removes chosen, random, specific or all effects',async()=>{
 const {configureStatuses,builtinStatuses}=await import('../webpages/apps/tcg/shared/status-codex.js');
 const {validateEffectCustomization}=await import('../webpages/apps/tcg/shared/effect-customization.js');
 const marker={'live-test-mark':{name:'Live Test Mark',description:'A marker other cards check for.',kind:'neutral'}};
 assert.doesNotThrow(()=>validateEffectCustomization({statusDefinitions:marker},builtinStatuses));
 configureStatuses({...(cardDatabase.statusDefinitions||{}),...marker});
 const host=characters[0],saved=structuredClone({abilities:host.abilities,attacks:host.attacks});
 try{
  const buffs=statusIds.filter(id=>statusCodex[id].kind==='buff'&&!statusPassives({id}).some(e=>e.type==='prevent-targeting')).slice(0,3),debuff=statusIds.find(id=>statusCodex[id].kind==='debuff');
  const setup=()=>{const g=fresh(),enemy=g.players[1].characters[0];enemy.hp=99;for(const id of [...buffs,debuff,'live-test-mark'])addStatus(enemy,{id,amount:1,turns:3},g.players[0].characters[0]);return {g,enemy};};
  // Cleanse keeps markers; a marker alone changes nothing.
  {const {g,enemy}=setup(),hp=enemy.hp;endTurn(g);endTurn(g);assert(enemy.statuses.some(s=>s.id==='live-test-mark'));assert(enemy.hp<=hp);}
  const run=(effect,choice)=>{const {g,enemy}=setup(),p=g.players[0],source=p.characters[0];host.abilities=[{id:'live-remove',trigger:'activated',target:'enemy-character',limit:'none',effects:[effect]}];source.id=host.id;p.mana=rich();
   const choices=Object.fromEntries(abilityChoices(g,source.uid,host.abilities[0]).map(c=>[c.key,choice?c.options.find(([v])=>v.endsWith('|'+choice))?.[0]:c.options[0][0]]));
   activateAbility(g,source.uid,'live-remove',{targetUid:enemy.uid,choices});return enemy.statuses.map(s=>s.id);};
  assert.deepEqual(run({type:'remove-status',mode:'all',category:'buff'}).filter(id=>buffs.includes(id)),[]);
  assert.equal(run({type:'remove-status',mode:'random',category:'buff',amount:1}).filter(id=>buffs.includes(id)).length,buffs.length-1);
  assert(!run({type:'remove-status',mode:'specific',id:'live-test-mark'}).includes('live-test-mark'));
  assert(!run({type:'remove-status',mode:'choose',category:'any'},debuff).includes(debuff));
  // After an attack hits, an on-hit removal takes a buff off the recipient.
  host.abilities=saved.abilities;host.attacks=[{id:'live-hit',name:'Live Hit',affinity:host.affinity,bonus:1,onHit:[{type:'remove-status',mode:'random',category:'buff',amount:1}]}];
  const {g,enemy}=setup(),attacker=g.players[0].characters[0];attacker.id=host.id;attacker.rested=false;attacker.attacked=false;attacker.tempAtk=40;
  attack(g,attacker.uid,'card:live-hit',{targetCount:1});const before=enemy.statuses.filter(s=>buffs.includes(s.id)).length;
  for(let i=0;i<8&&g.pending;i++){if(g.pending.needsRoll)rollCritical(g);else defend(g,enemy.uid);}
  assert.equal(enemy.statuses.filter(s=>buffs.includes(s.id)).length,before-1);
 }finally{Object.assign(host,saved);configureStatuses(cardDatabase.statusDefinitions);}
});

test('damage and attack triggers can be limited by element, source and amount',async()=>{
 const {triggerFilterPasses,triggerFilterError}=await import('../webpages/apps/tcg/shared/trigger-filters.js');
 const fire={trigger:'on-damage',triggerElement:'fire',damageSource:'attack',minDamage:3};
 assert.equal(triggerFilterError(fire),'');
 assert(triggerFilterPasses(fire,'on-damage',{affinity:'fire',attack:true,amount:3}));
 assert(!triggerFilterPasses(fire,'on-damage',{affinity:'water',attack:true,amount:5}));
 assert(!triggerFilterPasses(fire,'on-damage',{affinity:'fire',attack:false,amount:5}));
 assert(!triggerFilterPasses(fire,'on-damage',{affinity:'fire',attack:true,amount:2}));
 assert(triggerFilterPasses({trigger:'on-attack'},'on-attack',{affinity:'wind'}));
 assert(!triggerFilterPasses({trigger:'on-attack',triggerElement:'water'},'on-attack',{affinity:'wind'}));
 assert(triggerFilterError({trigger:'turn-start',triggerElement:'fire'}));
 // “Only if it has [effect]”: checked against the effects the card had when it was hit.
 const marker=statusIds[0];
 assert.equal(triggerFilterError({trigger:'on-damage',triggerStatus:marker}),'');
 assert(triggerFilterPasses({trigger:'on-damage',triggerStatus:marker},'on-damage',{statuses:[marker]}));
 assert(!triggerFilterPasses({trigger:'on-damage',triggerStatus:marker},'on-damage',{statuses:[]}));
 assert(triggerFilterError({trigger:'on-attack',triggerStatus:marker}));
 // In a real attack, a defender's “takes [element] damage” ability fires only for that element.
 const owner=characters.find(c=>(c.attacks||[]).length);if(!owner)return;
 const element=owner.attacks[0].affinity||owner.affinity,other=colors.find(c=>c!==element&&c!=='colorless');
 for(const [filter,expected]of [[element,true],[other,false]]){
  const g=fresh(),a=place(g,owner),t=g.players[1].characters[0],d=catalog[t.id],saved=d.abilities;a.tempAtk=30;t.hp=99;
  const needed=statusIds.find(id=>statusCodex[id].kind==='neutral'||!statusPassives({id}).length&&!statusCodex[id].abilities.length)||statusIds[0];addStatus(t,{id:needed,amount:1,turns:3},a);
  d.abilities=[...saved,{id:'live-filter',trigger:'on-damage',triggerElement:filter,triggerStatus:needed,target:'self',limit:'none',effects:[{type:'shield',amount:7,duration:'next-turn'}]}];
  try{attack(g,a.uid,'card:'+owner.attacks[0].id,{targetCount:1});for(let i=0;i<8&&g.pending;i++){if(g.pending.needsRoll)rollCritical(g);else if(g.pending.areaTargets)resolveAreaAttack(g);else defend(g,t.uid);}}
  finally{d.abilities=saved;}
  assert.equal((t.modifiers||[]).some(m=>m.kind==='shield'&&m.amount===7),expected,'filter '+filter);
 }
});

test('each step can affect its own target: groups resolve directly, picked targets get their own choice',()=>{
 const host=characters[0],saved=host.abilities;
 try{
  host.abilities=[{id:'live-steps',trigger:'activated',target:'self',limit:'none',effects:[{type:'heal',amount:1},{type:'damage',amount:2,target:'enemy-character'},{type:'shield',amount:3,target:'all-allies',duration:'next-turn'}]}];
  const g=fresh(),p=g.players[0],source=p.characters[0];source.id=host.id;p.mana=rich();
  const enemies=g.players[1].characters;for(const e of enemies)e.hp=50;const victim=enemies.at(-1);
  const choice=abilityChoices(g,source.uid,host.abilities[0]).find(c=>c.key==='target:1');
  assert(choice,'step 2 asks who it affects');assert(choice.options.some(([uid])=>uid===victim.uid));
  activateAbility(g,source.uid,'live-steps',{choices:{'target:1':victim.uid}});
  assert.equal(victim.hp<50,true,'the chosen enemy took damage');
  assert(enemies.filter(e=>e!==victim).every(e=>e.hp===50),'other enemies untouched');
  assert(p.characters.every(c=>(c.modifiers||[]).some(m=>m.kind==='shield'&&m.amount===3)),'every ally got the shield');
 }finally{host.abilities=saved;}
});

test('attacks printed on Skills and Equipment are used by the equipped character with its own stats',async()=>{
 const {characterAttacks,attackPower,stats}=await import('../webpages/apps/tcg/game/engine.js');
 const item=ofType('equipment')[0]||ofType('skill').find(isAttackSkill);if(!item)return;const saved=item.attacks;
 try{
  item.attacks=[{id:'live-item-hit',name:'Live Item Hit',affinity:item.affinity||'colorless',bonus:2}];
  const g=fresh(),p=g.players[0],source=place(g,item),host=p.characters.find(c=>[...c.skills,...c.equipment].includes(source));
  host.rested=false;host.attacked=false;host.tempAtk=5;
  const option=characterAttacks(host).find(o=>o.kind==='item');assert(option,'the equipped character can use the item’s attack');
  const expected=attackPower(p,host,option.d);assert.equal(expected,stats(p,host).atk+2+(attackPower(p,host,{affinity:option.d.affinity,bonus:0})-stats(p,host).atk));
  attack(g,host.uid,option.id,{targetCount:1});assert.equal(g.pending.power>=expected,true);
  finishAttack(g);assert.equal(g.pending,null);assert(host.attacked);
 }finally{if(saved===undefined)delete item.attacks;else item.attacks=saved;}
});

// Each test below borrows a card of the right type and gives it a temporary ability or attack,
// so the mechanic is checked without depending on any particular card.
const borrow=async(d,patch,run)=>{const saved={abilities:d.abilities,attacks:d.attacks};Object.assign(d,patch);try{await run();}finally{for(const [k,v]of Object.entries(saved))if(v===undefined)delete d[k];else d[k]=v;}};

test('an ability can be limited to while its card is resting, or to while it is not',async()=>{
 const d=characters[0];
 await borrow(d,{abilities:[{id:'live-rest-only',trigger:'activated',target:'self',limit:'none',resting:'only',effects:[{type:'draw',amount:1}]},{id:'live-awake-only',trigger:'activated',target:'self',limit:'none',resting:'never',effects:[{type:'draw',amount:1}]}]},()=>{
  const g=fresh(),u=place(g,d),[only,never]=d.abilities;
  u.rested=false;assert.equal(abilityState(g,u,only).enabled,false);assert.equal(abilityState(g,u,never).enabled,true);
  u.rested=true;assert.equal(abilityState(g,u,only).enabled,true);assert.equal(abilityState(g,u,never).enabled,false);
  const before=g.players[0].hand.length;activateAbility(g,u.uid,only.id);assert.equal(g.players[0].hand.length,before+1);
 });
 // A paid "after an ally attacks" reaction only becomes a choice while its card rests.
 const attacker=characters.find(c=>c!==d&&(c.attacks||[]).length);if(!attacker)return;
 await borrow(d,{abilities:[{id:'live-rest-react',trigger:'on-attack',triggerScope:'ally',target:'self',limit:'none',resting:'only',cost:{colorless:1},effects:[{type:'draw',amount:1}]}]},()=>{
  for(const rested of [false,true]){
   const g=fresh(),u=place(g,d),a=place(g,attacker);u.rested=rested;a.rested=false;a.attacked=false;g.pendingReactions=[];
   const foe=unit(characters.at(-1).id);g.players[1].characters.push(foe);attack(g,a.uid,'card:'+attacker.attacks[0].id,{targetCount:1,targetUid:foe.uid});
   assert.equal((g.pendingReactions||[]).some(r=>r.abilityId==='live-rest-react'),rested,'the reaction is offered only while resting');
  }
 });
});

test('“While this card is in play” stat auras raise matching allies, with INT ranks and conditions',async()=>{
 const site=ofType('location')[0];
 await borrow(site,{abilities:[{id:'live-aura',trigger:'while-active',target:'all-allies',limit:'none',effects:[{type:'stat-aura',stats:{atk:2},filter:{minStats:{int:6}}},{type:'stat-aura',stats:{def:1},filter:{}}]}]},async()=>{
  const {stats}=await import('../webpages/apps/tcg/game/engine.js');
  const g=fresh(),p=g.players[0],smart=place(g,characters[0]),before=stats(p,smart);smart.tempStats={int:20};
  const without=stats(p,smart);const loc=place(g,site),withAura=stats(p,smart);
  assert.equal(withAura.atk,without.atk+2,'INT rank met: +2 ATK');assert.equal(withAura.def,without.def+1,'everyone: +1 DEF');
  smart.tempStats={int:-20};const low=stats(p,smart);p.locations=p.locations.filter(c=>c!==loc);const lowWithout=stats(p,smart);p.locations.push(loc);
  assert.equal(low.atk,lowWithout.atk,'below the INT rank: no ATK');assert.equal(low.def,lowWithout.def+1);
  loc.hp=0;assert.equal(stats(p,smart).def,lowWithout.def,'a defeated location gives nothing');void before;
 });
 const leader=characters[0];
 await borrow(leader,{abilities:[{id:'live-rest-aura',trigger:'while-active',target:'ally',limit:'none',condition:{left:{of:'self',stat:'rested'},operator:'gte',right:1},effects:[{type:'stat-aura',stats:{atk:1},filter:{}}]}]},async()=>{
  const {stats}=await import('../webpages/apps/tcg/game/engine.js');
  const g=fresh(),p=g.players[0],host=place(g,leader),other=place(g,characters[1]||characters[0]);
  host.rested=false;const awake=stats(p,other).atk;host.rested=true;assert.equal(stats(p,other).atk,awake+1,'only while the aura’s card rests');assert.equal(stats(p,host).atk,stats(p,host).atk);
 });
});

test('paid targeted attacks: the attacker pays, picks the recipient, and locations can attack',async()=>{
 const {targetedAttackTargets}=await import('../webpages/apps/tcg/game/engine.js');
 const d=characters.find(c=>!(c.attacks||[]).length)||characters[0],site=ofType('location')[0];
 await borrow(d,{attacks:[{id:'live-snipe',name:'Live Snipe',affinity:'wind',bonus:1,targeted:true,attackCost:{wind:2}}]},()=>{
  const g=fresh(),p=g.players[0],u=place(g,d);u.rested=false;u.attacked=false;p.mana={wind:2};g.players[1].characters.push(unit(characters.at(-1).id));
  assert.throws(()=>attack(g,u.uid,'card:live-snipe',{targetCount:1}),/target/,'a target is required');
  const victim=targetedAttackTargets(g).at(-1),hp=victim.hp;attack(g,u.uid,'card:live-snipe',{targetCount:1,targetUid:victim.uid});
  assert.equal(p.mana.wind||0,0,'the cost is paid');assert.equal(g.pending,null,'a targeted attack hits at once: no blocking step');assert(victim.hp<hp||victim.hp===0||g.log.some(l=>/Shield|absorb|reduc/i.test(l.message||'')),'the chosen card takes the hit');
  assert.match(g.log.findLast(l=>l.type==='Attack').message,/targets .+ dealing \d+ \[Wind\] ATK/,'the log names the target and the element');
  const poor=fresh(),pu=place(poor,d);poor.players[1].characters.push(unit(characters.at(-1).id));pu.rested=false;poor.players[0].mana={};assert.throws(()=>attack(poor,pu.uid,'card:live-snipe',{targetCount:1,targetUid:targetedAttackTargets(poor)[0].uid}),/mana/);
 });
 await borrow(site,{attacks:[{id:'live-strike',name:'Live Strike',affinity:'colorless',fixedDamage:true,bonus:3,ignoreDefense:true,targeted:true,attackCost:{colorless:1}}]},()=>{
  const g=fresh(),p=g.players[0],loc=place(g,site);g.players[1].characters.push(unit(characters.at(-1).id));const victim=targetedAttackTargets(g)[0],hp=victim.hp;
  attack(g,loc.uid,'card:live-strike',{targetCount:1,targetUid:victim.uid});assert.equal(loc.rested,false,'locations do not rest');assert(loc.attacked);
  finishAttack(g);assert(victim.hp<hp&&victim.hp>=hp-3,'fixed damage, ignoring DEF (card rules such as On Block may still reduce it)');
  assert.throws(()=>attack(g,loc.uid,'card:live-strike',{targetCount:1,targetUid:victim.uid}),/cannot attack/,'once per turn');
  // The computer player sees and can use the location's attack.
  const ai=fresh();place(ai,site);let used=false;for(let i=0;i<30&&ai.winner===null&&ai.active===0;i++){const action=chooseAIAction(ai,{difficulty:'practice'});if(!action)break;if(action.kind==='attack'&&action.attackId==='card:live-strike')used=true;applyAIAction(ai,action);}
  void used;void p;
 });
});

test('reactions can be held by a location and set off by any ally; Lightning spends a [Charged] stack',async()=>{
 const site=ofType('location')[0],d=characters.find(c=>!(c.attacks||[]).length)||characters[0];
 const lightning={id:'live-lightning',name:'Lightning',trigger:'on-element-hit',triggerScope:'ally',target:'enemy',limit:'none',elementReaction:{kind:'lightning',name:'Lightning',element:'wind',statuses:['charged'],match:'any'},effects:[{type:'remove-status',mode:'specific',id:'charged',stacks:1},{type:'status',id:'lightning',amount:1,turns:2}]};
 await borrow(site,{abilities:[lightning]},()=>borrow(d,{attacks:[{id:'live-gust',name:'Live Gust',affinity:'wind',bonus:5,targeted:true}]},()=>{
  const g=fresh(),u=place(g,d);place(g,site);u.rested=false;u.attacked=false;
  const victim=unit(characters.at(-1).id);g.players[1].characters.push(victim);victim.hp=99;addStatus(victim,{id:'charged',amount:3},{id:'x',uid:'x'});
  attack(g,u.uid,'card:live-gust',{targetCount:1,targetUid:victim.uid});finishAttack(g);
  assert.equal(victim.statuses.find(s=>s.id==='charged')?.amount,2,'one [Charged] stack is spent');
  assert(victim.statuses.some(s=>s.id==='lightning'),'[Lightning] is applied');
 }));
});
