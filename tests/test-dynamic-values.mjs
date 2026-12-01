import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeValueRecord,normalizeValueDocument,resolveDynamicHTML,dynamicValue} from '../assets/js/dynamic-values.js';
test('bold numbers become ordered values without consuming ordinary numbers, labels or tokens',()=>{
 const record={description:'Deal <b>+25%</b> damage for 5 seconds. <b>[Skill 2]</b> {{nickname:c1}} <strong>-3.5</strong> defense.'};
 normalizeValueRecord(record);assert.deepEqual(record.base_damage,{value1:25,value2:-3.5});assert.equal(record.dynamic_values.value1.unit,'%');assert.match(record.description,/for 5 seconds/);assert.match(record.description,/\[Skill 2\]/);assert.match(resolveDynamicHTML(record.description,record),/\+25%/);
});
test('legacy scaling and fixed bold literals survive migration and repeated normalization',()=>{
 const record={description:'Deal <b><span data-dmg="dmg1"></span>%</b> damage; <b>4</b> seconds.',base_damage:{dmg1:85},level_multiplier:.2};
 normalizeValueRecord(record,{preserveLiterals:true});assert.ok(Math.abs(dynamicValue(record,'value1',10)-238)<1e-8);assert.equal(dynamicValue(record,'value2',10),4);
 const original=structuredClone(record);normalizeValueRecord(record);assert.deepEqual(record,original);
});
test('editing a displayed value updates its base, and percent and sign survive storage',()=>{
 const record={description:'<b>+<span data-dmg="value1">37.5</span>%</b> damage.',base_damage:{value1:25},dynamic_values:[{key:'value1',type:'damage',unit:'%',scaling:'fixed'}]};
 normalizeValueRecord(record);assert.equal(record.base_damage.value1,37.5);assert.equal(resolveDynamicHTML(record.description,record,10),'<b>+37.5%</b> damage.');
});
test('equipment and effect values remain fixed while nested paragraphs share one reading order',()=>{
 const data={w1:{description:'<b>10%</b>',reference_sections:[{title:'Skill',paragraphs:['<b>20%</b> damage.']}],set_bonuses:[{pieces:2,description:['<b>30%</b> attack.']}]}};
 normalizeValueDocument(data,{catalog:true});assert.deepEqual(data.w1.base_damage,{value1:10,value2:20,value3:30});assert.ok(Object.values(data.w1.dynamic_values).every(v=>v.scaling==='fixed'));assert.equal(data.w1.set_bonuses[0].pieces,2);
});
test('copied repeated markers are assigned independent ordered values',()=>{
 const record={description:'<b><span data-dmg="dmg1"></span>%</b> and <b><span data-dmg="dmg1"></span>%</b>',base_damage:{dmg1:20}};normalizeValueRecord(record);assert.deepEqual(record.base_damage,{value1:20,value2:20});
});
test('migration uses saved scaling bases rather than stale fallback text',()=>{
 const record={description:'<b><span data-dmg="dmg1">240</span>%</b> damage',base_damage:{dmg1:260}};normalizeValueRecord(record,{preserveLiterals:true});assert.equal(record.base_damage.value1,260);assert.equal(resolveDynamicHTML(record.description,record),'<b>260%</b> damage');
});
test('HTML entities are preserved and unbolding a value returns it to fixed text',()=>{
 const record={description:'<b>Hero&#39;s +25%</b> damage'};normalizeValueRecord(record);assert.equal(record.base_damage.value1,25);assert.match(record.description,/&#39;/);record.description='<span data-dmg="value1">25</span>% damage';normalizeValueRecord(record);assert.equal(record.description,'25% damage');assert.equal(record.dynamic_values,undefined);
});
test('damage ratios are inferred as damage even when the sentence also names a radius',()=>{
 const record={description:'Slam down, dealing AoE damage in a 1-meter radius equal to <b>170%</b> of attack.'};normalizeValueRecord(record);assert.equal(record.dynamic_values.value1.type,'damage');
});
test('dictionary entries expose base values and explicit attack/health stat bases',()=>{
 const record={description:'Deal <b>85%</b> of attack as damage, then heal <b>3%</b> of their max health.'};normalizeValueRecord(record);
 assert.equal(Array.isArray(record.dynamic_values),false);assert.equal(record.dynamic_values.value1.base,85);assert.equal(record.dynamic_values.value1.order,1);
 assert.deepEqual(record.dynamic_values.value1.basis,{stat:'attack',owner:'self',measure:'unspecified'});
 assert.deepEqual(record.dynamic_values.value2.basis,{stat:'health',owner:'target',measure:'maximum'});
});
test('stat modifiers identify changed stats without inventing a scaling basis',()=>{
 const record={description:'Increases health and attack by <b>+30%</b>. Lasts <b>5</b> seconds.'};normalizeValueRecord(record);
 assert.equal(record.dynamic_values.value1.basis.stat,null);assert.deepEqual(record.dynamic_values.value1.affected_stats,['health','attack']);assert.equal(record.dynamic_values.value2.basis.stat,null);
});
test('dictionary base edits drive rendering and synchronize the legacy numeric map',()=>{
 const record={description:'<b>25%</b> of defense as damage.'};normalizeValueRecord(record);record.dynamic_values.value1.base=40;
 assert.equal(dynamicValue(record,'value1'),40);normalizeValueRecord(record);assert.equal(record.base_damage.value1,40);assert.equal(record.dynamic_values.value1.basis.stat,'defense');
});
test('cross-character token stat references keep their source character ID',()=>{
 const record={description:'Heal <b>5%</b> of {{possessive:c2}} max health.'};normalizeValueRecord(record);
 assert.deepEqual(record.dynamic_values.value1.basis,{stat:'health',owner:'character',measure:'maximum',character_id:'c2'});
});
test('Technical Skills and Star Levels store retrievable stat values without level growth',()=>{
 const data={T1:{type:'Technical Skill',description:'Deal <b>25%</b> of attack as damage.'},'Alter-Dupes':{type:'Alter Star Levels',additional:[{level:3,text:'Gain <b>5%</b> of max health.'}]},Custom:{type:'Alter Exclusive · Technical Skill',description:'Heal <b>4%</b> of health.'},S1:{type:'Special Skill',description:'Deal <b>25%</b> of attack as damage.'}};
 normalizeValueDocument(data);
 for(const id of ['T1','Alter-Dupes','Custom']){const value=data[id].dynamic_values.value1;assert.equal(value.scaling,'fixed');assert.notEqual(value.basis.stat,null);assert.equal(dynamicValue(data[id],'value1',1),dynamicValue(data[id],'value1',16));}
 assert.equal(dynamicValue(data.S1,'value1',10),47.5);
});
test('Technical Skill normalization overrides stale scalable metadata',()=>{
 const record={type:'Technical Skill',description:'<b><span data-dmg="value1"></span>%</b> of defense.',base_damage:{value1:20},dynamic_values:{value1:{base:20,scaling:'skill-level'}}};normalizeValueDocument({T1:record});assert.equal(record.dynamic_values.value1.scaling,'fixed');assert.equal(dynamicValue(record,'value1',10),20);
});

test('protected bold numbers stay literal through repeated normalization',()=>{
 const record={description:'<span class="skill-static"><b>25%</b> for her</span> <b>40</b>'};
 normalizeValueRecord(record);normalizeValueRecord(record);
 assert.match(record.description,/<span class="skill-static"><b>25%<\/b> for her<\/span>/);
 assert.deepEqual(Object.values(record.base_damage),[40]);
});
