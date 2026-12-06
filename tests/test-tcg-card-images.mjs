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

test('a stalled render times out and cannot block the following card',async()=>{
 let stalledSignal;const cache=new CardImageCache((key,{signal})=>{if(key==='stalled'){stalledSignal=signal;return new Promise(()=>{});}return Promise.resolve('blob:ready');},{timeout:15});
 const stuck=cache.get('stalled',{}),next=cache.get('next',{});await assert.rejects(stuck.promise,/timed out/);assert.equal(stalledSignal.aborted,true);assert.equal(await next.promise,'blob:ready');
});
test('a late bitmap from a timed-out job is released rather than leaked',async()=>{
 let finish;const revoked=[],cache=new CardImageCache(()=>new Promise(resolve=>finish=resolve),{timeout:10,revoke:url=>revoked.push(url)}),entry=cache.get('late',{});
 await assert.rejects(entry.promise,/timed out/);finish('blob:late');await new Promise(resolve=>setTimeout(resolve,0));assert.deepEqual(revoked,['blob:late']);
});
