import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog,deckPresets,cardDatabase} from '../webpages/apps/tcg/shared/cards.js';
import {configureStatuses,statusCodex,statusIdFromName} from '../webpages/apps/tcg/shared/status-codex.js';
import {effectDirectory} from '../webpages/apps/tcg/shared/effect-directory.js';
import {createGame,activateAbility,stats,endTurn} from '../webpages/apps/tcg/game/engine.js';

const fixtureId='effect-lifecycle-fixture',statusId='effect-lifecycle-ready';
const makeAbility=(id,effects,extra={})=>({id,trigger:'activated',target:'self',limit:'none',effects,...extra});
const apply=makeAbility('apply',[{type:'status',id:statusId,amount:2,turns:2}],{target:'character'});
const rest=makeAbility('rest',[{type:'mana',amounts:{colorless:1}}],{exhaust:true});
function fixture(run){
 catalog[fixtureId]={id:fixtureId,name:'Effect lifecycle fixture',type:'character',affinity:'light',hp:100,atk:2,def:1,int:1,abilities:[apply,rest],attacks:[]};
 configureStatuses({...cardDatabase.statusDefinitions,[statusId]:{name:'Lifecycle Ready',description:'A fixture with stat changes and a shared ready limit.',kind:'buff',stats:{atk:1,def:1},abilities:[{id:'ready',trigger:'on-rest',onApply:true,resting:'only',limit:'turn',target:'self',effects:[{type:'ready'}]}]}});
 const g=createGame(deckPresets.slice(0,2),()=>0.5),p=g.players[0],host=p.characters[0];host.id=fixtureId;host.hp=100;
 const unit=(uid)=>({...structuredClone(host),uid,leader:false,statuses:[],abilityUses:{}});
 try{return run(g,host,unit);}finally{delete catalog[fixtureId];configureStatuses(cardDatabase.statusDefinitions);}
}
test('status application and resting share a per-recipient use limit, stats and expiry',()=>fixture((g,host,unit)=>{
 const ally=unit('lifecycle-ally');g.players[0].characters.push(ally);ally.rested=true;ally.attacked=true;
 const before=stats(g.players[0],ally);
 activateAbility(g,host.uid,'apply',{targetUid:ally.uid});
 assert.equal(ally.rested,false);assert.equal(ally.attacked,false);
 assert.equal(stats(g.players[0],ally).atk,before.atk+2);assert.equal(stats(g.players[0],ally).def,before.def+2);
 activateAbility(g,ally.uid,'rest');assert.equal(ally.rested,true,'application already used this recipient’s ready');
 activateAbility(g,host.uid,'apply',{targetUid:ally.uid});assert.equal(ally.rested,true,'refresh cannot reset the use limit');
 activateAbility(g,host.uid,'apply',{targetUid:host.uid});
 activateAbility(g,host.uid,'rest');assert.equal(host.rested,false,'an active card does not waste its ready when gaining the effect');
 activateAbility(g,host.uid,'rest');assert.equal(host.rested,true,'second rest stays rested');
 assert.equal(ally.rested,true,'another card’s trigger cannot ready this one');
 endTurn(g);endTurn(g);activateAbility(g,ally.uid,'rest');assert.equal(ally.rested,false,'next turn has its own allowance');
 for(let i=0;i<4;i++)endTurn(g);
 assert(!ally.statuses.some(s=>s.id===statusId));assert.equal(stats(g.players[0],ally).atk,before.atk);
 assert(!g.log.some(r=>r.kind==='Rule'&&/could not resolve/.test(r.message)));
}));
test('a status given to an opponent runs for its holder and their side, including event-target steps',()=>fixture((g,host,unit)=>{
 const opponent=unit('lifecycle-opponent');g.players[1].characters.push(opponent);opponent.rested=true;
 activateAbility(g,host.uid,'apply',{targetUid:opponent.uid});assert.equal(opponent.rested,false);
 statusCodex[statusId].abilities=[{id:'healed',trigger:'on-heal',triggerScope:'ally',target:'self',limit:'none',effects:[{type:'shield',amount:3,target:'event-target'}]}];
 catalog[fixtureId].abilities.push(makeAbility('heal',[{type:'heal',amount:1}],{target:'character'}));const healed=unit('other-opponent');g.players[1].characters.push(healed);healed.hp=90;
 activateAbility(g,host.uid,'heal',{targetUid:healed.uid});
 assert(!opponent.modifiers.some(m=>m.kind==='shield'),'event-target overrides the status holder');
 assert(healed.modifiers.some(m=>m.kind==='shield'&&m.amount===3&&m.owner===1));
 assert(!host.modifiers.some(m=>m.kind==='shield'));
 assert(!g.log.some(r=>/could not resolve/.test(r.message)));
}));
test('the effect directory contains every non-mana bracket, reactions and construct abilities without inventing rules',()=>{
 const cards={...cardDatabase.cards,fixture:{name:'Directory fixture',additional:[{text:'[Unconfigured Fixture] and [Nested Reaction]'}],game:{abilities:[{id:'construct',trigger:'activated',effects:[{type:'summon-minions',abilities:[{id:'nested',trigger:'on-element-hit',elementReaction:{kind:'custom',name:'Nested Reaction'},effects:[]}]}]}]}}};
 const directory=effectDirectory(cards),entry=directory.find(d=>d.name==='Nested Reaction');
 assert(entry.reactions.some(r=>r.cardId==='fixture'&&r.abilityId==='construct'));
 assert.equal(directory.find(d=>d.name==='Unconfigured Fixture').kind,'wording');
 const elements=new Set(['light','shadow','water','wind','earth','fire','colorless']);
 for(const c of Object.values(cards))for(const row of c.additional||[])for(const [,name]of (row.text||'').matchAll(/\[([^\]]+)\]/g))if(!elements.has(name.toLowerCase()))assert(directory.some(e=>e.name.toLowerCase()===name.toLowerCase()),name);
});
test('effect name lookup follows renames and deletions without retaining stale aliases',()=>{
 try{
  configureStatuses({...cardDatabase.statusDefinitions,[statusId]:{name:'First Fixture',description:'Test',kind:'neutral'}});assert.equal(statusIdFromName('First Fixture'),statusId);
  configureStatuses({...cardDatabase.statusDefinitions,[statusId]:{name:'Second Fixture',description:'Test',kind:'neutral'}});assert.equal(statusIdFromName('First Fixture'),'');assert.equal(statusIdFromName('Second Fixture'),statusId);
  configureStatuses(cardDatabase.statusDefinitions);assert.equal(statusIdFromName('Second Fixture'),'');
 }finally{configureStatuses(cardDatabase.statusDefinitions);}
});
