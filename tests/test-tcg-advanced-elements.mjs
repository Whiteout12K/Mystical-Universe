import test from 'node:test';import assert from 'node:assert/strict';
import {catalog,deckPresets,cardDatabase,normalizeCard} from '../webpages/apps/tcg/shared/cards.js';
import {createGame,play,attack,defend,stats,damagePreview,endTurn,activateAbility,restoreGame} from '../webpages/apps/tcg/game/engine.js';
import {canAttachSkill} from '../webpages/apps/tcg/shared/mana-identity.js';
import {advancedElementError,subElements} from '../webpages/apps/tcg/shared/advanced-elements.js';
import {attackForecast} from '../webpages/apps/tcg/game/features/action-guidance.js';
import {validateDatabase} from '../webpages/apps/tcg/editor/model.js';
import {inspectDeck} from '../webpages/apps/tcg/game/features/deck-insights.js';
import {newRoom,setParticipant,applyRoomCommand,previewFor,projectGame} from '../workers/tcg-rooms/src/game-room.js';
const rich=p=>p.mana={light:50,water:50,wind:50,shadow:50,earth:50,fire:50,colorless:50};
function fixture(id='skill-light-compression',seat=0){const g=createGame(deckPresets,()=>.4);g.active=seat;const p=g.players[seat],c=p.characters[0];rich(p);p.hand=[id];play(g,0,c.uid);return {g,p,c,s:c.skills.at(-1)};}
const finish=g=>defend(g,g.players[1-g.active].district.uid);
test('all six cards serialize, generate descriptions and preserve legal 40-card presets',()=>{assert(validateDatabase(cardDatabase));for(const d of deckPresets)assert.equal(inspectDeck(d).error,'');for(const id of ['awakening-enlightened','awakening-ice-prince','awakening-lightning-god','skill-light-compression','skill-shadow-ice','skill-mistywood']){assert.equal(advancedElementError(catalog[id]),'');assert.match(catalog[id].text,/Overcharge/);assert.match(catalog[id].text,/Resonance/);assert.equal(normalizeCard(JSON.parse(JSON.stringify(catalog[id].print))).id,id);}});
test('awakening restriction checks exact character, including characters sharing elements',()=>{for(const [id,who]of [['awakening-enlightened','avery'],['awakening-ice-prince','kaden'],['awakening-lightning-god','kiara']])for(const name of ['avery','kaden','kiara','lux'])assert.equal(canAttachSkill(catalog[id],catalog[name]),name===who);});
test('awakening stats apply once and a second copy fails before spending or leaving hand',()=>{const {g,p,c}=fixture('awakening-enlightened');assert.equal(stats(p,c).atk,catalog.avery.atk+1);assert.equal(stats(p,c).def,catalog.avery.def+1);p.hand=['awakening-enlightened'];const before=JSON.stringify(g);assert.throws(()=>play(g,0,c.uid),/already awakened/);assert.equal(JSON.stringify(g),before);});
test('wrong-character awakening fails without changing the game',()=>{const g=createGame(deckPresets,()=>.4),p=g.players[0];rich(p);p.hand=['awakening-ice-prince'];const before=JSON.stringify(g);assert.throws(()=>play(g,0,p.characters[0].uid),/Only attaches/);assert.equal(JSON.stringify(g),before);});
test('Overcharge previews and execution agree, spend the chosen mana, and do not mutate previews',()=>{const {g,p,c,s}=fixture(),before=JSON.stringify(g),plain=attackForecast(g,c.uid,s.uid);const charged=attackForecast(g,c.uid,s.uid,1,{overcharge:true});assert.equal(JSON.stringify(g),before);assert.equal(charged.power,plain.power+2);const mana=p.mana.light;attack(g,c.uid,s.uid,{overcharge:true,payment:{light:1,colorless:1}});assert.equal(g.pending.power,charged.power);assert.equal(p.mana.light,mana-1);assert.equal(damagePreview(g,g.players[1].district),charged.rows.find(r=>r.uid===g.players[1].district.uid).damage);});
test('invalid, unsupported and unaffordable Overcharge fail atomically',()=>{for(const options of [{overcharge:3},{overcharge:true,payment:{water:2}}]){const {g,p,c,s}=fixture(),before=JSON.stringify(g);assert.throws(()=>attack(g,c.uid,s.uid,options));assert.equal(JSON.stringify(g),before);}const {g,p,c,s}=fixture();p.mana={};const before=JSON.stringify(g);assert.throws(()=>attack(g,c.uid,s.uid,{overcharge:true}),/mana/);assert.equal(JSON.stringify(g),before);});
test('resonance needs the preceding element, triggers once this turn and resets next turn',()=>{const {g,p,c,s}=fixture();p.elementSequence={turn:g.turn,last:'fire',resonated:false};const normal=attackForecast({...g,players:structuredClone(g.players)},c.uid,s.uid).power;attack(g,c.uid,s.uid);assert.equal(g.pending.power,normal);assert(p.elementSequence.resonated);finish(g);c.rested=false;c.attacked=false;p.elementSequence.last='fire';attack(g,c.uid,s.uid);assert.equal(g.pending.power,normal-1);finish(g);endTurn(g);endTurn(g);assert.notEqual(p.elementSequence.turn,g.turn);});
test('sub-elements require their printed status reaction while Plant retains healing',()=>{for(const [id,status,required]of [['awakening-ice-prince','ice','charged'],['awakening-lightning-god','lightning','frozen']]){let {g,p,c}=fixture('skill-shadow-ice',1);if(status==='lightning'){p.hand=['kiara'];play(g,0);c=p.characters.at(-1);}p.hand=[id];play(g,0,c.uid);const skill=c.skills.at(-1),target=g.players[1-g.active].district;target.statuses=[{id:required,amount:1,turns:2}];attack(g,c.uid,skill.uid);defend(g,target.uid);assert(target.statuses.some(s=>s.id===status));}assert.equal(subElements.plant.parent,'earth');assert.match(catalog['skill-mistywood'].text,/restore 1 HP/);assert.match(advancedElementError({affinity:'water',subElement:'lightning'}),/Sub-element Reactions/);});

function room(){let r=newRoom('ABCD23',['guest:a']);r=setParticipant(r,['guest:b']).room;for(const seat of [0,1])r=applyRoomCommand(r,seat,{id:'c'+seat,revision:r.revision,action:{kind:'configure',name:'QA',deck:deckPresets[seat]}}).room;for(const seat of [0,1])r=applyRoomCommand(r,seat,{id:'r'+seat,revision:r.revision,action:{kind:'ready',ready:true}}).room;r.game.active=0;return r;}
test('online authority carries Overcharge through forecasts and commands, rejecting forged choices',()=>{let r=room(),p=r.game.players[0],c=p.characters[0];rich(p);p.hand=['skill-light-compression'];play(r.game,0,c.uid);const s=c.skills.at(-1),a={kind:'attack',uid:c.uid,attackId:s.uid,targetCount:1,overcharge:true,payment:{light:1,colorless:1}};const forecast=previewFor(r,0,a),before=JSON.stringify(r);assert.throws(()=>applyRoomCommand(r,0,{id:'bad',revision:r.revision,action:{...a,payment:{water:2}}}));assert.equal(JSON.stringify(r),before);r=applyRoomCommand(r,0,{id:'good',revision:r.revision,action:a}).room;assert.equal(r.game.pending.power,forecast.power);assert(projectGame(r.game,1).players[0].hand.every(x=>x===null));});

test('True Light grants a printed post-hit buff rather than hidden forecast damage',()=>{const {g,p,c,s}=fixture('awakening-enlightened'),target=g.players[1].district;attack(g,c.uid,s.uid);const before=damagePreview(g,target);target.statuses=[{id:'burn',amount:1,turns:2}];assert.equal(damagePreview(g,target),before);const hp=target.hp;defend(g,target.uid);assert.equal(hp-target.hp,before);assert(c.statuses.some(s=>s.id==='true-light'));});

test('two different characters can form a Water to Light resonance through actual attacks',()=>{const {g,p,c,s}=fixture('awakening-enlightened');p.hand=['river','skill-frost'];play(g,0);const river=p.characters.at(-1);play(g,0,river.uid);attack(g,river.uid,river.skills[0].uid);finish(g);const base=stats(p,c).atk+catalog[s.id].bonus;attack(g,c.uid,s.uid);assert.equal(g.pending.power,base+2);assert(p.elementSequence.resonated);});
test('awakening bonuses leave with the attachment but saved games remember the spent awakening',()=>{const {g,p,c}=fixture('awakening-enlightened');c.skills=[];assert.equal(stats(p,c).atk,catalog.avery.atk);const saved=restoreGame(g),owner=saved.players[0];owner.hand=['awakening-enlightened'];const before=JSON.stringify(saved);assert.throws(()=>play(saved,0,owner.characters[0].uid),/already awakened/);assert.equal(JSON.stringify(saved),before);});

test('Overcharge belongs only to the selected attack, never to every attack on its character',()=>{
 const {g,p,c}=fixture('awakening-enlightened');p.hand=['skill-frost'];play(g,0,c.uid);
 const ordinary=c.skills.at(-1),before=JSON.stringify(g);
 assert.throws(()=>attack(g,c.uid,ordinary.uid,{overcharge:true}),/cannot Overcharge/);
 assert.equal(JSON.stringify(g),before);
 assert.throws(()=>attackForecast(g,c.uid,ordinary.uid,1,{overcharge:true}),/cannot Overcharge/);
 assert.equal(JSON.stringify(g),before);
 attack(g,c.uid,ordinary.uid);assert(g.pending);
});
test('every Overcharge card explicitly prints its extra cost and damage bonus',()=>{
 for(const d of Object.values(catalog))if(d.overcharge){
  const printed=d.print.additional.map(row=>row.text).join(' ');
  assert.match(printed,/Overcharge:/,d.name);
  assert(printed.includes('+'+d.overcharge.bonus+' damage'),d.name);
  for(const [element,amount]of Object.entries(d.overcharge.cost))assert(printed.includes(amount+' ['+element[0].toUpperCase()+element.slice(1)+']'),d.name);
 }
});
test('online commands and previews reject Overcharge on a card without the printed mechanic',()=>{
 const r=room(),p=r.game.players[0],c=p.characters[0];rich(p);p.hand=['skill-frost'];play(r.game,0,c.uid);
 const a={kind:'attack',uid:c.uid,attackId:c.skills.at(-1).uid,targetCount:1,overcharge:true},before=JSON.stringify(r);
 assert.throws(()=>previewFor(r,0,a),/cannot Overcharge/);
 assert.throws(()=>applyRoomCommand(r,0,{id:'unsupported-overcharge',revision:r.revision,action:a}),/cannot Overcharge/);
 assert.equal(JSON.stringify(r),before);
});
