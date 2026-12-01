import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {skillSourceIds,skillSourcePath,mergeSkillSources} from '../assets/js/character-skill-sources.js';
import {characterSkillDefinitions} from '../assets/js/site-enhancements/character-build-model.js';
const roster=JSON.parse(readFileSync('images/mlg-assets/data-character.json','utf8'));
test('Caela resolves her base and authored source files separately',()=>{
 assert.deepEqual(skillSourceIds(roster,'c1b'),['c1','c1b']);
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
