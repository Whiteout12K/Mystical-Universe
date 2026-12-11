import test from 'node:test';import assert from 'node:assert/strict';
import {catalog,cardDatabase,normalizeCard} from '../webpages/apps/tcg/shared/cards.js';
import {prepareDatabase,compactDatabase,validateDatabase,newCard,synchronize,types} from '../webpages/apps/tcg/editor/model.js';
import {CardStorage} from '../webpages/apps/tcg/editor/storage.js';
import {abilityText} from '../webpages/apps/tcg/shared/abilities.js';
import {conditionMet,ruleValue} from '../webpages/apps/tcg/shared/rules.js';
import {createGame,play,equip,attack,defend,endTurn,stats,rest,activateAbility,abilityState,abilityTargets} from '../webpages/apps/tcg/game/engine.js';
import {shieldValue,statusLabels,addStatus,matchesCard} from '../webpages/apps/tcg/shared/modifiers.js';
const mana=()=>Object.fromEntries(['colorless','light','shadow','fire','water','wind','earth'].map(k=>[k,50]));
const duel=()=>{const g=createGame([{leader:'avery',district:'regnum'},{leader:'kaden',district:'agency'}],()=>.4);g.players[0].mana=mana();return g;};
const cast=(g,id)=>{const p=g.players[g.active];p.mana=mana();p.hand.push(id);play(g,p.hand.length-1);return [...p.characters,...p.locations,...p.armory].at(-1);};
const override=(id,abilities,run)=>{const old=catalog[id].abilities;catalog[id].abilities=abilities;try{return run();}finally{catalog[id].abilities=old;}};

test('every card type can be created from an independent template without changing preset decks',()=>{
 const db=prepareDatabase(cardDatabase),before=structuredClone(db.decks),original=JSON.stringify(db.cards['001']);const made=types.map(type=>newCard(db,type,type==='character'?'001':undefined));assert.equal(new Set(made).size,5);assert(validateDatabase(db));assert.deepEqual(db.decks,before);db.cards[made[0]].stats.hp=99;assert.equal(JSON.stringify(db.cards['001']),original);
});

test('direct saving reuses folder permission, writes once, and refuses externally changed files',async()=>{
 let contents=JSON.stringify({cards:{}}),writes=0,requests=0,aborts=0;
 const handle={getFile:async()=>({text:async()=>contents}),createWritable:async()=>({write:async value=>{contents=value;writes++;},close:async()=>{},abort:async()=>{aborts++;}})},store=new CardStorage();store.directory={getDirectoryHandle:async name=>{assert.equal(name,'webpages');return {getDirectoryHandle:async name=>{assert.equal(name,'apps');return {getDirectoryHandle:async name=>{assert.equal(name,'tcg');return {getFileHandle:async name=>{assert.equal(name,'tcg-cards.json');return handle;}};}};}};},queryPermission:async()=>'granted',requestPermission:async()=>{requests++;return 'granted';},getFileHandle:async()=>handle};
 await store.save('{"cards":{"001":{}}}',{cards:{}});assert.equal(writes,1);assert.equal(requests,0);assert.equal(aborts,0);
 await assert.rejects(store.save('{"cards":{}}',{cards:{}}),/changed outside/);assert.equal(writes,1);
 handle.createWritable=async()=>({write:async()=>{throw Error('disk full');},abort:async()=>{aborts++;}});await assert.rejects(store.save('{}',JSON.parse(contents)),/disk full/);assert.equal(aborts,1);
});
test('saving with a TCG subfolder instead of the website root fails without creating or writing a file',async()=>{
 const store=new CardStorage();let writes=0;store.directory={queryPermission:async()=>'granted',getDirectoryHandle:async()=>{throw Object.assign(Error('missing'),{name:'NotFoundError'});},getFileHandle:async()=>{writes++;throw Error('must not use the root file');}};
 await assert.rejects(store.save('{}'),/main Mystical-Universe folder/);assert.equal(writes,0);
});

test('custom-duration shields expire after exactly the selected number of owned turn starts',()=>{
 override('avery',[{id:'shield',trigger:'activated',effects:[{type:'shield',amount:2,duration:{turns:2}}]}],()=>{const g=duel(),host=g.players[0].characters[0];activateAbility(g,host.uid,'shield');assert.equal(shieldValue(host),2);assert(!statusLabels(host,{includeShield:false}).some(v=>v.startsWith('Shield')));endTurn(g);endTurn(g);assert.equal(shieldValue(host),2);endTurn(g);endTurn(g);assert.equal(shieldValue(host),0);});
});
test('turn, play, equip, rest and draw automatic triggers run through shared effect handlers',()=>{
 for(const trigger of ['turn-start','turn-end','on-card-play','on-equip','on-rest','on-draw'])override('avery',[{id:'react',trigger,triggerScope:'ally',effects:[{type:'mana',amounts:{shadow:3}}]},{id:'channel',trigger:'activated',exhaust:true,effects:[{type:'mana',amounts:{light:1}}]}],()=>{
  const g=duel(),p=g.players[0],host=p.characters[0];p.mana=mana();const before=p.mana.shadow;
  if(trigger==='turn-start'){endTurn(g);endTurn(g);assert.equal(p.mana.shadow,3);}
  else if(trigger==='turn-end'){endTurn(g);assert.equal(p.mana.shadow,before+3);}
  else if(trigger==='on-card-play')cast(g,'site-earth');
  else if(trigger==='on-equip'){p.hand=['artifact-aegis'];play(g,0);equip(g,p.armory[0].uid,host.uid);}
  else if(trigger==='on-rest')rest(g,host.uid);
  else if(trigger==='on-draw')cast(g,Object.values(catalog).find(c=>c.type==='character'&&c.summonDraw).id);
  if(!trigger.startsWith('turn-'))assert.equal(p.mana.shadow,before+3,trigger);
  assert(g.log.some(e=>e.abilityId==='react'),trigger);
 });
});
test('attack, block, damage, heal and after-attack reactions use the correct owner and event target',()=>{
 override('avery',[{id:'hit',trigger:'on-attack',effects:[{type:'mana',amounts:{fire:2}}]},{id:'after',trigger:'after-attack',effects:[{type:'shield',amount:2}]},{id:'healed',trigger:'on-heal',effects:[{type:'mana',amounts:{light:1}}]}],()=>override('kaden',[{id:'block',trigger:'on-block',target:'self',effects:[{type:'shield',amount:2}]},{id:'damage',trigger:'on-damage',effects:[{type:'mana',amounts:{water:1}}]}],()=>{
  const g=duel(),p=g.players[0],enemy=g.players[1],host=p.characters[0],target=enemy.characters[0];host.hp=4;p.hand=['skill-radiance'];play(g,0,host.uid);const before=p.mana.fire;attack(g,host.uid,host.skills[0].uid);assert.equal(p.mana.fire,before+2);assert.equal(g.active,0);defend(g,target.uid);assert.equal(g.active,0);assert.equal(shieldValue(target),2);assert.equal(shieldValue(host),2);assert.equal(enemy.mana.water,1);assert(g.log.some(e=>e.abilityId==='healed'));
 }));
});
test('defeat reactions can resolve a last-breath draw before the normal victory check',()=>{
 override('kaden',[{id:'last',trigger:'on-defeat',effects:[{type:'draw',amount:1}]}],()=>{const g=duel(),p=g.players[0],enemy=g.players[1];enemy.characters[0].hp=1;p.hand=['skill-radiance'];play(g,0,p.characters[0].uid);const before=enemy.hand.length;attack(g,p.characters[0].uid,p.characters[0].skills[0].uid);defend(g,enemy.characters[0].uid);assert.equal(enemy.hand.length,before+1);assert.equal(g.winner,0);assert.match(g.log.at(-1).message,/wins/);});
});
test('reactions without a once-per-turn limit cannot lock the game in a draw loop',()=>{
 override('avery',[{id:'loop',trigger:'on-draw',limit:'none',effects:[{type:'draw',amount:1}]}],()=>{const g=duel(),p=g.players[0];cast(g,'ted');assert(p.hand.length<60);assert.equal(g.ruleQueue.running,false);assert.equal(g.ruleQueue.events.length,0);});
});

