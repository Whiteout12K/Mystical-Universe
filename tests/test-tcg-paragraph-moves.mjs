import test from 'node:test';
import assert from 'node:assert/strict';
import {moveParagraphEffect,links} from '../webpages/apps/tcg/editor/model.js';
const fixture=()=>({game:{type:'character',abilities:[{id:'one',trigger:'activated',effects:[{type:'heal',amount:1}]},{id:'two',trigger:'on-summon',effects:[{type:'draw',amount:1}]}]},additional:[{text:'Cached generated wording',generated:true,abilityIds:['one','two'],ruleTag:'On Summon'},{text:'Destination custom wording',generated:false},{text:'<span class="flavor">A quote.</span>'}]});
test('moving an effect transfers its paragraph link without changing mechanics or custom wording',()=>{
 const c=fixture(),mechanics=structuredClone(c.game);
 assert.equal(moveParagraphEffect(c,0,1,'one'),1);
 assert.deepEqual(links(c.additional[0]),['two']);assert.deepEqual(links(c.additional[1]),['one']);
 assert.equal(c.additional[0].text,'');assert.equal(c.additional[1].text,'Destination custom wording');assert.equal(c.additional[1].generated,false);
 assert.deepEqual(c.game,mechanics);
 moveParagraphEffect(c,0,1,'two');assert.deepEqual(links(c.additional[0]),[]);assert(!c.additional[0].ruleTag,'no implicit link may regenerate the moved ability');
});
test('moving into a new paragraph inserts it before the splash and enables generated wording',()=>{
 const c=fixture(),quote=structuredClone(c.additional[2]);
 assert.equal(moveParagraphEffect(c,0,'new','one'),2);
 assert.deepEqual(links(c.additional[2]),['one']);assert.equal(c.additional[2].generated,true);assert.deepEqual(c.additional[3],quote);
});
test('moving printed attacks deduplicates an existing destination link',()=>{
 const c=fixture();c.additional[0].abilityId='@printed-strike';delete c.additional[0].abilityIds;c.additional[1].abilityId='@printed-strike';
 moveParagraphEffect(c,0,1,'@printed-strike');assert.deepEqual(links(c.additional[1]),['@printed-strike']);assert.deepEqual(links(c.additional[0]),[]);
});
test('reaction moves change only editor placement and never add printed ability links',()=>{
 const c=fixture();c.additional[0].reactionIds=['reaction-test'];
 moveParagraphEffect(c,0,1,'reaction:reaction-test');assert(!c.additional[0].reactionIds);assert.deepEqual(c.additional[1].reactionIds,['reaction-test']);assert.deepEqual(links(c.additional[1]),[]);
});
test('invalid destinations and stale references leave the card untouched',()=>{
 const c=fixture(),saved=structuredClone(c);
 assert.throws(()=>moveParagraphEffect(c,0,88,'one'));assert.throws(()=>moveParagraphEffect(c,0,'new','missing'));assert.deepEqual(c,saved);
});
