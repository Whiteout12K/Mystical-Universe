import test from 'node:test';import assert from 'node:assert/strict';
import {defaultDeck,catalog,cards,deckPresets,cardDatabase,normalizeCard} from '../shared/cards.js';
import {readDecks,saveDeck,deleteDeck,deckAnalysis,matchingCards} from './deck-tools.js';
import {logTurns} from './battle-log.js';
import {createGame,validateDeck,pay,play,equip,attack,defend,legalTargets,endTurn,dp,stats,rest,summonBlessing,attachSummonGift,activateAbility,abilityState,attachmentChoices,resolveOpening} from './engine.js';
const duel=()=>createGame([{name:'One',leader:'avery',district:'regnum'},{name:'Two',leader:'kaden',district:'agency'}],()=>.4);
const effectState=(g,c,id)=>abilityState(g,c,catalog[c.id].abilities.find(a=>a.id===id));
const strike=(g,uid)=>{const c=g.players[g.active].characters.find(c=>c.uid===uid);if(!c.skills.length)c.skills.push({uid:'test-gale-'+uid,id:'skill-gale'});attack(g,uid,c.skills[0].uid);};
test('shared JSON changes drive printed stats, authored bindings and generated gameplay descriptions',()=>{
 const entry=structuredClone(cardDatabase.cards['001']);entry.stats.attack=9;entry.game.abilities.find(a=>a.id==='summon-effect').effects[0].stats.atk=6;const c=normalizeCard(entry);
 assert.equal(c.atk,9);assert.equal(c.print.stats.attack,9);assert.match(c.rules.find(r=>r.abilityId==='summon-effect').text,/\+6 ATK/);assert.match(c.print.additional[0].text,/\+6 ATK/);assert(!c.print.additional[0].text.includes('{{'));assert.equal(c.abilities[0].effects[0].stats.atk,6);
 for(const d of Object.values(catalog)){assert.equal(d.name,d.print.name);assert.equal(d.rarity,d.print.rarity);assert(d.print.game);}
});
test('all deck presets are legal, include their leader and have exactly forty total cards',()=>{for(const d of deckPresets){assert.equal(validateDeck(d.deck,d.leader),'',d.name);assert.equal(d.deck.length,39);assert.equal(catalog[d.district].type,'district');}});
test('new district definitions drive their own mana and governing stats without card-specific engine code',()=>{
 const entry=structuredClone(cardDatabase.cards.agency);entry.game.id='new-district';entry.name='New District';entry.game.production={colorless:4};entry.game.governingStats={atk:2,def:3};const d=normalizeCard(entry);catalog[d.id]=d;
 try{const g=createGame([{leader:'avery',district:d.id},{leader:'kaden',district:'agency'}]),p=g.players[0];assert.equal(p.mana.colorless,4);assert.equal(stats(p,p.characters[0]).atk,7);assert.equal(stats(p,p.characters[0]).def,4);assert.match(d.text,/\+2 ATK, \+3 DEF/);}finally{delete catalog[d.id];}
});
test('saved decks overwrite without history, duplicate independently and recover from invalid storage',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)},base=deckPresets[0];
 const saved=saveDeck(storage,base,{name:'Covenant'});saveDeck(storage,{...base,district:'agency'},{id:saved.id,name:'Revised'});assert.equal(readDecks(storage).length,1);assert.equal(readDecks(storage)[0].district,'agency');
 const copy=saveDeck(storage,base,{name:'Copy'});assert.notEqual(saved.id,copy.id);assert.equal(readDecks(storage).length,2);deleteDeck(storage,saved.id);assert.equal(readDecks(storage)[0].id,copy.id);
 const before=[...values.values()][0];assert.throws(()=>saveDeck(storage,{...base,deck:[]}),/40/);assert.equal([...values.values()][0],before);
 const key=[...values.keys()][0];values.set(key,'bad json');assert.deepEqual(readDecks(storage),[]);values.set(key,JSON.stringify([{id:'bad',name:'Bad',leader:'avery',district:'regnum',deck:['__proto__']}]));assert.deepEqual(readDecks(storage),[]);
 assert.deepEqual(readDecks({getItem:()=>{throw Error('disabled');}}),[]);
});
test('deck analysis counts the full deck but mana curve only counts the thirty-eight card draw pile',()=>{
 const d=deckPresets[0],a=deckAnalysis(d.deck,d.leader,d.district);assert.equal(a.total,40);assert.equal(Object.values(a.types).reduce((a,b)=>a+b),40);assert.equal(a.curve.reduce((a,b)=>a+b),38);assert.equal(a.error,'');assert(a.sources.water>0);assert(a.affinities.light>0);
 assert.deepEqual(matchingCards(cards,{query:'restore hp',type:'skill',affinity:'light'}).map(c=>c.id),['skill-radiance']);assert(matchingCards(cards,{cost:'2'}).every(c=>Object.values(c.cost).reduce((a,b)=>a+b)===2));assert.deepEqual(matchingCards(cards,{query:'no such card'}),[]);
});
test('optional opening redraw preserves every card, replaces before shuffling and never reveals choices',()=>{
 const config=[{name:'One',leader:'avery',district:'regnum'},{name:'Two',leader:'kaden',district:'agency'}],g=createGame(config,()=>.4,{mulligan:true}),p=g.players[0],before=[...p.hand,...p.deck].sort(),replacements=p.deck.slice(0,2);
 assert.equal(g.turn,0);assert.equal(g.phase,'opening');assert.throws(()=>endTurn(g),/opening/);assert.throws(()=>play(g,0),/opening/);assert.throws(()=>resolveOpening(g,[1,1]),/valid/);
 resolveOpening(g,[1,3]);assert.deepEqual([p.hand[1],p.hand[3]],replacements);assert.equal(p.hand.length,7);assert.equal(p.deck.length,31);assert.deepEqual([...p.hand,...p.deck].sort(),before);assert.equal(g.openingPlayer,1);assert.equal(g.turn,0);assert.equal(g.log[0].message,'One replaces 2 opening cards.');assert(!Object.hasOwn(g.log[0],'cardId'));
 resolveOpening(g);assert.equal(g.phase,'play');assert.equal(g.turn,1);assert.equal(g.active,0);assert.equal(p.hand.length,7);assert.equal(p.drawSerial,0);assert.throws(()=>resolveOpening(g),/settled/);endTurn(g);assert.equal(g.players[1].hand.length,8);
});
test('an alternate starting player keeps the first-turn draw exception and private redraw order',()=>{
 const config=[{leader:'avery',district:'regnum'},{leader:'kaden',district:'agency'}],g=createGame(config,()=>.4,{startingPlayer:1,mulligan:true});assert.equal(g.openingPlayer,1);resolveOpening(g);assert.equal(g.openingPlayer,0);resolveOpening(g);assert.equal(g.active,1);assert.equal(g.players[1].hand.length,7);endTurn(g);assert.equal(g.active,0);assert.equal(g.players[0].hand.length,8);
 const direct=createGame(config,()=>.4,{startingPlayer:1});assert.equal(direct.active,1);assert.equal(direct.players[1].hand.length,7);assert.throws(()=>createGame(config,Math.random,{startingPlayer:2}),/starting/);
});
test('40-card total includes the leader and district; 38 cards remain before drawing seven',()=>{const g=duel();for(const p of g.players){assert.equal(p.deck.length+p.hand.length+2,40);assert.equal(p.hand.length,7);assert.equal(p.deck.length,31);assert.equal(p.characters.length,1);}assert.equal(g.players[0].mana.colorless,3);assert.match(validateDeck([...defaultDeck(),'avery'],'avery'),/40/);const invalid=defaultDeck();invalid[2]='avery';assert.match(validateDeck(invalid,'avery'),/two/);});
test('mana costs require colored mana and failed payments are atomic',()=>{const p={colorless:3,water:2};assert.equal(pay(p,{fire:1}),false);assert.deepEqual(p,{colorless:3,water:2});assert.equal(pay(p,{water:1,colorless:4}),true);assert.equal(Object.values(p).reduce((a,b)=>a+b),0);});
test('new locations do not produce immediately; ruins preserve mana but lose DP',()=>{const g=duel(),p=g.players[0];p.hand=['site-light'];play(g,0);assert.equal(dp(p),2);assert.equal(p.mana.light||0,0);const location=p.locations.pop();location.hp=0;p.ruins.push(location);assert.equal(dp(p),0);endTurn(g);endTurn(g);assert.equal(p.mana.light,2);assert.equal(p.mana.colorless,3);});
test('defender can choose the district while characters survive, and attacks exhaust once',()=>{const g=duel(),p=g.players[0],enemy=g.players[1];strike(g,p.characters[0].uid);assert.equal(legalTargets(g).length,2);const before=enemy.district.hp;defend(g,enemy.district.uid);assert.equal(enemy.district.hp,before-6);assert.throws(()=>attack(g,p.characters[0].uid),/again/);endTurn(g);endTurn(g);assert.equal(p.characters[0].attacked,false);});
test('equipment is free to place, paid to equip, enforces slots, returns on defeat',()=>{const g=duel(),p=g.players[0];p.hand=['weapon-sword','weapon-staff'];play(g,0);assert.equal(p.mana.colorless,3);equip(g,p.armory[0].uid,p.characters[0].uid);assert.equal(stats(p,p.characters[0]).atk,7);play(g,0);assert.throws(()=>equip(g,p.armory[0].uid,p.characters[0].uid),/one weapon/);endTurn(g);g.players[0].characters[0].hp=1;strike(g,g.players[1].characters[0].uid);defend(g,p.characters[0].uid);assert.equal(p.armory.length,2);assert.equal(p.characters.length,0);assert.equal(g.winner,1);});
test('defeating either the leader or district ends the match immediately',()=>{
 for(const type of ['leader','district']){const g=duel(),p=g.players[0],enemy=g.players[1],target=type==='leader'?enemy.characters[0]:enemy.district;target.hp=1;strike(g,p.characters[0].uid);defend(g,target.uid);
  assert.equal(g.winner,0,type);assert.equal(g.pending,null);assert.equal(target.hp,0);assert.match(g.log.at(-1).message,new RegExp('opposing '+type));assert.deepEqual(legalTargets(g),[]);assert.equal(enemy.discard.at(-1),target.id);assert.deepEqual(p.discard,[]);
  assert(type==='leader'?enemy.district.hp>0:enemy.characters[0].hp>0);const logLength=g.log.length;
  assert.throws(()=>endTurn(g),/ended/);assert.throws(()=>play(g,0),/ended/);assert.throws(()=>attack(g,p.characters[0].uid),/ended/);assert.throws(()=>defend(g,target.uid),/No attack/);assert.equal(g.log.length,logLength);
 }
});
test('defender freely chooses every surviving character, location and district, even while resting',()=>{
 const g=duel(),p=g.players[0],enemy=g.players[1];endTurn(g);enemy.mana={colorless:20,earth:2};enemy.hand=['ted','site-water'];play(g,0);play(g,0);const resting=enemy.characters[1];resting.rested=true;resting.blocked=true;endTurn(g);strike(g,p.characters[0].uid);
 const targets=legalTargets(g);assert.deepEqual(new Set(targets.map(c=>c.uid)),new Set([...enemy.characters,...enemy.locations,enemy.district].map(c=>c.uid)));assert.equal(targets.length,4);
 const location=enemy.locations[0];location.hp=1;defend(g,location.uid);assert.equal(g.winner,null);assert(!enemy.locations.includes(location));assert.equal(enemy.ruins.length,1);assert.equal(enemy.ruins[0].id,location.id);assert.notEqual(enemy.ruins[0],location);assert.equal(dp(enemy),0);assert.deepEqual(enemy.discard,['site-water']);
 endTurn(g);assert.equal(enemy.mana.water,2);assert.equal(enemy.mana.colorless,3);endTurn(g);strike(g,p.characters[0].uid);assert(!legalTargets(g).includes(location));assert(legalTargets(g).includes(resting));
});
test('defeated characters discard their skills once and return equipment without duplicate attachments',()=>{
 const g=duel(),p=g.players[0];p.mana={colorless:30,earth:3,water:2};p.hand=['ted','skill-stone','skill-stone','weapon-sword','artifact-mind'];play(g,0);const c=p.characters[1];play(g,0,c.uid);play(g,0,c.uid);play(g,0);play(g,0);for(const item of [...p.armory])equip(g,item.uid,c.uid);const items=[...c.equipment];
 endTurn(g);c.hp=1;strike(g,g.players[1].characters[0].uid);defend(g,c.uid);assert.equal(g.winner,null);assert(!p.characters.includes(c));assert.deepEqual(p.discard,['skill-stone','skill-stone','ted']);assert.deepEqual(p.armory,items);assert.deepEqual(c.skills,[]);assert.deepEqual(c.equipment,[]);
 assert.throws(()=>defend(g,c.uid),/No attack/);assert.equal(p.discard.length,3);assert.equal(p.armory.length,2);endTurn(g);p.mana.colorless=10;for(const item of [...p.armory])equip(g,item.uid,p.characters[0].uid);assert.equal(p.armory.length,0);assert.deepEqual(p.characters[0].equipment,items);
});
test('destroyed locations enter their owner’s discard in defeat order, retaining mana without duplicating cards',()=>{
 const g=duel(),p=g.players[0],enemy=g.players[1];p.mana={colorless:10,earth:1};p.hand=['ted'];play(g,0);endTurn(g);enemy.mana.colorless=10;enemy.hand=['site-water','site-light'];play(g,0);play(g,0);endTurn(g);
 const count=player=>player.hand.length+player.deck.length+player.discard.length+player.armory.length+player.locations.length+(player.district.hp>0?1:0)+player.characters.reduce((n,c)=>n+1+c.skills.length+c.equipment.length,0),before=count(enemy),locations=[...enemy.locations];
 for(const [i,location]of locations.entries()){location.hp=1;strike(g,p.characters[i].uid);defend(g,location.uid);assert.equal(count(enemy),before);assert.equal(enemy.discard.at(-1),location.id);assert(!enemy.locations.includes(location));}
 assert.deepEqual(enemy.discard,['site-water','site-light']);assert.deepEqual(p.discard,[]);assert.equal(dp(enemy),0);assert.equal(enemy.ruins.length,2);assert(enemy.ruins.every(source=>!Object.hasOwn(source,'hp')&&!Object.hasOwn(source,'skills')));endTurn(g);assert.equal(enemy.mana.water,2);assert.equal(enemy.mana.light,2);assert.equal(enemy.mana.colorless,3);assert.equal(count(enemy),before);
});
test('12 active DP wins immediately',()=>{const g=duel(),p=g.players[0];p.mana.colorless=20;p.hand=Array(6).fill('site-earth');for(let i=0;i<6;i++)play(g,0);assert.equal(g.winner,0);assert.equal(dp(p),12);});
test('INT threshold enables skill pierce, and attachment cannot bypass cost',()=>{const g=duel(),p=g.players[0];p.hand=['skill-frost'];assert.throws(()=>play(g,0,p.characters[0].uid),/mana/);assert.equal(p.hand.length,1);p.mana.water=1;play(g,0,p.characters[0].uid);attack(g,p.characters[0].uid,p.characters[0].skills[0].uid);assert.equal(g.pending.pierce,true);assert.equal(g.pending.power,7);});
test('Avery uses archive stats, summon blessing, free attachment, and resting DP',()=>{const g=duel(),p=g.players[0],c=p.characters[0];assert.equal(c.hp,12);p.hand=['artifact-aegis'];summonBlessing(g,c.uid);attachSummonGift(g,c.uid,0);assert.equal(stats(p,c).atk,8);assert.equal(c.hp,16);assert.equal(c.equipment.length,1);assert.equal(p.mana.colorless,3);assert.throws(()=>summonBlessing(g,c.uid),/used/);rest(g,c.uid);assert.equal(p.mana.light,2);assert.equal(dp(p),1);assert.throws(()=>attack(g,c.uid),/again/);endTurn(g);assert.equal(c.tempAtk,0);assert.equal(c.hp,16);assert.equal(stats(p,c).atk,8);assert.equal(dp(p),1);endTurn(g);assert.equal(c.hp,12);assert.equal(stats(p,c).atk,5);});
test('rested Avery only reduces the first block but can receive further attacks',()=>{const g=duel(),p=g.players[0],c=p.characters[0];rest(g,c.uid);endTurn(g);strike(g,g.players[1].characters[0].uid);defend(g,c.uid);assert.equal(c.hp,8);assert(legalTargets({...g,pending:{}}).includes(c));g.pending={power:7,pierce:false};defend(g,c.uid);assert.equal(c.hp,2);});
test('locations grant only active auras and apply on-play draw',()=>{const g=duel(),p=g.players[0],c=p.characters[0];p.mana.colorless=20;p.hand=['site-shadow','site-earth','site-wind'];play(g,0);assert.equal(stats(p,c).int,catalog.avery.int+2);play(g,0);assert.equal(stats(p,c).def,2);const deck=p.deck.length;play(g,0);assert.equal(p.deck.length,deck-1);p.ruins.push(p.locations.shift());assert.equal(stats(p,c).int,catalog.avery.int+1);});
test('all prototype cards have detailed structured rules with a matching summary',()=>{for(const d of Object.values(catalog)){assert(d.rules?.length>=2,d.id);assert.equal(d.text,d.rules.map(r=>r.tag+': '+r.text).join('\n'));}});

test('battle log groups newest turns first and retains action order and the defender’s acting player',()=>{
 const g=duel(),p=g.players[0],enemy=g.players[1];strike(g,p.characters[0].uid);defend(g,enemy.district.uid);endTurn(g);endTurn(g);
 const original=[...g.log],turns=logTurns(g.log);assert.deepEqual(turns.map(t=>t.turn),[3,2,1]);assert.deepEqual(g.log,original);
 for(const turn of turns)assert.deepEqual(turn.entries,original.filter(e=>e.turn===turn.turn));
 const damage=turns.at(-1).entries.find(e=>e.type==='Damage');assert.equal(damage.player,1);assert.equal(damage.active,0);assert.equal(damage.turn,1);assert.match(damage.message,/Two chooses IT Agency \(District\).*Gale Lance.*−\d+ damage/);
});
test('played cards log their type, equipment subtype, mana cost and attachment target',()=>{
 const g=duel(),p=g.players[0],leader=p.characters[0];p.mana={colorless:30,earth:3,water:3};p.hand=['ted','site-water','skill-frost','weapon-sword'];
 for(let i=0;i<4;i++)play(g,0,leader.uid);
 const plays=g.log.filter(e=>['Character','Location','Skill','Equipment · Weapon'].includes(e.type));assert.equal(plays.length,4);
 assert.match(plays[0].message,/Teddric Tech \(Character\).*2 \[Colorless\] \+ 1 \[Earth\]/);assert.equal(plays[0].cardId,'ted');
 assert.match(plays[1].message,/Aquia Harbor \(Location\)/);assert.match(plays[2].message,/Glacial Edge \(Skill\) onto Avery Obtainia \(Character, Leader\)/);assert.equal(plays[2].targetUid,leader.uid);
 assert.match(plays[3].message,/Runic Blade \(Equipment · Weapon\) into the armory for no mana/);
 equip(g,p.armory[0].uid,leader.uid);assert.match(g.log.at(-1).message,/Runic Blade.*Avery Obtainia.*2 \[Colorless\]/);
});
test('ability logs distinguish effects on the same card and include their actual targets and results',()=>{
 const g=duel(),p=g.players[0],leader=p.characters[0];p.mana={colorless:10,earth:1};p.hand=['ted','skill-frost'];play(g,0);const ally=p.characters[1];
 attachSummonGift(g,leader.uid,0);const attachment=g.log.at(-1);assert.equal(attachment.abilityId,'summon-attachment');assert.equal(attachment.cardId,'avery');assert.match(attachment.message,/One uses Avery Obtainia.*On Summon.*attaches Glacial Edge \(Skill\).*for no mana/);
 summonBlessing(g,leader.uid,ally.uid);const buff=g.log.at(-1);assert.equal(buff.abilityId,'summon-effect');assert.deepEqual(buff.targetUids,[leader.uid,ally.uid]);assert.match(buff.message,/Avery Obtainia.*Teddric Tech.*\+3 ATK, \+4 HP until the start of your next turn/);
 const before=g.log.length;assert.throws(()=>summonBlessing(g,leader.uid),/used/);assert.equal(g.log.length,before);
});
test('automatic draws log counts without revealing private card identities',()=>{
 const g=duel(),enemy=g.players[1],next=catalog[enemy.deck[0]].name;endTurn(g);const draw=g.log.at(-1);assert.equal(draw.type,'Draw');assert.equal(draw.message,'Two draws 1 card.');assert(!draw.message.includes(next));assert(!Object.hasOwn(draw,'cardId'));assert.equal(draw.turn,2);
 const mana=g.log.find(e=>e.cardId==='agency'&&e.trigger==='turn-start');assert.equal(mana.player,1);assert.match(mana.message,/IT Agency \(District\).*3 \[Colorless\] mana/);
});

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
  assert.equal(ally.hp,15);assert.equal(stats(p,ally).def,5);assert.equal(stats(p,ally).int,catalog.avery.int+3);assert.throws(()=>activateAbility(g,c.uid,'gift',{targetUid:ally.uid}),/used/);
  c.hp=4;const hand=p.hand.length;activateAbility(g,c.uid,'recovery');assert.equal(c.hp,7);assert.equal(p.hand.length,hand+2);assert.equal(p.mana.colorless,2);assert.throws(()=>activateAbility(g,c.uid,'recovery'),/used/);
  activateAbility(g,c.uid,'resource');assert.equal(p.mana.earth,3);assert.equal(c.rested,true);assert.throws(()=>activateAbility(g,c.uid,'resource'),/again/);
  endTurn(g);assert.equal(ally.hp,12);assert.equal(stats(p,ally).def,1);assert.equal(stats(p,ally).int,catalog.avery.int+1);endTurn(g);activateAbility(g,c.uid,'recovery');assert.equal(c.hp,9);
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
 const {abilityText,triggerLabel}=await import('../shared/abilities.js');assert.equal(triggerLabel('on_summon'),'On Summon');assert.equal(triggerLabel('on damage'),'On Damage');assert.equal(triggerLabel('guard'),'Passive Effect');
 assert.match(abilityText({target:'ally',effects:[{type:'buff',stats:{atk:7,def:2}}]}),/another ally \+7 ATK and \+2 DEF/);
 assert.match(abilityText({exhaust:true,effects:[{type:'mana',amounts:{water:4}}]}),/Rest self.*4 \[Water\]/);
});

test('End Turn only commits on a confirming second press and reset cancels intent',async()=>{
 const {confirmTurn}=await import('./turn-confirm.js'),classes=new Set(),attrs={};
 const button={textContent:'End Turn →',classList:{add:c=>classes.add(c),remove:c=>classes.delete(c)},setAttribute:(key,value)=>{attrs[key]=value;}};
 let committed=0;const reset=confirmTurn(button,()=>committed++);
 button.onclick();assert.equal(committed,0);assert.equal(button.textContent,'Confirm End Turn');assert.equal(classes.has('tcg-turn-armed'),true);
 reset();button.onclick();assert.equal(committed,0);button.onclick();assert.equal(committed,1);assert.equal(button.textContent,'End Turn →');assert.equal(classes.has('tcg-turn-armed'),false);reset();
});

test('End Turn confirmation expires instead of committing a later stray tap',async()=>{
 const {confirmTurn}=await import('./turn-confirm.js'),button={textContent:'End Turn →',classList:{add(){},remove(){}},setAttribute(){}};let committed=0;
 const reset=confirmTurn(button,()=>committed++,{timeout:5});button.onclick();await new Promise(resolve=>setTimeout(resolve,20));assert.equal(button.textContent,'End Turn →');button.onclick();assert.equal(committed,0);reset();
});

test('only the starting player skips their opening draw; subsequent turns draw once with bounded cues',()=>{
 const g=duel(),[a,b]=g.players;assert.equal(a.hand.length,7);assert.equal(a.drawSerial,0);assert.deepEqual(a.drawEvents,[]);assert.equal(b.hand.length,7);assert.equal(b.drawSerial,0);
 endTurn(g);assert.equal(b.hand.length,8);assert.equal(b.drawSerial,1);assert.deepEqual(b.drawEvents,[{sequence:1,index:7}]);assert.equal(a.hand.length,7);
 endTurn(g);assert.equal(a.hand.length,8);assert.equal(a.drawSerial,1);assert.deepEqual(a.drawEvents,[{sequence:1,index:7}]);assert.equal(b.hand.length,8);
 for(let i=0;i<36;i++)endTurn(g);assert(a.drawEvents.length<=16);assert(b.drawEvents.length<=16);
 const total=a.hand.length+a.deck.length;while(a.deck.length||b.deck.length)endTurn(g);assert.equal(a.hand.length,total);assert.equal(a.deck.length,0);assert.doesNotThrow(()=>{endTurn(g);endTurn(g);});
});

test('draw cues follow their cards when earlier hand cards are played',()=>{
 const g=duel(),p=g.players[0];endTurn(g);endTurn(g);p.mana={colorless:50,light:50,shadow:50,fire:50,water:50,wind:50,earth:50};
 play(g,0,p.characters[0].uid);assert.equal(p.drawEvents.find(e=>e.sequence===1)?.index,6);
 const latest=p.drawEvents.at(-1),index=latest.index;play(g,index,p.characters[0].uid);assert(!p.drawEvents.some(e=>e.sequence===latest.sequence));
});

test('action cost labels omit zero prices and use bracketed affinity names',async()=>{
 const {manaCostParts}=await import('../shared/abilities.js');assert.deepEqual(manaCostParts(),[]);assert.deepEqual(manaCostParts({light:0,colorless:0}),[]);assert.deepEqual(manaCostParts({colorless:2,light:1}),['2 [Colorless]','1 [Light]']);
});

test('a resting Avery triggers his own cue when an ally block pays for a draw',()=>{
 const g=duel(),p=g.players[0],avery=p.characters[0];p.mana={colorless:30,water:1};p.hand=['kaden'];play(g,0);const ally=p.characters[1];rest(g,avery.uid);endTurn(g);p.mana.light=1;
 strike(g,g.players[1].characters[0].uid);const serial=g.triggerSerial,hand=p.hand.length;defend(g,ally.uid,{drawOnBlock:true});
 const events=g.triggerEvents.filter(event=>event.sequence>serial);assert.equal(p.hand.length,hand+1);assert.equal(p.mana.light,0);assert(events.some(event=>event.sourceUid===avery.uid&&event.visualUid===avery.uid&&event.trigger==='on-ally-block'));assert(events.some(event=>event.sourceUid===ally.uid&&event.trigger==='on-block'));
});

test('unpaid or declined ally-block draws do not cue Avery as having triggered',()=>{
 for(const paidChoice of [false,true]){
  const g=duel(),p=g.players[0],avery=p.characters[0];p.mana={colorless:30,water:1};p.hand=['kaden'];play(g,0);const ally=p.characters[1];rest(g,avery.uid);endTurn(g);p.mana.light=paidChoice?0:1;
  strike(g,g.players[1].characters[0].uid);const serial=g.triggerSerial,hand=p.hand.length;defend(g,ally.uid,{drawOnBlock:paidChoice});
  assert.equal(p.hand.length,hand);assert(!g.triggerEvents.some(event=>event.sequence>serial&&event.sourceUid===avery.uid&&event.trigger==='on-ally-block'));
 }
});

test('a conditional passive cues its character when another card enables it, not on stat reads',()=>{
 const previous=catalog.pyrus.affinityAttack;catalog.pyrus.affinityAttack=2;try{const g=createGame([{name:'One',leader:'pyrus',district:'regnum'},{name:'Two',leader:'kaden',district:'agency'}],()=>.4),p=g.players[0],c=p.characters[0];p.mana.colorless=20;p.hand=['site-fire','site-fire'];let serial=g.triggerSerial;play(g,0);
 assert(g.triggerEvents.some(event=>event.sequence>serial&&event.sourceUid===c.uid&&event.trigger==='passive-effect'));assert.equal(stats(p,c).atk,catalog.pyrus.atk+3);
 serial=g.triggerSerial;for(let i=0;i<10;i++)stats(p,c);assert.equal(g.triggerSerial,serial);play(g,0);assert.equal(stats(p,c).atk,catalog.pyrus.atk+4);assert(!g.triggerEvents.some(event=>event.sequence>serial&&event.sourceUid===c.uid));
 }finally{catalog.pyrus.affinityAttack=previous;}
});

test('equipment healing cues the equipped character while retaining the item as source',()=>{
 const g=duel(),p=g.players[0],c=p.characters[0];c.hp=4;p.hand=['artifact-aegis'];play(g,0);const item=p.armory[0],serial=g.triggerSerial;equip(g,item.uid,c.uid);
 assert.equal(c.hp,6);assert(g.triggerEvents.some(event=>event.sequence>serial&&event.sourceUid===item.uid&&event.visualUid===c.uid&&event.trigger==='on-equip'));
});

test('automatic summon effects produce cues and passive history stays bounded',()=>{
 const g=duel(),p=g.players[0];p.mana.earth=1;p.hand=['ted'];const serial=g.triggerSerial;play(g,0);const ted=p.characters.at(-1);
 assert(g.triggerEvents.some(event=>event.sequence>serial&&event.sourceUid===ted.uid&&event.trigger==='on-summon'));
 for(let i=0;i<80;i++)endTurn(g);assert(g.triggerSerial>32);assert.equal(g.triggerEvents.length,32);
});
