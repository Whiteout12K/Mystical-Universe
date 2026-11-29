import test from 'node:test';
import assert from 'node:assert/strict';
import {wikiChanges} from '../wiki/wiki-editor/review-diff.mjs';
test('lists independent changes and omits unchanged paragraphs',()=>{
 assert.deepEqual(wikiChanges('Title\nOld\nSame\nRemoved\nEnd','Title\nNew\nSame\nEnd\nAdded'),[
 {line:2,removed:['Old'],added:['New']},{line:4,removed:['Removed'],added:[]},{line:6,removed:[],added:['Added']}]);
});
test('identical text has no changes and markup stays plain source',()=>{
 assert.deepEqual(wikiChanges('\r\nSame\r\n','Same'),[]);
 assert.equal(wikiChanges('Old','<img onerror="evil()">')[0].added[0],'<img onerror="evil()">');
});
test('very large rewrites use a bounded comparison',()=>{
 const changes=wikiChanges(Array(1100).fill('Old').join('\n'),Array(1100).fill('New').join('\n'));
 assert.equal(changes.length,1);assert.equal(changes[0].added.length,1100);
});
