import test from 'node:test';import assert from 'node:assert/strict';
import {defaultDeck,catalog} from './cards.js';
import {createGame,validateDeck,pay,play,equip,attack,defend,legalTargets,endTurn,dp,stats,rest,summonBlessing,attachSummonGift,activateAbility,abilityState,attachmentChoices} from './engine.js';
const duel=()=>createGame([{name:'One',leader:'avery',district:'regnum'},{name:'Two',leader:'kaden',district:'agency'}],()=>.4);
const effectState=(g,c,id)=>abilityState(g,c,catalog[c.id].abilities.find(a=>a.id===id));
const strike=(g,uid)=>{const c=g.players[g.active].characters.find(c=>c.uid===uid);if(!c.skills.length)c.skills.push({uid:'test-gale-'+uid,id:'skill-gale'});attack(g,uid,c.skills[0].uid);};
test('40-card total includes the leader and district; 38 cards remain before drawing seven',()=>{const g=duel();for(const p of g.players){assert.equal(p.deck.length+p.hand.length+2,40);assert.equal(p.hand.length,7);assert.equal(p.deck.length,31);assert.equal(p.characters.length,1);}assert.equal(g.players[0].mana.colorless,3);assert.match(validateDeck([...defaultDeck(),'avery'],'avery'),/40/);const invalid=defaultDeck();invalid[2]='avery';assert.match(validateDeck(invalid,'avery'),/two/);});
test('mana costs require colored mana and failed payments are atomic',()=>{const p={colorless:3,water:2};assert.equal(pay(p,{fire:1}),false);assert.deepEqual(p,{colorless:3,water:2});assert.equal(pay(p,{water:1,colorless:4}),true);assert.equal(Object.values(p).reduce((a,b)=>a+b),0);});
test('new locations do not produce immediately; ruins preserve mana but lose DP',()=>{const g=duel(),p=g.players[0];p.hand=['site-light'];play(g,0);assert.equal(dp(p),2);assert.equal(p.mana.light||0,0);const location=p.locations.pop();location.hp=0;p.ruins.push(location);assert.equal(dp(p),0);endTurn(g);endTurn(g);assert.equal(p.mana.light,2);assert.equal(p.mana.colorless,3);});
test('defender chooses characters or a district substitution, and attacks exhaust once',()=>{const g=duel(),p=g.players[0],enemy=g.players[1];strike(g,p.characters[0].uid);assert.equal(legalTargets(g).length,2);const before=enemy.district.hp;defend(g,enemy.district.uid);assert.equal(enemy.district.hp,before-6);assert.throws(()=>attack(g,p.characters[0].uid),/again/);endTurn(g);endTurn(g);assert.equal(p.characters[0].attacked,false);});
test('equipment is free to place, paid to equip, enforces slots, returns on defeat',()=>{const g=duel(),p=g.players[0];p.hand=['weapon-sword','weapon-staff'];play(g,0);assert.equal(p.mana.colorless,3);equip(g,p.armory[0].uid,p.characters[0].uid);assert.equal(stats(p,p.characters[0]).atk,7);play(g,0);assert.throws(()=>equip(g,p.armory[0].uid,p.characters[0].uid),/one weapon/);endTurn(g);g.players[0].characters[0].hp=1;strike(g,g.players[1].characters[0].uid);defend(g,p.characters[0].uid);assert.equal(p.armory.length,2);assert.equal(p.characters.length,0);assert.equal(g.winner,null);});
test('leader and district must both fall; locations shield the district after leader falls',()=>{const g=duel(),p=g.players[0],enemy=g.players[1];enemy.characters[0].hp=1;strike(g,p.characters[0].uid);defend(g,enemy.characters[0].uid);assert.equal(g.winner,null);endTurn(g);enemy.hand=['site-water'];play(g,0);endTurn(g);strike(g,p.characters[0].uid);assert.equal(legalTargets(g).length,1);assert.equal(legalTargets(g)[0].id,'site-water');assert.throws(()=>defend(g,enemy.district.uid),/legal/);defend(g,enemy.locations[0].uid);});
test('12 active DP wins immediately',()=>{const g=duel(),p=g.players[0];p.mana.colorless=20;p.hand=Array(6).fill('site-earth');for(let i=0;i<6;i++)play(g,0);assert.equal(g.winner,0);assert.equal(dp(p),12);});
test('INT threshold enables skill pierce, and attachment cannot bypass cost',()=>{const g=duel(),p=g.players[0];p.hand=['skill-frost'];assert.throws(()=>play(g,0,p.characters[0].uid),/mana/);assert.equal(p.hand.length,1);p.mana.water=1;play(g,0,p.characters[0].uid);attack(g,p.characters[0].uid,p.characters[0].skills[0].uid);assert.equal(g.pending.pierce,true);assert.equal(g.pending.power,7);});
test('Avery uses archive stats, summon blessing, free attachment, and resting DP',()=>{const g=duel(),p=g.players[0],c=p.characters[0];assert.equal(c.hp,12);p.hand=['artifact-aegis'];summonBlessing(g,c.uid);attachSummonGift(g,c.uid,0);assert.equal(stats(p,c).atk,8);assert.equal(c.hp,16);assert.equal(c.equipment.length,1);assert.equal(p.mana.colorless,3);assert.throws(()=>summonBlessing(g,c.uid),/used/);rest(g,c.uid);assert.equal(p.mana.light,2);assert.equal(dp(p),1);assert.throws(()=>attack(g,c.uid),/again/);endTurn(g);assert.equal(c.tempAtk,0);assert.equal(c.hp,12);assert.equal(dp(p),1);});
test('rested Avery blocks only once, with reduction; refresh allows another block',()=>{const g=duel(),p=g.players[0],c=p.characters[0];rest(g,c.uid);endTurn(g);strike(g,g.players[1].characters[0].uid);defend(g,c.uid);assert.equal(c.hp,8);assert(!legalTargets({...g,pending:{}}).some(t=>t===c));});
test('locations grant only active auras and apply on-play draw',()=>{const g=duel(),p=g.players[0],c=p.characters[0];p.mana.colorless=20;p.hand=['site-shadow','site-earth','site-wind'];play(g,0);assert.equal(stats(p,c).int,10);play(g,0);assert.equal(stats(p,c).def,2);const deck=p.deck.length;play(g,0);assert.equal(p.deck.length,deck-1);p.ruins.push(p.locations.shift());assert.equal(stats(p,c).int,9);});
test('all prototype cards have detailed structured rules with a matching summary',()=>{for(const d of Object.values(catalog)){assert(d.rules?.length>=2,d.id);assert.equal(d.text,d.rules.map(r=>r.tag+': '+r.text).join('\n'));}});

test('characters and leaders cannot attack without an attack source',()=>{const g=duel(),c=g.players[0].characters[0];assert.throws(()=>attack(g,c.uid),/required/);assert.equal(c.attacked,false);assert.equal(g.pending,null);assert.throws(()=>attack(g,c.uid,'unknown'),/required/);});
test('an explicit printed attack is usable by its owner only',()=>{const g=duel(),c=g.players[0].characters[0],d=catalog[c.id],old=d.attacks;try{d.attacks=[{id:'test',name:'Printed Strike',bonus:1}];attack(g,c.uid,'card:test');assert.equal(g.pending.skill,'Printed Strike');assert.equal(g.pending.power,6);}finally{if(old===undefined)delete d.attacks;else d.attacks=old;}});
test('free attachment can precede blessing, only accepts skills and artifacts, and is usable once',()=>{
 const g=duel(),p=g.players[0],c=p.characters[0];p.hand=['weapon-sword','skill-frost','artifact-aegis'];
 assert.throws(()=>attachSummonGift(g,c.uid,0),/skill or artifact/);assert.equal(p.hand.length,3);assert.equal(effectState(g,c,'summon-attachment').enabled,true);
 const mana={...p.mana};attachSummonGift(g,c.uid,1);assert.equal(c.skills[0].id,'skill-frost');assert.deepEqual(p.mana,mana);assert.equal(effectState(g,c,'summon-effect').enabled,true);
 assert.throws(()=>attachSummonGift(g,c.uid,1),/used/);assert.equal(p.hand.length,2);summonBlessing(g,c.uid);assert.equal(c.hp,16);
});
test('free summon attachment expires on turn end and cannot replace an equipped artifact',()=>{
 const g=duel(),p=g.players[0],c=p.characters[0];p.hand=['artifact-aegis','artifact-mind'];play(g,0);equip(g,p.armory[0].uid,c.uid);
 assert.throws(()=>attachSummonGift(g,c.uid,0),/already equipped/);assert.equal(p.hand.length,1);assert.equal(effectState(g,c,'summon-attachment').enabled,true);
 endTurn(g);endTurn(g);assert.equal(effectState(g,c,'summon-attachment').enabled,false);assert.throws(()=>attachSummonGift(g,c.uid,0),/available/);
});

test('new card data creates independent summon and activated effects without a card-specific handler',()=>{
 const id='generic-example';catalog[id]={id,name:'Example Character',type:'character',affinity:'wind',cost:{},hp:9,atk:2,def:0,int:3,abilities:[
  {id:'gift',trigger:'on-summon',target:'ally',effects:[{type:'buff',stats:{def:4,int:2,hp:3}}]},
  {id:'resource',trigger:'activated',exhaust:true,effects:[{type:'mana',amounts:{earth:3}}]},
  {id:'recovery',trigger:'activated',cost:{colorless:1},effects:[{type:'draw',amount:2},{type:'heal',amount:3}]}
 ]};
 try{
  const g=duel(),p=g.players[0],ally=p.characters[0];p.hand=[id];play(g,0);const c=p.characters.at(-1);
  assert.throws(()=>activateAbility(g,c.uid,'gift'),/allied/);activateAbility(g,c.uid,'gift',{targetUid:ally.uid});
  assert.equal(ally.hp,15);assert.equal(stats(p,ally).def,5);assert.equal(stats(p,ally).int,11);assert.throws(()=>activateAbility(g,c.uid,'gift',{targetUid:ally.uid}),/used/);
  c.hp=4;const hand=p.hand.length;activateAbility(g,c.uid,'recovery');assert.equal(c.hp,7);assert.equal(p.hand.length,hand+2);assert.equal(p.mana.colorless,2);assert.throws(()=>activateAbility(g,c.uid,'recovery'),/used/);
  activateAbility(g,c.uid,'resource');assert.equal(p.mana.earth,3);assert.equal(c.rested,true);assert.throws(()=>activateAbility(g,c.uid,'resource'),/again/);
  endTurn(g);assert.equal(ally.hp,12);assert.equal(stats(p,ally).def,1);assert.equal(stats(p,ally).int,9);endTurn(g);activateAbility(g,c.uid,'recovery');assert.equal(c.hp,9);
 }finally{delete catalog[id];}
});

test('invalid combined effects do not spend mana, draw cards, or consume activation',()=>{
 const g=duel(),p=g.players[0],c=p.characters[0],d=catalog[c.id],old=d.abilities;
 try{
  d.abilities=[{id:'invalid',trigger:'activated',cost:{colorless:1},effects:[{type:'draw',amount:2},{type:'unsupported'}]}];const before=JSON.stringify(g);
  assert.throws(()=>activateAbility(g,c.uid,'invalid'),/Unsupported/);assert.equal(JSON.stringify(g),before);
 }finally{d.abilities=old;}
});

test('equipped-item effects target their owner and keep their own activation limits',()=>{
 const id='generic-artifact';catalog[id]={id,name:'Example Artifact',type:'equipment',subtype:'artifact',cost:{},abilities:[{id:'recover',trigger:'activated',effects:[{type:'heal',amount:2}]}]};
 try{const g=duel(),p=g.players[0],c=p.characters[0];p.hand=[id];play(g,0);equip(g,p.armory[0].uid,c.uid);c.hp=5;const item=c.equipment[0];activateAbility(g,item.uid,'recover');assert.equal(c.hp,7);assert.throws(()=>activateAbility(g,item.uid,'recover'),/used/);assert.equal(c.abilityUses.recover,undefined);}finally{delete catalog[id];}
});

test('ability descriptions and trigger labels use values from data',async()=>{
 const {abilityText,triggerLabel}=await import('./abilities.js');assert.equal(triggerLabel('on_summon'),'On Summon');assert.equal(triggerLabel('on damage'),'On Damage');assert.equal(triggerLabel('guard'),'Passive Effect');
 assert.match(abilityText({target:'ally',effects:[{type:'buff',stats:{atk:7,def:2}}]}),/chosen ally \+7 ATK and \+2 DEF/);
 assert.match(abilityText({exhaust:true,effects:[{type:'mana',amounts:{water:4}}]}),/Rest self.*4 \[Water\]/);
});
