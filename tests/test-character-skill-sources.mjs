import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {skillSourceIds,skillSourcePath,mergeSkillSources} from '../assets/js/character-skill-sources.js';
import {characterSkillDefinitions} from '../assets/js/site-enhancements/character-build-model.js';
const roster=JSON.parse(readFileSync('images/mlg-assets/data-character.json','utf8'));
test('Caela resolves her base and authored source files separately',()=>{
 const sources=skillSourceIds(roster,'c1b');
 assert.deepEqual(sources.slice(0,2),['c1','c1b']);
 assert.equal(new Set(sources).size,sources.length);
 // Extra referenced characters are valid when the authored kit borrows skills.
 assert.equal(skillSourcePath(roster,'c1b'),'/images/mlg-assets/Characters/C1/c1b.json');
});
test('shared skill edits resolve automatically without inheriting Original Star Levels',()=>{
 // Test inheritance behavior independently of editable character names and skill
 // lists. Removing or renaming an authored skill is valid content editing.
 const sources={c1:{B1:{name:'Renamed Shared Skill'},Dupes:{name:'Original Stars'}},c1b:{S1b:{name:'Alter Special'},'Alter-Dupes':{name:'Alter Stars'}}};
 const forms={c1:{},c1b:{base_character:'c1',skill_file:'/alter.json',skills:['B1','S1b','Alter-Dupes']}};
 const resolved=characterSkillDefinitions(mergeSkillSources(forms,sources,'c1b'),forms.c1b);
 assert.equal(resolved.B1.name,'Renamed Shared Skill');assert.equal(resolved.S1b.name,'Alter Special');
 assert(resolved['Alter-Dupes']);assert(!resolved.Dupes);assert(!mergeSkillSources(roster,sources,'c1').S1b);
});
test('legacy forms still share their original source without unnecessary requests',()=>{
 const legacy={c1:{skills_path:'/C1'},c1b:{base_character:'c1'}};
 assert.deepEqual(skillSourceIds(legacy,'c1b'),['c1']);assert.equal(skillSourcePath(legacy,'c1'),'/C1/c1.json');
});

test('new alter forms default to the numbered character folder',()=>{
 assert.equal(skillSourcePath({},'c22b'),'/images/mlg-assets/Characters/C22/c22b.json');
 assert.equal(skillSourcePath({},'c22'),'/images/mlg-assets/Characters/C22/c22.json');
});

test('qualified references fetch source files and do not overwrite the receiving kit',()=>{
 const roster={c1:{name:'Receiver',skills:['B1','c20.B1','c20.S2']},c20:{name:'Lux',skills:['B1','S2']}};
 const sources={c1:{B1:{name:'Own basic'}},c20:{B1:{name:'Borrowed basic'},S2:{name:'Borrowed special'},U1:{name:'Not listed'}}};
 assert.deepEqual(skillSourceIds(roster,'c1'),['c1','c20']);
 const skills=characterSkillDefinitions(mergeSkillSources(roster,sources,'c1'),roster.c1);
 assert.equal(skills.B1.name,'Own basic');assert.equal(skills['c20.B1'].name,'Borrowed basic');
 assert.equal(skills['c20.B1'].skill_source.name,'Lux');assert.equal(skills['c20.B1'].skill_source.skill_id,'B1');
 assert(!skills.S2);assert(!skills.U1);assert(!sources.c20.B1.skill_source);
 sources.c20.B1.name='Renamed';roster.c20.name='New name';
 const updated=mergeSkillSources(roster,sources,'c1');assert.equal(updated['c20.B1'].name,'Renamed');assert.equal(updated['c20.B1'].skill_source.name,'New name');
});
test('form overrides can reference other characters and source cycles remain bounded',()=>{
 const roster={c1:{skills:['B1','c20.S1']},c1b:{base_character:'c1',skill_overrides:{B1:'c20.B1'}},c20:{skills:['B1','c1.S1']}};
 assert.deepEqual(skillSourceIds(roster,'c1b'),['c1','c20']);
 const data=mergeSkillSources(roster,{c20:{B1:{name:'Shared'}},c1:{}},'c1b');
 assert.equal(data['c20.B1'].name,'Shared');
});

test('explicit character and variant overrides retain qualified definitions',()=>{
 const roster={c1:{id:1,skills:['B1'],skill_overrides:{B1:'c20.B1'},skill_variants:[{skill_overrides:{B1:'c20.B2'}}]},c20:{name:'Source'}};
 const definitions=characterSkillDefinitions(mergeSkillSources(roster,{c1:{B1:{}},c20:{B1:{name:'First'},B2:{name:'Second'}}},'c1'),roster.c1);
 assert.equal(definitions['c20.B1'].name,'First');assert.equal(definitions['c20.B2'].name,'Second');
});

test('inherited skills form one group after local skills and Dupes',async()=>{
 const {groupInheritedSkills}=await import('../assets/js/character-skill-sources.js');
 assert.deepEqual(groupInheritedSkills(['c20.B1','B1','c2.S1','Dupes','S1','c20.B1']),['B1','S1','Dupes','c20.B1','c2.S1']);
});
test('team abilities include equipped inherited skills together after Dupes',async()=>{
 const {abilitySkillKeys}=await import('../assets/js/site-enhancements/character-build-model.js');
 const definitions={T1:{},Dupes:{},'c20.B1':{},'c2.S1':{},'c20.T1':{},'c2.U1':{}};
 const character={skills:Object.keys(definitions)};
 assert.deepEqual(abilitySkillKeys(character,definitions,{basic:['c20.B1'],special:['c2.S1'],technical:['c20.T1']}),['Dupes','c20.B1','c2.S1','c20.T1']);
 assert.deepEqual(abilitySkillKeys(character,definitions,{basic:['c20.B1'],technical:['T1']}),['T1','Dupes','c20.B1']);
});
