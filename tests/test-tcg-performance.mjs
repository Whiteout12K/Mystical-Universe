import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cardDatabase} from '../webpages/apps/tcg/shared/cards.js';
import {libraryIndex} from '../webpages/apps/tcg/editor/library.js';
import {cardIdentities} from '../webpages/apps/tcg/shared/card-identities.js';

test('compact card identities preserve profile species and affiliations',()=>{
 const roster=JSON.parse(readFileSync(new URL('../images/mlg-assets/data-character.json',import.meta.url)));
 for(const person of Object.values(roster))if(person?.name){assert.deepEqual(cardIdentities[person.name],{species:person.species||[],affiliation:person.affiliation||[]});}
});
test('cached library index preserves multi-element and mechanic search',()=>{
 const index=libraryIndex(cardDatabase.cards),avery=index.find(c=>c.id==='001'),kiara=index.find(c=>c.id==='002');
 assert(avery.search.includes('water'));assert(avery.search.includes('light'));assert(kiara.search.includes('charged'));assert(kiara.search.includes('recover'));assert.equal(index.length,Object.keys(cardDatabase.cards).length);
});

