import test from 'node:test';import assert from 'node:assert/strict';
import {catalog,deckPresets,cardDatabase} from '../webpages/apps/tcg/shared/cards.js';
import {createGame,play,activateAbility,abilityChoices,abilityState,attack,defend,stats,definition,damagePreview,endTurn,equip} from '../webpages/apps/tcg/game/engine.js';
import {addModifier,shieldValue} from '../webpages/apps/tcg/shared/modifiers.js';
import {elementTakenBonus} from '../webpages/apps/tcg/shared/element-effects.js';
import {validateDatabase} from '../webpages/apps/tcg/editor/model.js';
import {aiDefender,chooseAIAction} from '../webpages/apps/tcg/game/ai.js';
import {choiceVariants} from '../webpages/apps/tcg/game/ai-choices.js';
import {cleanPublicUnit} from '../workers/tcg-rooms/src/game-room.js';
const rich=p=>p.mana={water:40,wind:40,light:40,fire:40,shadow:40,colorless:40};
function fixture(){const g=createGame(deckPresets.slice(0,2),()=>.4);g.players.forEach(rich);return g;}
function cast(g,id,target){const p=g.players[g.active];p.hand.push(id);play(g,p.hand.length-1,target);return [...p.characters,...p.locations,...p.spells||[]].find(c=>c.id===id);}
function guard(g){const site=cast(g,'site-mirror');activateAbility(g,site.uid,'reflections');return g.players[g.active].characters.find(c=>c.minion);}
test('expanded card data validates and both decks retain their count and copy rules',()=>{assert(validateDatabase(cardDatabase));for(const d of deckPresets){assert.equal(d.deck.length,39);assert(Math.max(...Object.values(d.deck.reduce((a,id)=>(a[id]=(a[id]||0)+1,a),{})))<=2);}assert(deckPresets[1].deck.includes('raymond'));});
test('repeatable unrest pays HP, mana and a discarded card every time; failed costs are atomic',()=>{const g=fixture(),p=g.players[0],c=p.characters[0];cast(g,'skill-radiance',c.uid);const s=c.skills.at(-1);p.hand=['skill-inferno','skill-dawnfire'];c.rested=true;c.attacked=true;c.hp=2;const before=JSON.stringify(g);assert.throws(()=>activateAbility(g,s.uid,'renewed-purpose',{choices:{'discard:0':'0'}}),/HP|eligible/);assert.equal(JSON.stringify(g),before);c.hp=8;const light=p.mana.light;for(let i=0;i<2;i++){c.rested=true;c.attacked=true;activateAbility(g,s.uid,'renewed-purpose',{choices:{'discard:0':'0'}});assert(!c.rested&&!c.attacked);}assert.equal(c.hp,4);assert.equal(p.hand.length,0);assert.equal(p.mana.light,light-2);c.rested=true;assert.throws(()=>activateAbility(g,s.uid,'renewed-purpose',{choices:{'discard:0':'0'}}));});
test('construct sacrifice creates mana and cannot spend the chosen effect recipient',()=>{const g=fixture(),p=g.players[0],c=guard(g);const mirror=p.locations.at(-1),before=JSON.stringify(g);assert.throws(()=>activateAbility(g,mirror.uid,'mirror-recast',{targetUid:c.uid,choices:{'cost:0:0':c.uid}}),/recipient/);assert.equal(JSON.stringify(g),before);endTurn(g);endTurn(g);rich(p);const site=cast(g,'site-reclamation'),water=p.mana.water,wind=p.mana.wind;activateAbility(g,site.uid,'scrap-tide',{choices:{'cost:0:0':c.uid}});assert(!p.characters.includes(c));assert.equal(p.mana.water,water+2);assert.equal(p.mana.wind,wind+1);});

test('the academy turn-start combat bonus applies permanently to allied characters at its INT threshold',()=>{
 const g=fixture(),p=g.players[0],leader=p.characters[0];
 const allyId=deckPresets[0].deck.find(id=>id!==leader.id&&catalog[id].type==='character');
 cast(g,allyId);
 const graduation=definition(p.district).abilities.find(a=>a.trigger==='turn-start'&&a.effects.some(e=>e.type==='buff'));
 const {atk,def}=graduation.effects[0].stats,threshold=graduation.condition.all[0].right;
 const total=p.characters.reduce((sum,card)=>sum+stats(p,card).int,0);
 addModifier(leader,{kind:'stats',stats:{int:threshold-total-1}},0,'permanent');
 const bonuses=card=>card.modifiers.filter(m=>m.stats?.atk===atk&&m.stats?.def===def);
 endTurn(g);endTurn(g);
 assert(p.characters.every(card=>!bonuses(card).length));
 addModifier(leader,{kind:'stats',stats:{int:1}},0,'permanent');
 endTurn(g);endTurn(g);
 assert(p.characters.every(card=>bonuses(card).length===1&&bonuses(card)[0].expires==='never'));
 assert.deepEqual(bonuses(p.district),[]);
 assert(g.players[1].characters.every(card=>!bonuses(card).length));
});

test('the offensive district ability checks INT, consumes a construct and expires at turn end',()=>{
 const g=fixture(),opponent=g.players[0],p=g.players[1],leader=p.characters[0],district=p.district;
 endTurn(g);rich(p);
 const body=guard(g);
 const ability=definition(district).abilities.find(a=>a.effects.some(e=>e.type==='element-vulnerable'));
 const [attackBoost,weakness]=ability.effects;
 const total=p.characters.reduce((sum,card)=>sum+stats(p,card).int,0);
 addModifier(leader,{kind:'stats',stats:{int:ability.condition.right-total-1}},1,'permanent');
 assert.equal(abilityState(g,district,ability).enabled,false);
 addModifier(leader,{kind:'stats',stats:{int:1}},1,'permanent');
 assert.equal(abilityState(g,district,ability).enabled,true);
 const [cost]=abilityChoices(g,district.uid,ability),atk=stats(p,leader).atk;
 assert.deepEqual(cost.options.map(([uid])=>uid),[body.uid]);
 activateAbility(g,district.uid,ability.id,{choices:{[cost.key]:body.uid}});
 assert(!p.characters.includes(body));
 assert.equal(stats(p,leader).atk,atk+attackBoost.stats.atk);
 assert.equal(elementTakenBonus(opponent.characters[0],weakness.affinity),weakness.amount);
 assert.equal(elementTakenBonus(opponent.district,weakness.affinity),0);
 assert.match(abilityState(g,district,ability).reason,/already been used/);
 endTurn(g);
 assert.equal(stats(p,leader).atk,atk);
 assert.equal(elementTakenBonus(opponent.characters[0],weakness.affinity),0);
});

test('AI cost choices prefer constructs over a low-health leader',()=>{const g=fixture(),p=g.players[0],c=guard(g),leader=p.characters[0];leader.hp=1;const [choice]=choiceVariants([{key:'cost:0:0',label:'Cost · hp',options:[[leader.uid,'Leader'],[c.uid,'Guard']]}],p);assert.equal(choice['cost:0:0'],c.uid);});
test('Tactician takes a visible winning attack instead of preparing another resource',()=>{const g=createGame([{leader:'pyrus',district:'regnum'},{leader:'kaden',district:'agency'}],()=>.4);const p=g.players[0];p.hand=[];p.mana={};p.characters[0].tempAtk=20;g.players[1].characters[0].hp=1;g.players[1].district.hp=1;assert.equal(chooseAIAction(g,{difficulty:'tactician'}).kind,'attack');});

test('defense spends a low-value location before a fully invested character or critical card',()=>{const g=createGame([{leader:'pyrus',district:'regnum'},{leader:'kaden',district:'agency'}],()=>.4);g.players.forEach(rich);g.active=1;const p=g.players[1],lucy=cast(g,'lucy'),site=cast(g,'site-water');p.hand.push('weapon-staff');play(g,p.hand.length-1);equip(g,p.armory.at(-1).uid,lucy.uid);cast(g,'skill-gale',lucy.uid);p.characters[0].hp=1;p.district.hp=1;g.active=0;const c=g.players[0].characters[0];c.tempAtk=30;attack(g,c.uid,'card:'+catalog.pyrus.attacks[0].id);assert.equal(aiDefender(g).uid,site.uid);});
test('Tactician public reply planning does not read opposing hand or deck identities',()=>{const g=fixture(),before=structuredClone(g),a=chooseAIAction(g,{difficulty:'tactician'});assert.deepEqual(g,before);g.players[1].hand=g.players[1].hand.map(()=> 'mage-soul-sever');g.players[1].deck=g.players[1].deck.map(()=> 'skill-gale');const b=chooseAIAction(g,{difficulty:'tactician'});const pick=x=>[x.kind,x.uid,x.index,x.targetUid,x.abilityId,x.attackId,x.options?.choices];assert.deepEqual(pick(a),pick(b));});
test('Lucis heal reaction resolves once and cannot recurse into a free heal chain',()=>{const g=fixture(),p=g.players[0],river=cast(g,'river'),c=p.characters[0];p.hand.push('weapon-lucis');play(g,p.hand.length-1);equip(g,p.armory.at(-1).uid,c.uid);c.hp=5;activateAbility(g,river.uid,'purifying-flow',{targetUid:c.uid});assert.equal(c.hp,8);assert.equal(shieldValue(c),4);assert(!g.log.some(e=>e.message.includes('128-event')));activateAbility(g,river.uid,'purifying-flow',{targetUid:c.uid});assert.equal(c.hp,10);assert.equal(shieldValue(c),5);});
