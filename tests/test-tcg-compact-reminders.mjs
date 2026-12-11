import test from 'node:test';
import assert from 'node:assert/strict';
import {cardDatabase,catalog,normalizeCard} from '../webpages/apps/tcg/shared/cards.js';
import {prepareDatabase} from '../webpages/apps/tcg/editor/model.js';
test('locations use one production/DP reminder and preserve authored Sky House wording',()=>{
 for(const card of Object.values(catalog).filter(c=>c.type==='location')){assert(!card.rules.some(r=>r.tag==='Retained Source'));assert(!card.print.additional.some(r=>r.generated&&r.ruleTag==='Retained Source'));}
 // Any hand-written paragraph on Sky House is printed exactly as authored.
 const sky=cardDatabase.cards['site-training'].additional.find(r=>!r.generated);if(sky)assert.equal(catalog['site-training'].print.additional.find(r=>!r.generated).text,sky.text);
 const entry=structuredClone(cardDatabase.cards['site-light']);entry.game.production={fire:3};entry.stats.dp=4;const rule=normalizeCard(entry).rules.find(r=>r.tag==='Territory');assert.match(rule.text,/\+4 DP while active/);assert.match(rule.text,/Produces 3 \[Fire\] each turn, even after defeat/);
});
test('equipment keeps bonuses and return reminder together without a separate equip tutorial',()=>{
 for(const card of Object.values(catalog).filter(c=>c.type==='equipment')){assert(!card.rules.some(r=>r.tag==='Armory'));assert(!card.print.additional.some(r=>r.generated&&r.ruleTag==='Armory'));assert.match(card.rules.find(r=>r.tag==='Equipped').text,/Return to armory on wearer’s defeat/);}
 const entry=structuredClone(cardDatabase.cards['weapon-sword']);delete entry.game.atk;delete entry.game.def;delete entry.game.int;assert.equal(normalizeCard(entry).rules.find(r=>r.tag==='Equipped').text,'Return to armory on wearer’s defeat.');
});
test('legacy editor drafts drop generated reminders while retaining custom paragraphs and mechanics',()=>{
 const original=structuredClone(cardDatabase);original.cards['site-light'].additional.push({text:'Old reminder',generated:true,ruleTag:'Retained Source'});original.cards['weapon-sword'].additional.push({text:'Old equip tutorial',generated:true,ruleTag:'Armory'},{text:'My custom equipment wording',generated:false,ruleTag:'Armory'});
 const updated=prepareDatabase(original);assert(!updated.cards['site-light'].additional.some(r=>r.ruleTag==='Retained Source'));assert.equal(updated.cards['weapon-sword'].additional.filter(r=>r.ruleTag==='Armory').length,1);assert.deepEqual(updated.cards['weapon-sword'].game.abilities,original.cards['weapon-sword'].game.abilities);
});
