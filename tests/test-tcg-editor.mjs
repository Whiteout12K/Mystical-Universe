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
test('compact editor serialization preserves every card, deck, authored binding and generated description',()=>{
 const db=prepareDatabase(cardDatabase);assert(validateDatabase(db));const text=compactDatabase(db),copy=JSON.parse(text);assert.equal(compactDatabase(prepareDatabase(copy)),text);assert(text.split('\n').length<Object.keys(db.cards).length*16);assert.deepEqual(copy.decks,cardDatabase.decks);
 for(const [id,c]of Object.entries(db.cards)){const before=normalizeCard(c),after=normalizeCard(copy.cards[id]);assert.equal(after.text,before.text,id);assert.deepEqual(after.print.additional.map(r=>r.text),before.print.additional.map(r=>r.text),id);}
 assert(copy.cards['001'].game.abilities.find(a=>a.id==='channel').text.includes('{{effects.'));assert(copy.cards['001'].additional[0].generated);assert(copy.cards.kaden.additional[0].generated);assert.equal(copy.cards.kaden.additional[0].text,'');
});
test('every card type can be created from an independent template without changing preset decks',()=>{
 const db=prepareDatabase(cardDatabase),before=structuredClone(db.decks),original=JSON.stringify(db.cards['001']);const made=types.map(type=>newCard(db,type,type==='character'?'001':undefined));assert.equal(new Set(made).size,5);assert(validateDatabase(db));assert.deepEqual(db.decks,before);db.cards[made[0]].stats.hp=99;assert.equal(JSON.stringify(db.cards['001']),original);
});
test('generated paragraph wording follows its mechanic while custom wording remains intact',()=>{
 const db=prepareDatabase(cardDatabase),c=db.cards.kaden;c.game.abilities[0].effects[0].amounts.water=9;synchronize(c);assert.match(c.additional[0].text,/9 \[Water\]/);c.additional[0].generated=false;c.additional[0].text='Custom [Frozen] wording';c.game.abilities[0].effects[0].amounts.water=2;synchronize(c);assert.equal(c.additional[0].text,'Custom [Frozen] wording');
});
test('formulas render readable descriptions in both generated text and authored value bindings',()=>{
 const db=prepareDatabase(cardDatabase),c=db.cards['001'];c.game.abilities.find(a=>a.id==='channel').effects[0].amounts.light={of:'self',stat:'atk',multiplier:2};const definition=normalizeCard(c);
 assert.match(definition.print.additional[1].text,/2 × this character’s ATK/);assert(!definition.print.additional[1].text.includes('[object Object]'));assert.match(definition.rules.find(r=>r.abilityId==='channel').text,/2 × this character’s ATK \[Light\]/);
 assert.match(abilityText({target:'self',effects:[{type:'buff',stats:{atk:-2,int:{of:'self',stat:'int'}}}]}),/−2 ATK and an increase to INT equal to this character’s INT/);
});
test('saved card libraries reject duplicate IDs and broken paragraph links',()=>{const db=prepareDatabase(cardDatabase);db.cards['001'].additional[0].abilityId='missing';assert.throws(()=>validateDatabase(db),/missing mechanic/);delete db.cards['001'].additional[0].abilityId;db.cards['002'].game.id='avery';assert.throws(()=>validateDatabase(db),/Duplicate game ID/);});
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
test('nested conditions support numeric ranges, status, card filters, counts, mana and current-stat formulas',()=>{
 const g=duel(),p=g.players[0],host=p.characters[0],ctx={game:g,owner:0,host,definition:c=>catalog[c.id],stats};
 assert(conditionMet({all:[{left:{of:'self',stat:'atk'},operator:'gte',right:5},{left:{of:'self',stat:'atk'},operator:'lte',right:8},{any:[{subject:'self',filter:{affinity:'light'}},{subject:'self',status:'burn'}]},{not:{subject:'self',status:'frozen'}}]},ctx));
 assert.equal(ruleValue({of:'self',stat:'int',multiplier:2,add:1,max:10},ctx),10);assert.equal(ruleValue({of:'hand',stat:'count'},ctx),7);assert.equal(ruleValue({of:'self',stat:'mana:light'},ctx),50);cast(g,'ted');assert.equal(ruleValue({of:'allies',stat:'count',filter:{maxStats:{atk:4}}},ctx),1);assert.equal(ruleValue({of:'allies',stat:'atk'},ctx),8);
 assert(matchesCard(catalog.avery,{species:'Angelor',rarity:'LR',maxStats:{atk:5}}));assert(!matchesCard(catalog.avery,{maxStats:{atk:4}}));
});
test('a formula ability uses current stats and a selected target, and filters whole-team effects',()=>{
 override('avery',[{id:'range',trigger:'activated',target:'enemy-character',condition:{all:[{left:{of:'target',stat:'hp'},operator:'gte',right:5}]},effects:[{type:'damage',amount:{of:'self',stat:'atk',multiplier:.5,add:1}}]},{id:'team',trigger:'activated',target:'all-allies',targetFilter:{maxStats:{atk:4}},effects:[{type:'buff',stats:{atk:-2},duration:'permanent'}]}],()=>{
  const g=duel(),host=g.players[0].characters[0],enemy=g.players[1].characters[0],ted=cast(g,'ted');activateAbility(g,host.uid,'range',{targetUid:enemy.uid});assert.equal(enemy.hp,catalog.kaden.hp-3);activateAbility(g,host.uid,'team');assert.equal(stats(g.players[0],ted).atk,1);assert.equal(stats(g.players[0],host).atk,5);
 });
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
  else if(trigger==='on-draw')cast(g,'ted');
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
test('after-attack event targeting hits the chosen defender, including a district',()=>{
 override('avery',[{id:'follow',trigger:'after-attack',target:'event-target',effects:[{type:'damage',amount:2}]}],()=>{const g=duel(),p=g.players[0],district=g.players[1].district;p.hand=['skill-gale'];play(g,0,p.characters[0].uid);attack(g,p.characters[0].uid,p.characters[0].skills[0].uid);defend(g,district.uid);assert.equal(district.hp,16);assert.equal(p.characters[0].hp,12);});
});
test('a character can react to equipping, and equipment can react to its host being defeated',()=>{
 override('avery',[{id:'equipped',trigger:'on-equip',effects:[{type:'mana',amounts:{fire:2}}]}],()=>override('artifact-aegis',[{id:'last-shield',trigger:'on-defeat',target:'district',effects:[{type:'shield',amount:3}]}],()=>{const g=duel(),p=g.players[0],a=p.characters[0];p.hand=['artifact-aegis'];play(g,0);const item=p.armory[0],before=p.mana.fire;equip(g,item.uid,a.uid);assert.equal(p.mana.fire,before+2);endTurn(g);a.hp=1;g.players[1].mana=mana();g.players[1].hand=['skill-frost'];play(g,0,g.players[1].characters[0].uid);attack(g,g.players[1].characters[0].uid,g.players[1].characters[0].skills[0].uid);defend(g,a.uid);assert.equal(shieldValue(p.district),3);assert(p.armory.includes(item));assert.equal(g.winner,1);}));
});
