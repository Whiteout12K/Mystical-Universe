import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../webpages/game-c.html',import.meta.url),'utf8');
const source=html.slice(html.indexOf('function getCharacterId(){'),html.indexOf('// Explicit skill lists'));
function select(search,hash,roster){const state={URLSearchParams,encodeURIComponent,location:{search,hash},characterRoster:roster};vm.createContext(state);vm.runInContext(source,state);return {base:state.getCharacterId(),selected:state.getSelectedCharacterId()};}
const roster={c1:{},c1b:{base_character:'c1'},c20:{},c20b:{base_character:'c20'},c20c:{base_character:'c20'},future:{base_character:'c20'}};
test('C20 and every registered alter switch using the base page hash',()=>{
 for(const [hash,id]of [['#a','c20'],['#b','c20b'],['#c','c20c'],['#form=future','future']])assert.deepEqual(select('?char=c20',hash,roster),{base:'c20',selected:id});
});
test('direct alter URLs select the alter and can switch back to original',()=>{
 assert.deepEqual(select('?char=C20B','',roster),{base:'c20',selected:'c20b'});
 assert.equal(select('?char=c20b','#a',roster).selected,'c20');
 assert.equal(select('?char=c1','#b',roster).selected,'c1b');
 assert.equal(select('?char=c1b','',roster).selected,'c1b');
});
test('unrelated and unknown hashes never select another character family',()=>{
 assert.equal(select('?char=c20','#unregistered',roster).selected,'c20');
 assert.equal(select('?char=c1','#form=future',roster).selected,'c1');
 assert.equal(select('?char=c20','#b',{c20:{}}).selected,'c20');
});
