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
test('the effect editor accepts empty, missing or null artwork and retains the authored value',()=>{
 for(const icon of ['', '  ', null, undefined]){
  const effect={...newEffect('test'),icon};
  const source=JSON.stringify({test:effect});
  assert.equal(safeSkillSource(source,'/images/mlg-assets/data-effects.json'),source);
 }
 const effect={...newEffect('test'),icon:42};
 assert.throws(()=>validateEffects({test:effect}),/Effect icons/);
});

test('effect paragraph actions keep text and styles together without changing effect metadata',()=>{
 const original={...newEffect('test'),description:'First',description_style:{paddingTop:3},description2:'Second',description2_style:{fontSize:7},source_notes:['Keep']};
 const duplicate=editEffectDescriptions(original,0,'duplicate');
 assert.equal(duplicate.description2,'First');assert.equal(duplicate.description3,'Second');
 assert.deepEqual(duplicate.description3_style,{fontSize:7});
 const moved=editEffectDescriptions(original,1,-1);assert.equal(moved.description,'Second');assert.deepEqual(moved.description_style,{fontSize:7});
 const removed=editEffectDescriptions(original,0,'remove');assert.equal(removed.description,'Second');assert.equal(removed.description2,undefined);assert.deepEqual(removed.source_notes,['Keep']);
 assert.equal(original.description,'First');assert.deepEqual(editEffectDescriptions(original,0,-1),original);
});

test('advanced effect JSON saves JScratch controls and rejects invalid timing or duplicate inputs',()=>{
 const effect=structuredClone(data.shield);
 effect.jscratch={duration:'i',interval:1.5,stackLimit:3,scale:{stat:'defense',percent:45,basis:'source'},
  inputs:[{key:'level',label:'equipment level',default:10,options:[0,10,20]}]};
 assert.deepEqual(JSON.parse(safeSkillSource(JSON.stringify({shield:effect}),'/images/mlg-assets/data-effects.json')).shield.jscratch,effect.jscratch);
 assert.throws(()=>validateEffects({shield:{...effect,jscratch:{...effect.jscratch,interval:0}}}),/interval/);
 assert.throws(()=>validateEffects({shield:{...effect,jscratch:{...effect.jscratch,inputs:[...effect.jscratch.inputs,...effect.jscratch.inputs]}}}),/unique keys/);
});
