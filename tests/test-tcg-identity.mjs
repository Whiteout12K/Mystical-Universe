import test from 'node:test';import assert from 'node:assert/strict';
import {matchingCards} from '../webpages/apps/tcg/game/deck-tools.js';
import {manaIdentity,skillIdentity,canAttachSkill,manaElements} from '../webpages/apps/tcg/shared/mana-identity.js';
import {catalog,cardDatabase,normalizeCard} from '../webpages/apps/tcg/shared/cards.js';
import {createGame,play,activateAbility,attachmentChoices,definition} from '../webpages/apps/tcg/game/engine.js';
import {prepareDatabase,validateDatabase,compactDatabase} from '../webpages/apps/tcg/editor/model.js';
const game=()=>createGame([{leader:'avery',district:'regnum'},{leader:'kaden',district:'agency'}],()=>.4);
const rich=p=>p.mana=Object.fromEntries(manaElements.map(e=>[e,50]));

test('Avery has two colorless, one Water and one Light with both colored identities',()=>{
 assert.deepEqual(catalog.avery.cost,{colorless:2,water:1,light:1});assert.deepEqual(manaIdentity(catalog.avery),['light','water']);assert.equal(Object.values(catalog.avery.cost).reduce((a,b)=>a+b,0),4);
});
test('every subset of skill elements requires all of its colored elements in the character cost',()=>{
 const colors=manaElements.filter(c=>c!=='colorless');
 for(let i=0;i<64;i++)for(let j=0;j<64;j++){
  const cost=mask=>Object.fromEntries([['colorless',2],...colors.flatMap((c,k)=>mask&(1<<k)?[[c,k+1]]:[])]);
  const host={type:'character',cost:cost(i),affinity:'light'},skill={type:'skill',cost:cost(j),affinity:'colorless'};
  assert.equal(canAttachSkill(skill,host),(j&i)===j,`character ${i}, skill ${j}`);
 }
});
test('zero costs, generic payment and the character visual affinity do not grant identities',()=>{
 const host={type:'character',affinity:'light',cost:{colorless:5,light:0,water:1}};
 assert.deepEqual(manaIdentity(host),['water']);assert(!canAttachSkill({type:'skill',affinity:'light',cost:{light:1}},host));
 assert(!canAttachSkill({type:'skill',affinity:'shadow',cost:{}},host));
 assert(canAttachSkill({type:'skill',affinity:'colorless',cost:{colorless:8}},host));
 assert.deepEqual(skillIdentity({type:'skill',affinity:'light',cost:{}}),['light']);
 assert(!canAttachSkill({type:'skill',affinity:'colorless',cost:{}},{type:'location',cost:{}}));
});
test('paid attachment accepts a matching skill and rejects a mismatch without spending or moving cards',()=>{
 const g=game(),p=g.players[0],host=p.characters[0];rich(p);p.hand=['skill-frost'];const before=p.mana.water;play(g,0,host.uid);assert.equal(host.skills.at(-1).id,'skill-frost');assert.equal(p.mana.water,before-1);
 p.hand=['skill-inferno'];const snapshot=JSON.stringify(g);assert.throws(()=>play(g,0,host.uid),/Fire.*mana cost/);assert.equal(JSON.stringify(g),snapshot);
});
test('multi-element paid skills need both elements, regardless of each element’s quantity',()=>{
 const id='identity-test-skill';catalog[id]={id,name:'Confluence',type:'skill',affinity:'water',cost:{colorless:2,water:3,light:1},bonus:0};
 try{const g=game(),p=g.players[0];rich(p);p.hand=[id];play(g,0,p.characters[0].uid);assert.equal(p.characters[0].skills[0].id,id);
 const h=game();h.active=1;rich(h.players[1]);h.players[1].hand=[id];const before=JSON.stringify(h);assert.throws(()=>play(h,0,h.players[1].characters[0].uid),/Light.*Water.*mana cost/);assert.equal(JSON.stringify(h),before);
 }finally{delete catalog[id];}
});
test('free attachment obeys the same identity and cannot consume its use on rejection',()=>{
 const previous=catalog.avery.abilities;catalog.avery.abilities=[{id:'identity-free-attach',trigger:'on-summon',limit:'summon',effects:[{type:'attach',cardTypes:['skill','artifact']}]}];
 try{const g=game(),p=g.players[0],host=p.characters[0];p.hand=['skill-inferno','skill-frost'];assert.equal(attachmentChoices(g,catalog['skill-inferno']).length,0);assert(attachmentChoices(g,catalog['skill-frost']).some(c=>c.host===host));
 const before=JSON.stringify(g);assert.throws(()=>activateAbility(g,host.uid,'identity-free-attach',{handIndex:0}),/Fire.*mana cost/);assert.equal(JSON.stringify(g),before);
 activateAbility(g,host.uid,'identity-free-attach',{handIndex:1});assert.equal(host.skills.at(-1).id,'skill-frost');assert.deepEqual(p.hand,['skill-inferno']);
 }finally{catalog.avery.abilities=previous;}
});
test('automatic attachment skips incompatible skills and chooses a compatible one',()=>{
 const old=catalog.avery.abilities;catalog.avery.abilities=[{id:'auto-attach',trigger:'on-card-play',triggerScope:'ally',limit:'turn',effects:[{type:'attach',cardTypes:['skill']}]}];
 try{const g=game(),p=g.players[0];rich(p);p.hand=['skill-inferno','skill-frost','site-light'];play(g,2);assert.equal(p.characters[0].skills.at(-1).id,'skill-frost');assert.deepEqual(p.hand,['skill-inferno']);}
 finally{catalog.avery.abilities=old;}
});
test('all seven mana fields survive editor serialization and identity updates from current costs',()=>{
 const db=prepareDatabase(cardDatabase),card=db.cards['001'];card.game.cost=Object.fromEntries(manaElements.map((c,i)=>[c,i+1]));assert(validateDatabase(db));const copy=prepareDatabase(JSON.parse(compactDatabase(db)));assert.deepEqual(copy.cards['001'].game.cost,card.game.cost);assert.equal(manaIdentity(normalizeCard(copy.cards['001'])).length,6);
 copy.cards['001'].game.cost.fire=0;assert(!manaIdentity(normalizeCard(copy.cards['001'])).includes('fire'));
 copy.cards['001'].game.cost.typo=1;assert.throws(()=>validateDatabase(copy),/mana costs/);
});

test('element filters find a multi-element character under each identity',()=>{
 assert(matchingCards([catalog.avery],{affinity:'water'}).includes(catalog.avery));assert(matchingCards([catalog.avery],{affinity:'light'}).includes(catalog.avery));assert.equal(matchingCards([catalog.avery],{affinity:'fire'}).length,0);
});
