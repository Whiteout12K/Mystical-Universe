import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateEffects,serializeEffects,newEffect,effectImage,editEffectDescriptions} from '../assets/js/effect-editor-model.js';
import {safeSkillSource,skillPath} from '../functions/_skill-edits.js';
const raw=readFileSync('images/mlg-assets/data-effects.json','utf8'),data=JSON.parse(raw);
test('untouched effect JSON keeps its exact original formatting',()=>{assert.equal(serializeEffects(validateEffects(data),raw),raw);});
test('editing descriptions preserves existing fields, ordering, and nested metadata',()=>{const edited=structuredClone(data);const id=Object.keys(edited)[0];edited[id].description='Updated';const parsed=JSON.parse(serializeEffects(edited,raw));assert.deepEqual(parsed,edited);assert.deepEqual(Object.keys(parsed[id]),Object.keys(data[id]));});
test('new effects use the existing record shape and class-based SVG path',()=>{const value=newEffect('new-effect');assert.equal(value.icon,effectImage(value.class));assert.deepEqual(Object.keys(value),['name','class','icon','type','description','stat_modifiers','description_style']);assert.doesNotThrow(()=>validateEffects({'new-effect':value}));});
test('online effects saves preserve formatting and reject unsafe icon paths',()=>{assert.equal(skillPath('/images/mlg-assets/data-effects.json'),'/images/mlg-assets/data-effects.json');assert.equal(safeSkillSource(raw,'/images/mlg-assets/data-effects.json'),raw);const effect=newEffect('test');effect.icon='javascript:alert(1)';assert.throws(()=>safeSkillSource(JSON.stringify({test:effect}),'/images/mlg-assets/data-effects.json'));});

test('effect paragraph actions keep text and styles together without changing effect metadata',()=>{
 const original={...newEffect('test'),description:'First',description_style:{paddingTop:3},description2:'Second',description2_style:{fontSize:7},source_notes:['Keep']};
 const duplicate=editEffectDescriptions(original,0,'duplicate');
 assert.equal(duplicate.description2,'First');assert.equal(duplicate.description3,'Second');
 assert.deepEqual(duplicate.description3_style,{fontSize:7});
 const moved=editEffectDescriptions(original,1,-1);assert.equal(moved.description,'Second');assert.deepEqual(moved.description_style,{fontSize:7});
 const removed=editEffectDescriptions(original,0,'remove');assert.equal(removed.description,'Second');assert.equal(removed.description2,undefined);assert.deepEqual(removed.source_notes,['Keep']);
 assert.equal(original.description,'First');assert.deepEqual(editEffectDescriptions(original,0,-1),original);
});
