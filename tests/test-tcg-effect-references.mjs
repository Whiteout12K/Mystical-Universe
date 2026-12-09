import test from 'node:test';import assert from 'node:assert/strict';
import {effectReference,bracketEffectFragment} from '../webpages/apps/tcg/shared/effect-references.js';
import {effectGlossaryNames} from '../webpages/apps/tcg/shared/effect-glossary.js';
test('only explicitly bracketed effects are references',()=>{for(const name of effectGlossaryNames){assert.equal(effectReference(name),null,name);const r=effectReference('['+name+']');assert(r,name);assert.match(bracketEffectFragment('['+name+']',0,r),/^\[.+\]$/);}});
test('ordinary effect words, quantities and whitespace are unchanged',()=>{for(const text of ['lightning','2 Frozen','Burn - 2','true light','District 3','ATK + 1'])assert.equal(bracketEffectFragment(text,0,effectReference(text)),text);const r=effectReference('2 [frozen]');assert.equal(bracketEffectFragment('2 [frozen]',0,r),'2 [Frozen]');});
test('explicit brackets survive across inline emphasis without duplication',()=>{const r=effectReference('2 [Midnight Frost]');assert.equal(bracketEffectFragment('2 [Midnight',0,r)+bracketEffectFragment(' Frost]',11,r),'2 [Midnight Frost]');});
