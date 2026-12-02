import test from 'node:test';
import assert from 'node:assert/strict';
import {accountSkillAvailability,restrictAccountPlan} from '../assets/js/site-enhancements/account-skill-access.js';
import {availableSkills,normalizeLoadout} from '../assets/js/site-enhancements/character-build-model.js';
import {mergeSkillSources} from '../assets/js/character-skill-sources.js';
const roster={c1:{id:1,name:'Receiver',skills:['B1','c20.B1','c20.S2','c20.T1']},c20:{id:20,name:'Source'}};
const definitions=mergeSkillSources(roster,{c1:{B1:{name:'Own'}},c20:{B1:{name:'Shared'},S2:{name:'Special'},T1:{name:'Technical'}}},'c1');
const account=()=>({c_owned:Array.from({length:20},(_,i)=>i===0||i===19?1:0),c_skill1_owned:Array.from({length:20},()=>[0]),c_skill2_owned:Array.from({length:20},()=>[0,0]),c_skill4_owned:Array.from({length:20},()=>[0])});
test('qualified skills keep full IDs in their groups and survive loadout normalization',()=>{
 assert.deepEqual(availableSkills(roster.c1,definitions,'B'),['B1','c20.B1']);
 assert.deepEqual(normalizeLoadout({basic:['c20.B1'],special:['c20.S2'],technical:['c20.T1']},roster.c1,definitions).basic,['c20.B1']);
 assert.deepEqual(availableSkills({...roster.c1,skills:['c99.B1']},definitions,'B'),[]);
});
test('borrowing checks the source skill ownership, not a matching receiving-character slot',()=>{
 const data=account();data.c_skill1_owned[0][0]=1;
 assert.deepEqual(accountSkillAvailability(data,roster,'c1',definitions).basic,['B1']);
 data.c_skill1_owned[19][0]=1;data.c_skill2_owned[19][1]=1;
 assert.deepEqual(accountSkillAvailability(data,roster,'c1',definitions).basic,['B1','c20.B1']);
 assert.deepEqual(accountSkillAvailability(data,roster,'c1',definitions).special,['c20.S2']);
 data.c_owned[19]=0;assert.deepEqual(accountSkillAvailability(data,roster,'c1',definitions).basic,['B1']);
 data.c_owned[0]=0;assert.deepEqual(accountSkillAvailability(data,roster,'c1',definitions).basic,[]);
});
test('unowned borrowed skills are cleared from saved selections, forms, and Resonance',()=>{
 const plan={loadouts:{c1:{basic:['c20.B1'],special:['c20.S2',''],technical:['c20.T1']}},forms:{c1:{loadout:{basic:['c20.B1']}}},resonance:{id:'c1',skill:'c20.T1'}};
 const data=account(),locked=restrictAccountPlan(plan,data,roster,{c1:definitions});
 assert.deepEqual(locked.loadouts.c1.basic,['']);assert.equal(locked.resonance,null);assert.deepEqual(locked.forms.c1.loadout.basic,['']);
 assert.equal(plan.loadouts.c1.basic[0],'c20.B1');
 data.c_skill1_owned[19][0]=1;data.c_skill4_owned[19][0]=1;
 const unlocked=restrictAccountPlan(plan,data,roster,{c1:definitions});assert.deepEqual(unlocked.loadouts.c1.basic,['c20.B1']);assert.deepEqual(unlocked.resonance,plan.resonance);
});
