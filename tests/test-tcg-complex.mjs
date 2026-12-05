import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog,defaultDeck} from '../webpages/apps/tcg/shared/cards.js';
import {createGame,play,pay,equip,attack,defend,endTurn,stats,rest,summonBlessing,activateAbility,abilityState,abilityTargets,abilityChoices,summonCandidates,damagePreview,legalTargets} from '../webpages/apps/tcg/game/engine.js';
import {addStatus,shieldValue} from '../webpages/apps/tcg/shared/modifiers.js';

const mana=()=>Object.fromEntries(['colorless','light','shadow','fire','water','wind','earth'].map(k=>[k,100]));
function duel(leader='avery',other='kaden'){
 const config=[leader,other].map((id,i)=>{const deck=defaultDeck();if(!deck.includes(id))deck[0]=id;return {name:'Player '+(i+1),leader:id,district:i?'agency':'regnum',deck};});
 const g=createGame(config,()=>.4);g.players[0].mana=mana();return g;
}
function cast(g,id,options={}){
 const p=g.players[g.active];p.mana=mana();p.hand.push(id);play(g,p.hand.length-1,options.targetUid,options);
 return [...p.characters,...p.locations,...p.armory,...p.characters.flatMap(c=>c.skills)].findLast(c=>c.id===id);
}
function gear(g,id,host){const item=cast(g,id);equip(g,item.uid,host.uid);return item;}
// Combat-only fixtures seed attachments; attachment legality has its own matrix tests.
function strike(g,host,id='skill-gale',options){const p=g.players[g.active];p.mana=mana();assert(pay(p.mana,catalog[id].cost));const skill={id,uid:'combat-fixture-'+host.uid+'-'+host.skills.length,abilityUses:{},summonWindow:true};host.skills.push(skill);attack(g,host.uid,skill.uid,options);return skill;}

test('mana survives the opposing turn for Avery’s reaction and resets before its owner draws',()=>{
 const g=duel(),p=g.players[0],avery=p.characters[0],ally=cast(g,'ted');rest(g,avery.uid);const retained={...p.mana};endTurn(g);
 assert.deepEqual(p.mana,retained);const hand=p.hand.length;strike(g,g.players[1].characters[0]);defend(g,ally.uid,{drawOnBlock:true});assert.equal(p.hand.length,hand+1);assert.equal(p.mana.light,retained.light-1);
 p.mana.shadow=99;endTurn(g);assert.equal(p.mana.shadow||0,0);assert.equal(p.mana.colorless,3);assert.equal(p.mana.light||0,0);
});
test('Avery’s HP and ATK blessing persists across the opposing turn and expires on his next turn',()=>{
 const g=duel(),p=g.players[0],a=p.characters[0],ally=cast(g,'ted');summonBlessing(g,a.uid,ally.uid);
 assert.equal(stats(p,a).atk,8);assert.equal(a.hp,16);assert.equal(ally.hp,catalog.ted.hp+4);
 endTurn(g);assert.equal(a.hp,16);assert.equal(stats(p,ally).atk,catalog.ted.atk+3);endTurn(g);
 assert.equal(a.hp,12);assert.equal(ally.hp,catalog.ted.hp);assert.equal(stats(p,a).atk,5);assert.equal(stats(p,a).int,catalog.avery.int+1);
});
test('Kiara’s summon uses current ATK, rejects invalid sacrifices atomically and returns equipment',()=>{
 const g=duel(),p=g.players[0],a=p.characters[0];p.hand=['kiara'];const snapshot=JSON.stringify(p);assert.throws(()=>play(g,0,undefined,{sacrificeUid:a.uid}),/summon requirement/);assert.equal(JSON.stringify(p),snapshot);
 const ally=cast(g,'ted');summonBlessing(g,a.uid,ally.uid);const weapon=gear(g,'weapon-sword',ally);assert.equal(stats(p,ally).atk,8);assert(summonCandidates(g,'kiara').includes(ally));
 cast(g,'kiara',{sacrificeUid:ally.uid});assert(!p.characters.includes(ally));assert.equal(p.discard.at(-1),'ted');assert(p.armory.includes(weapon));assert.equal(g.winner,null);
});
test('sacrificing the leader to Kiara is allowed and ends the match immediately',()=>{
 const g=duel('pyrus'),p=g.players[0];cast(g,'kiara',{sacrificeUid:p.characters[0].uid});assert.equal(g.winner,1);assert.match(g.log.at(-1).message,/opposing leader/);assert.throws(()=>endTurn(g),/ended/);
});
test('Kiara restores only herself and boosts only the chosen ally’s Light attack for this turn',()=>{
 for(const skillId of ['skill-radiance','skill-inferno']){
  const g=duel('kiara'),p=g.players[0],kiara=p.characters[0],ally=cast(g,'ted');kiara.hp=3;ally.hp=3;
  activateAbility(g,kiara.uid,'summon-blessing',{targetUid:ally.uid});assert.equal(kiara.hp,5);assert.equal(ally.hp,3);
  strike(g,ally,skillId);assert.equal(g.pending.power,stats(p,ally).atk+(catalog[skillId].bonus||0)+(skillId==='skill-radiance'?3:0));defend(g,g.players[1].district.uid);endTurn(g);assert(!ally.modifiers.some(m=>m.kind==='element'));
 }
});
test('Kiara protects allied Avery only at 10 current ATK, for both attacks and Burn',()=>{
 for(const armed of [false,true]){
  const g=duel('kiara'),p=g.players[0],a=cast(g,'avery');summonBlessing(g,a.uid);if(armed)gear(g,'weapon-sword',a);assert.equal(stats(p,a).atk,armed?10:8);
  endTurn(g);strike(g,g.players[1].characters[0]);const expected=damagePreview(g,a),before=a.hp;defend(g,a.uid);assert.equal(before-a.hp,expected);assert.equal(expected,armed?5:6);
  addStatus(a,{id:'burn',amount:3,turns:1},g.players[1].characters[0]);endTurn(g); // Avery's blessing expires, dropping below the protection threshold.
  assert.equal(a.hp,Math.max(0,before-expected-4-3));
 }
 const g=duel('kiara'),p=g.players[0],a=cast(g,'avery');gear(g,'weapon-axe',a);gear(g,'artifact-mind',a);a.tempAtk=2;endTurn(g);addStatus(a,{id:'burn',amount:3,turns:1},g.players[1].characters[0]);a.tempAtk=2;const hp=a.hp;endTurn(g);assert.equal(a.hp,hp-2);
});
test('Pyrus recruits an eligible District 3 ally and cannot consume the summon effect on an invalid choice',()=>{
 const g=duel('pyrus'),p=g.players[0],py=p.characters[0];p.deck=['ellie','ted'];const ability=catalog.pyrus.abilities[0];assert.deepEqual(abilityChoices(g,py.uid,ability)[0].options.map(([id])=>id),['ellie']);
 const before=JSON.stringify(p);assert.throws(()=>activateAbility(g,py.uid,ability.id,{choices:{0:'ted'}}),/eligible/);assert.equal(JSON.stringify(p),before);
 activateAbility(g,py.uid,ability.id,{choices:{0:'ellie'}});assert(p.characters.some(c=>c.id==='ellie'&&c.summonWindow));assert.deepEqual(p.deck,['ted']);assert.throws(()=>activateAbility(g,py.uid,ability.id,{choices:{0:'ellie'}}),/already/);
});
test('Inferno Raine resolves two distinct recipients, then Burn ticks exactly twice and retains destroyed location mana',()=>{
 const g=duel('kaden','pyrus');cast(g,'site-light');endTurn(g);const p=g.players[1],enemy=g.players[0],py=p.characters[0],site=enemy.locations[0];
 attack(g,py.uid,'card:inferno-raine',{targetCount:2});assert.equal(g.pending.power,6);defend(g,site.uid);assert.equal(site.hp,2);assert.equal(g.pending.remaining,1);assert(!legalTargets(g).includes(site));assert.throws(()=>defend(g,site.uid),/legal/);defend(g,enemy.district.uid);assert.equal(enemy.district.hp,20);assert.equal(g.pending,null);assert(py.rested);
 endTurn(g);assert(!enemy.locations.includes(site));assert.equal(enemy.discard.at(-1),'site-light');assert.equal(enemy.mana.light,2);assert.equal(enemy.district.hp,17);assert.equal(enemy.district.statuses[0].turns,1);
 endTurn(g);endTurn(g);assert.equal(enemy.district.hp,14);assert.equal(enemy.district.statuses.length,0);endTurn(g);endTurn(g);assert.equal(enemy.district.hp,14);
});
test('lethal Burn ends the game before mana production or drawing and stops a multi-target attack on victory',()=>{
 const g=duel(),enemy=g.players[1],before=enemy.deck.length;enemy.characters[0].hp=2;addStatus(enemy.characters[0],{id:'burn',amount:3,turns:2},g.players[0].characters[0]);enemy.mana={water:90};endTurn(g);assert.equal(g.winner,0);assert.equal(enemy.deck.length,before);assert.deepEqual(enemy.mana,{});assert.match(g.log.at(-1).message,/wins/);
 const h=duel('pyrus');h.players[1].district.hp=1;attack(h,h.players[0].characters[0].uid,'card:inferno-raine');defend(h,h.players[1].district.uid);assert.equal(h.winner,0);assert.equal(h.pending,null);
});
test('shields match the damage preview, consume only absorbed damage and expire at their creator’s next turn',()=>{
 const g=duel('atlas'),p=g.players[0],host=p.characters[0];activateAbility(g,host.uid,'aquia-barrier',{targetUid:host.uid});assert.equal(shieldValue(host),4);endTurn(g);strike(g,g.players[1].characters[0]);const before=host.hp,preview=damagePreview(g,host);defend(g,host.uid);assert.equal(before-host.hp,preview);assert.equal(shieldValue(host),1);endTurn(g);
 p.mana=mana();activateAbility(g,host.uid,'aquia-barrier',{targetUid:host.uid});endTurn(g);assert.equal(shieldValue(host),4);endTurn(g);assert.equal(shieldValue(host),0);
});
test('Frozen prevents attacks and abilities for the next owned turn; River cleanses and heals',()=>{
 const g=duel('kaden'),host=g.players[0].characters[0],victim=g.players[1].characters[0];activateAbility(g,host.uid,'ice-lock',{targetUid:victim.uid});endTurn(g);assert(victim.statuses.some(s=>s.id==='frozen'));assert.throws(()=>rest(g,victim.uid),/Frozen/);assert.throws(()=>attack(g,victim.uid),/cannot attack/);
 const river=cast(g,'river');victim.hp=3;addStatus(victim,{id:'burn',amount:3,turns:2},host);activateAbility(g,river.uid,'purifying-flow',{targetUid:victim.uid});assert.deepEqual(victim.statuses,[]);assert.equal(victim.hp,5);assert(!victim.attacked);endTurn(g);endTurn(g);assert(!victim.attacked);assert.equal(victim.statuses.length,0);
});
test('discard, redraw and recovery move the selected cards and maintain draw cue indexes',()=>{
 const g=duel('lucy'),p=g.players[0],lucy=p.characters[0];p.hand=['skill-frost','weapon-sword'];p.deck=['ted','river','site-light'];
 activateAbility(g,lucy.uid,'covert-exchange',{choices:{0:'0'}});assert.deepEqual(p.hand,['weapon-sword','ted','river']);assert.equal(p.discard.at(-1),'skill-frost');assert.deepEqual(p.drawEvents.map(e=>e.index),[1,2]);assert(lucy.rested);
 const archive=cast(g,'site-shadow');activateAbility(g,archive.uid,'archive-echo',{choices:{0:'skill-frost'}});assert(!p.discard.includes('skill-frost'));assert.equal(p.hand.at(-1),'skill-frost');
 const charlotte=cast(g,'charlotte'),other=g.players[1];other.hand=['skill-gale','skill-stone'];activateAbility(g,charlotte.uid,'forbidden-memory');assert.equal(other.hand.length,1);assert.equal(other.discard.at(-1),'skill-gale');assert(!g.log.at(-1).message.includes(catalog['skill-stone'].name));
});
test('invalid repeated searches and multi-card chosen discards reject the entire activation',()=>{
 const d=catalog.ted,old=d.abilities;try{
  d.abilities=[{id:'double',trigger:'activated',cost:{earth:2},effects:[{type:'draw',amount:1},{type:'search',filter:{type:'equipment'}},{type:'search',filter:{type:'equipment'}}]}];
  const g=duel('ted'),p=g.players[0],host=p.characters[0];p.deck=['weapon-sword'];const before=JSON.stringify(p);assert.throws(()=>activateAbility(g,host.uid,'double',{choices:{1:'weapon-sword',2:'weapon-sword'}}),/available/);assert.equal(JSON.stringify(p),before);
  d.abilities=[{id:'bad-discard',trigger:'activated',cost:{earth:2},effects:[{type:'draw',amount:1},{type:'discard',amount:2}]}];assert.throws(()=>activateAbility(g,host.uid,'bad-discard',{choices:{1:'0'}}),/one card/);assert.equal(JSON.stringify(p),before);
 }finally{d.abilities=old;}
});
test('equipment and skill attack triggers combine, and passive Burn retains its actual source cue',()=>{
 const g=duel('ellie'),p=g.players[0],host=p.characters[0],enemy=g.players[1].district;gear(g,'weapon-axe',host);const skill=strike(g,host,'skill-inferno');const fire=p.mana.fire;
 assert.equal(fire,100); // Cast pays one Fire, then Ellie's attack restores one.
 defend(g,enemy.uid);assert.equal(enemy.statuses.length,1);assert.equal(enemy.statuses[0].amount,2);assert.equal(enemy.statuses[0].turns,1);assert.equal(enemy.statuses[0].sourceUid,skill.uid);
 const serial=g.triggerSerial,before=enemy.hp;endTurn(g);assert.equal(enemy.hp,before-2);assert(g.triggerEvents.some(e=>e.sequence>serial&&e.sourceUid===skill.uid&&e.visualUid===host.uid));
});
test('Radiant healing, INT freeze, Marked damage and partial DEF piercing use the shared attack path',()=>{
 const g=duel(),p=g.players[0],host=p.characters[0],target=g.players[1].district;host.hp=4;strike(g,host,'skill-radiance');defend(g,target.uid);assert.equal(host.hp,6);
 const h=duel(),a=h.players[0].characters[0],victim=h.players[1].characters[0];a.tempStats={int:3};strike(h,a,'skill-frost');defend(h,victim.uid);assert(victim.statuses.some(s=>s.id==='frozen'));
 const m=duel(),ma=m.players[0].characters[0],marked=m.players[1].district;strike(m,ma,'skill-shadow');defend(m,marked.uid);const ally=cast(m,'ted');strike(m,ally,'skill-stone');assert.equal(m.pending.pierceDefense,2);assert.equal(damagePreview(m,marked),stats(m.players[0],ally).atk+catalog['skill-stone'].bonus+1);const hp=marked.hp;defend(m,marked.uid);assert.equal(hp-marked.hp,stats(m.players[0],ally).atk+catalog['skill-stone'].bonus+1);
});
test('Aegis shields immediately, Ward reduces all low-HP damage, and conditional equipment checks current INT',()=>{
 const g=duel(),p=g.players[0],host=p.characters[0];gear(g,'artifact-aegis',host);assert.equal(shieldValue(host),2);
 const h=duel(),q=h.players[0],a=q.characters[0];gear(h,'artifact-ward',a);a.hp=5;addStatus(a,{id:'burn',amount:3,turns:1},h.players[1].characters[0]);endTurn(h);endTurn(h);assert.equal(a.hp,3);
 const m=duel(),r=m.players[0],ma=r.characters[0];r.district.id='agency';const mind=gear(m,'artifact-mind',ma),ability=catalog['artifact-mind'].abilities[0];assert(!abilityState(m,mind,ability).enabled);ma.tempStats={int:2};assert(abilityState(m,mind,ability).enabled);const hand=r.hand.length;activateAbility(m,mind.uid,ability.id);assert.equal(r.hand.length,hand+1);
});
test('every catalog ability has a working shared engine path, legal choices and independent use tracking',()=>{
 for(const d of Object.values(catalog))for(const ability of d.abilities){
  const g=duel(),p=g.players[0];let source,host=p.characters[0];
  if(d.type==='district'){p.district.id=d.id;p.district.hp=d.hp;source=p.district;}
  else if(d.type==='equipment'){source=gear(g,d.id,host);}
  else if(d.id==='avery')source=host;
  else if(d.id==='kiara'){const sacrifice=cast(g,'pyrus');source=cast(g,d.id,{sacrificeUid:sacrifice.uid});}
  else source=cast(g,d.id);
  cast(g,'ted');cast(g,'river');p.mana=mana();host.tempStats={int:20};source.tempStats={int:20};p.hand=['skill-gale','weapon-sword'];p.deck=['ellie','weapon-axe','site-water','ted','river'];p.discard=['skill-frost'];
  const state=abilityState(g,source,ability);assert(state.enabled,d.id+'/'+ability.id+': '+state.reason);
  const choices=Object.fromEntries(abilityChoices(g,source.uid,ability).map(c=>[c.key,c.options[0][0]]));const target=abilityTargets(g,source.uid,ability)[0];
  assert.doesNotThrow(()=>activateAbility(g,source.uid,ability.id,{targetUid:target?.uid||'',handIndex:0,choices}),d.id+'/'+ability.id);assert.notEqual(source.abilityUses[ability.id],undefined);
 }
});
