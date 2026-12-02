import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {equipmentAnchor,equipmentImage,equipmentPieces,equipmentSections,catalogueSearchText,equipmentEffectDefinition,effectDescriptions,effectDescriptionParagraphs,effectParagraphStyle} from '../assets/js/site-enhancements/equipment-catalog.js';
const root=new URL('../',import.meta.url),read=name=>JSON.parse(readFileSync(new URL('images/mlg-assets/'+name,root),'utf8'));
const weapons=read('data-weapon.json'),accessories=read('data-accessory.json'),artifacts=read('data-artifact.json');
test('complete equipment catalogue retains stable IDs and separate item-specific descriptions',()=>{
 assert.equal(Object.keys(weapons).length,4);assert.equal(Object.keys(accessories).length,8);assert.equal(Object.keys(artifacts).length,8);
 assert.equal(weapons.w1.name,'Gladius Lucis');assert.equal(weapons.w2.name,'Icelorian Blade');assert.equal(accessories.a1.name,'Rune of the Spellcaster');assert.equal(artifacts.o4.name,'ITA Suit');
 assert.match(equipmentSections(weapons.w2)[0].title,/Night’s Bitter Edge/);assert.doesNotMatch(catalogueSearchText(weapons.w2),/Divine Swords|Luminous Rainecutter/);
 assert.equal(accessories.a2.name,'Water Spirit Rune');assert.deepEqual(equipmentSections(accessories.a2)[0].paragraphs,[]);
});
test('documented endpoint stats, restrictions, and source ambiguities remain explicit',()=>{
 assert.deepEqual(weapons.w1.reference_stats.map(s=>[s.level_1,s.level_100]),[[55,440],[4,32]]);
 assert.equal(weapons.w1.restriction,'Angelor only');
 for(const id of ['a3','a8']){assert.deepEqual(accessories[id].reference_stats.map(s=>s.name),['Attack','Attack']);assert(accessories[id].reference_notes.length);}
});
test('every artifact has four image-ready slots and two/four-piece bonuses',()=>{
 for(const a of Object.values(artifacts)){assert.equal(equipmentPieces(a).length,4);assert.deepEqual(a.set_bonuses.map(b=>b.pieces),[2,4]);for(const n of [1,2,3,4])assert.equal(typeof a[`piece_num_${n}_img`],'string');}
 assert.equal(equipmentPieces(artifacts.o1)[1].name,'Core Sprout of Origin');assert.equal(equipmentPieces(artifacts.o3)[2].name,'Enlightenment Dress');
});
test('equipment hash routes and optional images are stable without unresolved skill placeholders',()=>{
 assert.equal(equipmentAnchor('accessories','a1'),'accessory-a1');assert.equal(equipmentAnchor('artifacts','o1'),'artifact-o1');assert.equal(equipmentAnchor('weapons','w1'),'weapon-w1');
 for(const e of [...Object.values(weapons),...Object.values(accessories),...Object.values(artifacts)]){assert(!JSON.stringify(equipmentSections(e)).includes('data-dmg'));assert(e.source.url.startsWith('https://docs.google.com/'));const image=equipmentImage(e);if(image)assert(existsSync(new URL(image.slice(1),root)),image);}
 assert.equal(equipmentImage(accessories.a1),'');
});
test('equipment highlights only source-bold values and leaves fixed mechanics plain',()=>{
 const gladius=equipmentSections(weapons.w1).flatMap(s=>s.paragraphs).join(' ');
 assert.match(gladius,/<b class="codex-value">270%<\/b>/);
 assert.match(gladius,/Summons 5 swirling blades/);
 assert.match(gladius,/for 12 seconds/);
 assert.match(gladius,/consume 15% of their health/);
 assert.match(gladius,/Cooldown: 15 seconds/);
 const rune=equipmentSections(accessories.a1)[0].paragraphs.join(' ');
 assert.match(rune,/5 MP will drain every <b class="codex-value">2<\/b> seconds/);
 assert.match(rune,/\{\{effect:holy-aura\}\}/);
 assert.match(effectDescriptions(read('data-effects.json')['holy-aura']).join(' '),/Increases all stats by \+3%/);
 for(const item of Object.values(artifacts))assert(!JSON.stringify(item.reference_sections).includes('codex-value'));
 assert(!catalogueSearchText(weapons.w1).includes('<b'));
 assert(catalogueSearchText(weapons.w1).includes('deal 270% of attack'));
});

test('embedded equipment definitions use canonical effect descriptions and artwork',()=>{
 const effects=read('data-effects.json');let count=0;
 for(const item of [...Object.values(weapons),...Object.values(accessories),...Object.values(artifacts)])for(const section of equipmentSections(item))for(const text of section.paragraphs){
  if(!/^\{\{effect:[^}]+\}\}$/.test(text))continue;
  const result=equipmentEffectDefinition(text,effects);assert(result,text);assert.strictEqual(result.effect,effects[result.id]);assert(effectDescriptions(result.effect).length);count++;
 }
 assert.equal(count,6);
 const invincibility=equipmentEffectDefinition('[Invincibility] Buff - Stale equipment copy.',effects);
 assert.equal(invincibility.effect.icon,'/images/mlg-assets/Effect-Icons/indestructible.svg');
 assert.deepEqual(effectDescriptions(invincibility.effect),['Become immune to incoming damage for 6 seconds.']);
 assert(existsSync(new URL(invincibility.effect.icon.slice(1),root)));
 assert.equal(equipmentEffectDefinition('Gain [Shield] for self.',effects),null);
 effects.invincibility.description='Updated canonical description';
 assert.deepEqual(effectDescriptions(equipmentEffectDefinition('[Invincibility] Buff - Stale copy.',effects).effect),['Updated canonical description']);
});

test('artifact bonus prose is stored once and shared by codex and team builder',()=>{
 const strings=value=>typeof value==='string'?[value]:value&&typeof value==='object'?Object.values(value).flatMap(strings):[];
 for(const item of Object.values(artifacts)){
  assert.equal(item.additional,undefined);
  assert(!item.reference_sections.some(s=>/^\d+-Piece Bonus$/.test(s.title)));
  const sections=equipmentSections(item),all=strings(item);
  for(const bonus of item.set_bonuses){
   assert.deepEqual(sections.find(s=>s.title===bonus.pieces+'-Piece Bonus').paragraphs,bonus.description);
   for(const text of bonus.description){assert.equal(all.filter(s=>s===text).length,1);assert(catalogueSearchText(item).includes(text.replace(/<[^>]*>/g,'')));}
  }
 }
});

test('all equipment uses skill-style effect tokens and explicit inline classes without duplicate descriptions',()=>{
 const effects=read('data-effects.json'),byName=new Map(Object.entries(effects).map(([id,e])=>[e.name.toLowerCase(),e.class||id]));
 for(const item of [...Object.values(weapons),...Object.values(accessories),...Object.values(artifacts)]){
  assert.equal(item.additional,undefined);
  for(const section of equipmentSections(item))for(const text of section.paragraphs){
   for(const match of text.matchAll(/\{\{effect:([^}]+)\}\}/g))assert(effects[match[1]],match[1]);
   const unstyled=text.replace(/<b\b[^>]*>.*?<\/b>/g,'');
   for(const match of unstyled.matchAll(/\[([^\]]+)\]/g))assert(!byName.has(match[1].toLowerCase()),text);
   assert(!/^\[[^\]]+\]\s+.*? - /.test(text));
  }
 }
 assert.match(weapons.w2.reference_sections.flatMap(s=>s.paragraphs).join(' '),/<b class="freeze">\[Freeze\]<\/b>/);
 assert(catalogueSearchText(accessories.a1,effects).includes('Holy Aura'));
 assert(!catalogueSearchText(accessories.a1,effects).includes('{{effect:'));
});

 test('effect paragraphs retain their own spacing and indentation in numeric description order',()=>{
 const effect={description10:'Last',description10_style:{paddingLeft:30},description:'First',description_style:{paddingTop:0,paddingLeft:15},description2:'Second',description2_style:{marginLeft:12,textAlign:'right'}};
 const paragraphs=effectDescriptionParagraphs(effect);
 assert.deepEqual(paragraphs.map(p=>p.text),['First','Second','Last']);
 assert.deepEqual(effectParagraphStyle(paragraphs[0].style),{paddingTop:'0px',paddingLeft:'15px'});
 assert.deepEqual(effectParagraphStyle(paragraphs[1].style),{marginLeft:'12px',textAlign:'right'});
 assert.deepEqual(effectParagraphStyle(paragraphs[2].style),{paddingLeft:'30px'});
 assert.deepEqual(effectDescriptions(effect),['First','Second','Last']);
 assert.deepEqual(effectParagraphStyle({paddingRight:'2em',width:'80%',unknown:4}),{paddingRight:'2em',width:'80%'});
 });

test('equipment and artifact bonus spacing passes to preview sections without changing paragraph text',()=>{
 const item={reference_sections:[{title:'Passives',paragraphs:['Skill'],paragraphs_styles:[{paddingTop:7}]}],set_bonuses:[{pieces:2,description:['Bonus'],description_styles:[{paddingTop:7}]}]};
 const sections=equipmentSections(item);
 assert.equal(sections[0].paragraphs[0],'Bonus');assert.deepEqual(sections[0].paragraphs_styles,[{paddingTop:7}]);
 assert.equal(sections[1].paragraphs[0],'Skill');assert.deepEqual(sections[1].paragraphs_styles,[{paddingTop:7}]);
});
