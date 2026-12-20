import test from 'node:test';
import assert from 'node:assert/strict';
import {cardDatabase,catalog,normalizeCard} from '../webpages/apps/tcg/shared/cards.js';
import {prepareDatabase} from '../webpages/apps/tcg/editor/model.js';
test('locations print production and leave the universal DP and defeat rules to the guide',()=>{
 for(const card of Object.values(catalog).filter(c=>c.type==='location')){assert(!card.rules.some(r=>r.tag==='Retained Source'));assert(!card.print.additional.some(r=>r.generated&&r.ruleTag==='Retained Source'));}
 // Any hand-written paragraph on Sky House is printed exactly as authored.
 const sky=cardDatabase.cards['site-training'].additional.find(r=>!r.generated);if(sky)assert.equal(catalog['site-training'].print.additional.find(r=>!r.generated).text,sky.text);
 const entry=structuredClone(Object.values(cardDatabase.cards).find(c=>c.game.type==='location'&&c.game.production));entry.game.production={fire:3};entry.stats.dp=4;
 const card=normalizeCard(entry),rule=card.rules.find(r=>r.tag==='Territory');
 assert.equal(card.dp,4);assert.equal(rule.text,'Produces 3 [Fire] per turn.');
});
test('equipment prints card-specific bonuses without an armory return reminder',()=>{
 for(const card of Object.values(catalog).filter(c=>c.type==='equipment')){
  const rule=card.rules.find(r=>r.tag==='Equipped');
  assert.equal(!!rule,!!(card.atk||card.def||card.int));
  assert(!rule?.text.includes('armory'));
 }
 const entry=structuredClone(Object.values(cardDatabase.cards).find(c=>c.game.type==='equipment'));delete entry.game.atk;delete entry.game.def;delete entry.game.int;
 assert(!normalizeCard(entry).rules.some(r=>r.tag==='Equipped'));
});
test('districts, attack skills and spells omit generic reminders in the published library',()=>{
 for(const card of Object.values(catalog)){
  const text=card.print.additional.map(row=>row.text).join(' ');
  assert.doesNotMatch(text,/lose if (?:this district|leader\/district)|Cast once, then discard|The defender chooses distinct recipients/i,card.name);
  if(card.type==='skill'&&!card.awakening)assert(!card.rules.some(r=>r.tag==='Attach'),card.name);
 }
});
test('legacy editor drafts drop generated reminders while retaining custom paragraphs and mechanics',()=>{
 const original=structuredClone(cardDatabase);original.cards['site-light'].additional.push({text:'Old reminder',generated:true,ruleTag:'Retained Source'});original.cards['weapon-sword'].additional.push({text:'Old equip tutorial',generated:true,ruleTag:'Armory'},{text:'My custom equipment wording',generated:false,ruleTag:'Armory'});
 const updated=prepareDatabase(original);assert(!updated.cards['site-light'].additional.some(r=>r.ruleTag==='Retained Source'));assert.equal(updated.cards['weapon-sword'].additional.filter(r=>r.ruleTag==='Armory').length,1);assert.deepEqual(updated.cards['weapon-sword'].game.abilities,original.cards['weapon-sword'].game.abilities);
});
