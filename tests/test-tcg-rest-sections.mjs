import test from 'node:test';import assert from 'node:assert/strict';
import {cardDatabase,normalizeCard} from '../webpages/apps/tcg/shared/cards.js';
import {compactRestSections,links,validateDatabase,compactDatabase,prepareDatabase} from '../webpages/apps/tcg/editor/model.js';
test('Avery attack, rest and resting rules share one continuous section',()=>{
 const c=Object.values(cardDatabase.cards).find(c=>c.game.id==='avery'),rows=c.additional,attack=rows.findIndex(r=>links(r).includes('rallying-faith')),rest=rows.findIndex(r=>links(r).includes('channel'));
 assert.equal(rest,attack);assert.ok(rows[rest].ruleTags.includes('While Resting'));const rendered=normalizeCard(c).print.additional[rest].text;assert.match(rendered,/Rest self/);assert.match(rendered,/While resting/);assert.ok(!rendered.includes('box box1'));assert.ok(!rendered.includes('<br>'));assert.ok(!rendered.includes('\n'));assert.equal(c.game.abilities.find(a=>a.id==='rallying-faith').limit,'none');
});
test('related rest alternatives share a section and keep every mechanic linked exactly once',()=>{
 for(const id of ['kaden','lucy']){const c=Object.values(cardDatabase.cards).find(c=>c.game.id===id),row=c.additional.find(r=>links(r).includes('channel'));assert.equal(links(row).length,2);for(const ability of c.game.abilities)assert.equal(c.additional.flatMap(links).filter(link=>link===ability.id).length,1);}
 const db=prepareDatabase(cardDatabase);validateDatabase(db);validateDatabase(prepareDatabase(JSON.parse(compactDatabase(db))));
});
test('compaction preserves authored text and is idempotent',()=>{
 const c=structuredClone(Object.values(cardDatabase.cards).find(c=>c.game.id==='avery'));c.additional.unshift({text:'Custom wording',generated:false});const before=structuredClone(c.additional);compactRestSections(c);assert.deepEqual(c.additional,before);assert.equal(c.additional[0].text,'Custom wording');
});

test('On Attack badges are absent across the catalog while Attack actions keep their badge',()=>{
 for(const card of Object.values(cardDatabase.cards))for(const row of normalizeCard(card).print.additional||[])assert.ok(!/<b[^>]*>On Attack<\/b>/.test(row.text));
 const pyrus=Object.values(cardDatabase.cards).find(c=>c.game.id==='pyrus');assert.ok(normalizeCard(pyrus).print.additional.some(r=>/<b[^>]*>Attack<\/b>/.test(r.text)));
});
