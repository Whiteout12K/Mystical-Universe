import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {skillSourceIds,skillSourcePath,mergeSkillSources} from '../assets/js/character-skill-sources.js';
import {characterSkillDefinitions} from '../assets/js/site-enhancements/character-build-model.js';
const roster=JSON.parse(readFileSync('images/mlg-assets/data-character.json','utf8'));
const base=JSON.parse(readFileSync('images/mlg-assets/Characters/C1/c1.json','utf8'));
const own=JSON.parse(readFileSync('images/mlg-assets/Characters/C1B/c1b.json','utf8'));
test('Caela has a separate compact file with only her authored skills',()=>{
 assert.deepEqual(skillSourceIds(roster,'c1b'),['c1','c1b']);
 assert.equal(skillSourcePath(roster,'c1b'),'/images/mlg-assets/Characters/C1B/c1b.json');
 assert.deepEqual(Object.keys(own),['S1b','Alter','Alter-Dupes']);
 for(const key of ['B1','S1','S2','U1','T2'])assert(!Object.hasOwn(own,key));
});
test('shared skill edits resolve automatically without inheriting Original Star Levels',()=>{
 const sources={c1:structuredClone(base),c1b:own};sources.c1.B1.name='Renamed Shared Skill';
 const resolved=characterSkillDefinitions(mergeSkillSources(roster,sources,'c1b'),roster.c1b);
 assert.equal(resolved.B1.name,'Renamed Shared Skill');assert.equal(resolved.S1b.name,'Scattering Rays');
 assert(resolved['Alter-Dupes']);assert(!resolved.Dupes);assert(!mergeSkillSources(roster,sources,'c1').S1b);
});
test('legacy forms still share their original source without unnecessary requests',()=>{
 const legacy={c1:{skills_path:'/C1'},c1b:{base_character:'c1'}};
 assert.deepEqual(skillSourceIds(legacy,'c1b'),['c1']);assert.equal(skillSourcePath(legacy,'c1'),'/C1/c1.json');
});
