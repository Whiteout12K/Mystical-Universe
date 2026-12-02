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

test('new equipment paragraphs default to 7px and retain spacing through reorder and duplication',async()=>{
 const {editEquipmentParagraphs}=await import('../assets/js/equipment-editor-model.js');
 const section={title:'Passives',paragraphs:['Existing']};
 editEquipmentParagraphs(section,'paragraphs',0,'add');
 assert.deepEqual(section.paragraphs_styles,[{},{paddingTop:7}]);
 section.paragraphs[1]='New';editEquipmentParagraphs(section,'paragraphs',1,-1);
 assert.equal(section.paragraphs[0],'New');assert.equal(section.paragraphs_styles[0].paddingTop,7);
 editEquipmentParagraphs(section,'paragraphs',0,'duplicate');
 assert.equal(section.paragraphs_styles[1].paddingTop,7);
 editEquipmentParagraphs(section,'paragraphs',0,'remove');assert.equal(section.paragraphs.length,section.paragraphs_styles.length);
 const item={id:99,type:'Weapon',name:'Test',reference_sections:[section]};
 assert.doesNotThrow(()=>serializeEquipment({w99:item},'weapons'));
 const bonus={description:[]};editEquipmentParagraphs(bonus,'description',0,'add');assert.deepEqual(bonus.description_styles,[{paddingTop:7}]);
});
