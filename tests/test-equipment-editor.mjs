import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {equipmentEditors,validateEquipment,serializeEquipment,newEquipment} from '../assets/js/equipment-editor-model.js';
import {safeSkillSource,skillPath} from '../functions/_skill-edits.js';
for(const [kind,config]of Object.entries(equipmentEditors)){
 const raw=readFileSync('images/mlg-assets/'+config.file,'utf8'),data=JSON.parse(raw),id=Object.keys(data)[0];
 test(kind+' preserves exact untouched source and every field on edits',()=>{
  assert.equal(serializeEquipment(data,kind,raw),raw);
  const next=structuredClone(data);next[id].name='Changed';assert.deepEqual(JSON.parse(serializeEquipment(next,kind,raw)),next);
  const source=serializeEquipment(next,kind,raw);assert.match(source,/"rarities": \[/);assert.match(source,/"stat_change_by_level": \{"main_stat_formula": /);
 });
 test(kind+' creates matching IDs without importing another item’s descriptions or images',()=>{
  const item=newEquipment(kind,config.prefix+'99',data[id]);assert.equal(item[kind==='artifacts'?'artifact_id':'id'],99);assert.deepEqual(item.reference_sections,[]);assert.doesNotThrow(()=>validateEquipment({[config.prefix+'99']:item},kind));assert.equal(data[id].name,JSON.parse(raw)[id].name);
 });
 test(kind+' supports the existing publication queue and refuses mismatched IDs',()=>{
  const path='/images/mlg-assets/'+config.file;assert.equal(skillPath(path),path);assert.equal(safeSkillSource(raw,path),raw);
  const next=structuredClone(data);next[id][kind==='artifacts'?'artifact_id':'id']=999;assert.throws(()=>safeSkillSource(JSON.stringify(next),path));
 });
}
