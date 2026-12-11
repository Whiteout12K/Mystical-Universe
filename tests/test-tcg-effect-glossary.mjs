import test from 'node:test';import assert from 'node:assert/strict';
import {glossaryEntry} from '../webpages/apps/tcg/shared/effect-glossary.js';
import {catalog} from '../webpages/apps/tcg/shared/cards.js';

test('awakening text contains a single restriction and no redundant Attach description',()=>{for(const d of Object.values(catalog).filter(c=>c.awakening)){assert(!d.rules.some(r=>r.tag==='Attach'));const printed=d.print.additional.map(r=>r.text).join(' ');assert(!printed.includes('Pay the printed cost to attach'));assert.equal((printed.match(/Only Avery|Only Kaden|Only Kiara/g)||[]).length,1);assert.match(printed,/\bawaken(?:ing)?\b/i);}});

