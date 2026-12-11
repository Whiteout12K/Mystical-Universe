import test from 'node:test';
import assert from 'node:assert/strict';
import {validateEffectCustomization} from '../webpages/apps/tcg/shared/effect-customization.js';
import {configureStatuses,statusCodex,statusIds,statusStats,statusIdFromName,builtinStatuses,statusDuration} from '../webpages/apps/tcg/shared/status-codex.js';
import {configureEffectDescriptions,glossaryEntry} from '../webpages/apps/tcg/shared/effect-glossary.js';
import {compactDatabase,prepareDatabase,validateDatabase} from '../webpages/apps/tcg/editor/model.js';
import {cardDatabase} from '../webpages/apps/tcg/shared/cards.js';
import {effectTemplate} from '../webpages/apps/tcg/shared/effects.js';

test('Vulnerable explanation can be changed and reset independently of mechanics',()=>{
 const original=glossaryEntry('[Vulnerable]');configureEffectDescriptions({vulnerable:'Reduce the specified element damage by X.'});assert.equal(glossaryEntry('[Vulnerable]').description,'Reduce the specified element damage by X.');configureEffectDescriptions();assert.deepEqual(glossaryEntry('[Vulnerable]'),original);
});
test('invalid stat mechanics and markup names are rejected; effects that do nothing (markers) are allowed',()=>{
 const d={name:'Test',description:'Description',kind:'buff',stats:{atk:1}};
 assert.doesNotThrow(()=>validateEffectCustomization({statusDefinitions:{test:{...d,stats:{},kind:'neutral'}}},builtinStatuses));
 for(const patch of [{name:'<b>Test</b>'},{stats:{hp:-1}},{stats:{damage:2}},{stats:{atk:1.5}},{kind:'other'}])assert.throws(()=>validateEffectCustomization({statusDefinitions:{test:{...d,...patch}}},builtinStatuses));
 assert.throws(()=>validateEffectCustomization({effectDescriptions:{vulnerable:''}}));
});
