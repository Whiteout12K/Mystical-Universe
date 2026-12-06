import test from 'node:test';import assert from 'node:assert/strict';import {existsSync} from 'node:fs';
import {canAttachSkill} from '../webpages/apps/tcg/shared/mana-identity.js';
import {cardDatabase,catalog,defaultDeck} from '../webpages/apps/tcg/shared/cards.js';
import {createGame,play,equip,definition,activateAbility,abilityChoices,abilityTargets,stats,attack,defend,endTurn,validateDeck} from '../webpages/apps/tcg/game/engine.js';
import {addModifier,shieldValue,addStatus} from '../webpages/apps/tcg/shared/modifiers.js';
import {prepareDatabase,validateDatabase,compactDatabase,effectTemplate} from '../webpages/apps/tcg/editor/model.js';
import {abilityText} from '../webpages/apps/tcg/shared/abilities.js';import {recipes,addRecipe} from '../webpages/apps/tcg/editor/effect-library.js';
const fresh=()=>createGame([{leader:'avery',district:'regnum'},{leader:'kaden',district:'agency'}],()=>.4);
const rich=p=>p.mana=Object.fromEntries(['colorless','light','shadow','fire','water','wind','earth'].map(k=>[k,99]));
function cast(g,id,target){const p=g.players[g.active];rich(p);p.hand.push(id);play(g,p.hand.length-1,target);return [...p.characters,...p.locations,...p.armory].at(-1);}
let effectSerial=0;
function effectRun(g,effects,{target='self',targetUid='',source=g.players[g.active].characters[0]}={}){const d=catalog[source.id],previous=d.abilities;const testId='expansion-test-'+(++effectSerial);d.abilities=[{id:testId,trigger:'activated',target,effects}];try{return activateAbility(g,source.uid,testId,{targetUid});}finally{d.abilities=previous;}}

test('gallery cards retain valid artwork, unique definitions and serializable linked paragraphs',()=>{
 const added=Object.values(cardDatabase.cards).filter(c=>c.collection==='Fieldcraft');assert.equal(added.length,32);assert.equal(Object.keys(cardDatabase.cards).length,66);
 for(const card of added){if(card.art)assert(existsSync(new URL('..'+card.art,import.meta.url)),card.art);assert(catalog[card.game.id]);assert(catalog[card.game.id].rules.length>=2,card.name);}
 const prepared=prepareDatabase(cardDatabase);assert(validateDatabase(prepared));assert(validateDatabase(prepareDatabase(JSON.parse(compactDatabase(prepared)))));
 assert(!catalog['body-minion']);assert.match(validateDeck([...defaultDeck().slice(0,38),'body-minion'],'avery'),/valid deck/);
});
test('facedown deck cards become statted bodies without their original identity or abilities',()=>{
 const g=fresh(),p=g.players[0],top=['weapon-sword','skill-frost'];p.deck=[...top,...p.deck];const before=p.deck.length;
 effectRun(g,[effectTemplate('summon-minions')]);const bodies=p.characters.filter(c=>c.minion);assert.equal(bodies.length,2);assert.equal(p.deck.length,before-2);assert.deepEqual(bodies.map(c=>c.materialId),top);
 for(const body of bodies){assert.equal(body.hp,3);assert.equal(stats(p,body).def,1);assert.equal(definition(body).name,'Facedown');assert.equal(definition(body).abilities.length,0);assert.equal(definition(body).attacks.length,0);assert.notEqual(definition(body).id,body.materialId);}
 assert(!g.log.at(-1).message.includes('Runic Blade'));assert(!g.log.at(-1).message.includes('Glacial Edge'));
});
test('defeated minions reveal their material into discard, leave no phantom card, and do not kill the leader',()=>{
 const g=fresh(),p=g.players[0];p.deck.unshift('weapon-sword');effectRun(g,[{type:'summon-minions',amount:1,hp:1,def:0,atk:0}]);const body=p.characters.at(-1);endTurn(g);
 effectRun(g,[{type:'damage',amount:10}],{target:'enemy-character',targetUid:body.uid});assert(!p.characters.includes(body));assert.equal(p.discard.at(-1),'weapon-sword');assert.equal(g.winner,null);
});
test('short decks create only available minions and invalid body stats reject atomically',()=>{
 const g=fresh(),p=g.players[0];p.deck=['skill-gale'];effectRun(g,[effectTemplate('summon-minions')]);assert.equal(p.characters.filter(c=>c.minion).length,1);assert.equal(p.deck.length,0);
 const snapshot=JSON.stringify(p);assert.throws(()=>effectRun(g,[{type:'summon-minions',amount:2,hp:0,def:1,atk:0}]),/HP/);assert.equal(JSON.stringify(p),snapshot);
});
test('return-to-hand protects leaders and returns a minion’s material instead of a token ID',()=>{
 const g=fresh(),p=g.players[0];p.deck.unshift('skill-gale');effectRun(g,[{type:'summon-minions',amount:1,hp:3,def:1,atk:0}]);const body=p.characters.at(-1);effectRun(g,[{type:'return-hand'}],{target:'ally',targetUid:body.uid});assert.equal(p.hand.at(-1),'skill-gale');assert(!p.characters.includes(body));
 const before=JSON.stringify(p);assert.throws(()=>effectRun(g,[{type:'return-hand',target:'leader'}]),/Leaders and districts/);assert.equal(JSON.stringify(p),before);
});
test('ready preserves use limits and Frozen; mill, drain and shield break apply exact bounded results',()=>{
 const g=fresh(),p=g.players[0],enemy=g.players[1],host=p.characters[0];host.rested=host.attacked=host.blocked=true;host.abilityUses.channel=1;addStatus(host,{id:'frozen',turns:1},enemy.characters[0]);
 const ally=cast(g,'ted');effectRun(g,[{type:'ready'}],{source:ally,target:'ally',targetUid:host.uid});assert(!host.rested&&!host.attacked&&!host.blocked);assert.equal(host.abilityUses.channel,1);assert(host.statuses.some(s=>s.id==='frozen'));
 enemy.deck=['skill-gale'];effectRun(g,[{type:'mill',amount:2,owner:'opponent'}],{source:ally});assert.deepEqual(enemy.deck,[]);assert.equal(enemy.discard.at(-1),'skill-gale');enemy.mana={water:1,colorless:2};effectRun(g,[{type:'mana-drain',amounts:{water:3,colorless:1}}],{source:ally});assert.deepEqual(enemy.mana,{water:0,colorless:1});
 addModifier(enemy.characters[0],{kind:'shield',amount:9},1);const hp=enemy.characters[0].hp;effectRun(g,[{type:'shield-break'},{type:'damage',amount:1}],{source:ally,target:'enemy-character',targetUid:enemy.characters[0].uid});assert.equal(shieldValue(enemy.characters[0]),0);assert.equal(enemy.characters[0].hp,hp-1);
});
test('all new card abilities can resolve through the shared engine with legal choices',()=>{
 for(const record of Object.values(cardDatabase.cards).filter(c=>c.collection==='Fieldcraft'))for(const ability of record.game.abilities.filter(a=>['activated','on-summon','on-play'].includes(a.trigger))){
  const g=fresh(),p=g.players[0];p.deck=['ted','skill-gale','weapon-sword',...p.deck];p.discard=['skill-gale','weapon-sword'];const ally=cast(g,'ted');g.active=1;cast(g,'ted');g.active=0;let source;
  if(record.game.type==='skill'){const match=Object.values(catalog).find(c=>!c.summonRequirement&&canAttachSkill(catalog[record.game.id],c)),recipient=cast(g,match.id);p.hand.push(record.game.id);rich(p);play(g,p.hand.length-1,recipient.uid);source=recipient.skills.at(-1);}
  else{source=cast(g,record.game.id);if(record.game.type==='equipment'){rich(p);equip(g,source.uid,ally.uid);}}
  rich(p);p.hand=['skill-gale','ted'];const choices=Object.fromEntries(abilityChoices(g,source.uid,ability).map(d=>[d.key,d.options[0]?.[0]])),targets=abilityTargets(g,source.uid,ability);const target=targets.find(c=>!c.leader)||targets[0];
  assert.doesNotThrow(()=>activateAbility(g,source.uid,ability.id,{choices,targetUid:target?.uid||''}),record.name+' / '+ability.name);
 }
});
test('recipes are independent, editable, linked and described using supported effect vocabulary',()=>{
 const db=prepareDatabase(cardDatabase),c=db.cards.kaden,p=c.additional[0],before=JSON.stringify(recipes);const a=addRecipe(c,p,'bodies'),b=addRecipe(c,p,'bodies');a.effects[0].hp=9;assert.equal(b.effects[0].hp,3);assert.notEqual(a.id,b.id);assert(p.generated);assert(abilityText(a).includes('9 HP'));assert.equal(JSON.stringify(recipes),before);assert(validateDatabase(db));
});

test('new weapons apply their printed ATK bonus when equipped',()=>{
 for(const id of ['weapon-lucis','weapon-breaker']){const g=fresh(),p=g.players[0],host=p.characters[0],before=stats(p,host).atk,item=cast(g,id);rich(p);equip(g,item.uid,host.uid);assert.equal(stats(p,host).atk,before+catalog[id].atk);assert.ok(catalog[id].atk>0);}
});
