import test from 'node:test';
import assert from 'node:assert/strict';
import {partyStatDelta} from '../JScratch/editor/party-stats.mjs';
import {PARTY_ELEMENTS,PARTY_STAT_KEYS} from '../data/party-stat-catalog.mjs';

test('party stat sheet distinguishes additive percentage points from changes in total stats',()=>{
    assert.deepEqual(partyStatDelta(200,250),{text:'+25%',direction:'up'});
    assert.deepEqual(partyStatDelta(12,6,true),{text:'-6 pp',direction:'down'});
    assert.deepEqual(partyStatDelta(0,75,true),{text:'+75 pp',direction:'up'});
    assert.deepEqual(partyStatDelta(100,undefined),{text:'—',direction:''});
});
test('the party stat catalog lists resistance and damage only for the six core elements',()=>{
    const ids=['light','shadow','fire','water','wind','earth'];
    assert.deepEqual(PARTY_ELEMENTS.map(({id})=>id),ids);
    assert.deepEqual(PARTY_STAT_KEYS.filter(key=>key!=='debuff_resistance'&&/(?:_damage|_resistance)$/.test(key)),
        ids.flatMap(id=>[id+'_resistance',id+'_damage']));
});
