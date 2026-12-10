import test from 'node:test';
import assert from 'node:assert/strict';
import {validateEffectCustomization} from '../webpages/apps/tcg/shared/effect-customization.js';
import {configureStatuses,statusCodex,statusIds,statusStats,statusIdFromName,builtinStatuses,statusDuration} from '../webpages/apps/tcg/shared/status-codex.js';
import {configureEffectDescriptions,glossaryEntry} from '../webpages/apps/tcg/shared/effect-glossary.js';
import {compactDatabase,prepareDatabase,validateDatabase} from '../webpages/apps/tcg/editor/model.js';
import {cardDatabase} from '../webpages/apps/tcg/shared/cards.js';
import {effectTemplate} from '../webpages/apps/tcg/shared/effects.js';
test('named statuses survive serialization, drive templates/stats and reset cleanly',()=>{
 const db=prepareDatabase(cardDatabase);db.statusDefinitions={'storm-ward':{name:'Storm Ward',description:'Gain X DEF and INT.',kind:'buff',stats:{def:2,int:1}}};
 try{validateDatabase(db);const saved=JSON.parse(compactDatabase(db));assert.deepEqual(saved.statusDefinitions,db.statusDefinitions);assert(statusIds.includes('storm-ward'));assert.equal(statusIdFromName('Storm Ward'),'storm-ward');assert.equal(glossaryEntry('[Storm Ward]').description,'Gain X DEF and INT.');assert.deepEqual(statusStats({statuses:[{id:'storm-ward',amount:3}]}),{def:6,int:3});assert.equal(effectTemplate('status:storm-ward').turns,undefined);assert.equal(statusDuration('storm-ward'),2);}finally{configureStatuses(cardDatabase.statusDefinitions);}
 assert.equal(statusCodex['storm-ward'],undefined);
});
test('Vulnerable explanation can be changed and reset independently of mechanics',()=>{
 const original=glossaryEntry('[Vulnerable]');configureEffectDescriptions({vulnerable:'Reduce the specified element damage by X.'});assert.equal(glossaryEntry('[Vulnerable]').description,'Reduce the specified element damage by X.');configureEffectDescriptions();assert.deepEqual(glossaryEntry('[Vulnerable]'),original);
});
test('invalid stat mechanics and markup names are rejected; effects that do nothing (markers) are allowed',()=>{
 const d={name:'Test',description:'Description',kind:'buff',stats:{atk:1}};
 assert.doesNotThrow(()=>validateEffectCustomization({statusDefinitions:{test:{...d,stats:{},kind:'neutral'}}},builtinStatuses));
 for(const patch of [{name:'<b>Test</b>'},{stats:{hp:-1}},{stats:{damage:2}},{stats:{atk:1.5}},{kind:'other'}])assert.throws(()=>validateEffectCustomization({statusDefinitions:{test:{...d,...patch}}},builtinStatuses));
 assert.throws(()=>validateEffectCustomization({effectDescriptions:{vulnerable:''}}));
});
