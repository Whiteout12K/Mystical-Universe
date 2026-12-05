import test from 'node:test';
import assert from 'node:assert/strict';
import {CardImageCache} from '../webpages/apps/tcg/shared/card-image-cache.js';

test('identical faces share one render and one URL across viewer and table',async()=>{
 let count=0;const cache=new CardImageCache(async()=>{count++;return 'blob:card';});const key={},a={},b={};
 const first=cache.get(key,a),second=cache.get(key,b);assert.equal(first,second);assert.equal(await first.promise,'blob:card');assert.equal(count,1);assert.equal(first.images.size,2);
});
test('eviction releases URLs only after all mounted images release them',async()=>{
 const revoked=[],cache=new CardImageCache(async key=>'blob:'+key,{limit:1,revoke:url=>revoked.push(url)}),a={},b={};
 const first=cache.get('a',a);cache.get('a',b);await first.promise;await cache.get('b',{}).promise;assert.deepEqual(revoked,[]);
 cache.release(first,a);assert.deepEqual(revoked,[]);cache.release(first,b);assert.deepEqual(revoked,['blob:a']);cache.release(first,b);assert.equal(revoked.length,1);
});
test('renders are serialized and a failed artwork does not block subsequent cards or retries',async()=>{
 let active=0,max=0,attempts=0;const cache=new CardImageCache(async key=>{active++;max=Math.max(max,active);await Promise.resolve();active--;if(key==='bad'&&attempts++===0)throw Error('missing image');return 'blob:'+key;});
 const failed=cache.get('bad',{}),good=cache.get('good',{});await assert.rejects(failed.promise,/missing image/);assert.equal(await good.promise,'blob:good');assert.equal(await cache.get('bad',{}).promise,'blob:bad');assert.equal(max,1);
});
test('prepared gallery faces reuse the same URL when first mounted in play',async()=>{
 let renders=0;const cache=new CardImageCache(async key=>{renders++;return 'blob:'+key;});
 await cache.prepare('avery');const value=cache.get('avery',{});assert.equal(value.url,'blob:avery');assert.equal(renders,1);
});
test('queued work for removed cards is skipped so visible cards are not held up',async()=>{
 const printed=[],cache=new CardImageCache(async key=>{printed.push(key);return 'blob:'+key;}),image={};
 const old=cache.get('old',image);cache.release(old,image);const current=cache.get('current',{});
 await assert.rejects(old.promise,/no longer needed/);await current.promise;assert.deepEqual(printed,['current']);
});
test('opened cards jump ahead of queued gallery thumbnails',async()=>{
 const printed=[],cache=new CardImageCache(async key=>{printed.push(key);return 'blob:'+key;});
 const first=cache.get('thumbnail-a',{}),second=cache.get('thumbnail-b',{}),opened=cache.get('expanded',{}, {priority:true});
 await Promise.all([first.promise,second.promise,opened.promise]);assert.deepEqual(printed,['expanded','thumbnail-a','thumbnail-b']);
});
