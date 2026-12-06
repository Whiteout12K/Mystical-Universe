import test from 'node:test';
import assert from 'node:assert/strict';

async function setup(run){
 const saved=Object.fromEntries(['document','fetch','createImageBitmap','IntersectionObserver'].map(key=>[key,globalThis[key]]));
 const calls={fetch:[],bitmap:[],closed:0},surfaces=[];
 globalThis.document={baseURI:'https://example.org/',createElement(){const surface={width:0,height:0,className:'',style:{},dataset:{},setAttribute(){},getContext:()=>({drawImage(){}})};surfaces.push(surface);return surface;}};
 globalThis.IntersectionObserver=undefined;
 globalThis.fetch=async source=>{calls.fetch.push(source);return{ok:true,blob:async()=>({})};};
 globalThis.createImageBitmap=async(blob,options)=>{calls.bitmap.push(options);return{width:216,height:300,close(){calls.closed++;}};};
 const make=()=>{let replacement;const img={dataset:{artSource:'/original.jpg'},style:{cssText:''},className:'card-art',alt:'Card artwork',replaceWith(canvas){replacement=canvas;}};return{img,get replacement(){return replacement;},querySelectorAll(selector){return selector==='canvas.card-art'?(replacement?[replacement]:[]):(replacement?[]:[img]);}};};
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 try{const api=await import('../webpages/apps/tcg/shared/card-art.js?test='+Math.random());await run({api,calls,make,flush});}finally{for(const [key,value]of Object.entries(saved))if(value===undefined)delete globalThis[key];else globalThis[key]=value;}
}

test('small artwork is shared at preview resolution without generating image files',()=>setup(async({api,calls,make,flush})=>{
 const a=make(),b=make();api.hydrateCardArt(a);api.hydrateCardArt(b);await flush();
 assert.deepEqual(calls.fetch,['/original.jpg']);assert.deepEqual(calls.bitmap,[{resizeWidth:216,resizeQuality:'low'}]);assert.equal(calls.closed,1);
 assert.equal(a.replacement.width,216);assert.equal(b.replacement.width,216);assert.notEqual(a.replacement,b.replacement);
}));
test('expanded artwork uses the original URL immediately without preview conversion',()=>setup(async({api,calls,make})=>{
 const card=make();api.hydrateCardArt(card,{quality:'full'});assert.equal(card.img.src,'/original.jpg');assert.equal(card.img.dataset.artQuality,'full');assert.equal(card.img.fetchPriority,'high');assert.deepEqual(calls.fetch,[]);
}));
test('failed preview conversion falls back to a normal image and its alternate source',()=>setup(async({api,make,flush})=>{
 globalThis.createImageBitmap=async()=>{throw Error('Unsupported image');};
 const card=make();card.img.dataset.cardFallback='/alternate.jpg';api.hydrateCardArt(card);await flush();assert.equal(card.replacement,undefined);assert.equal(card.img.src,'/original.jpg');
 card.img.onerror();assert.equal(card.img.src,'/alternate.jpg');
}));
test('removing a card cancels late preview installation and frees its canvas',()=>setup(async({api,make,flush})=>{
 let complete;globalThis.createImageBitmap=()=>new Promise(resolve=>complete=resolve);
 const card=make();api.hydrateCardArt(card);await flush();api.releaseCardArt(card);complete({width:216,height:300,close(){}});await flush();assert.equal(card.replacement,undefined);
 const other=make();api.hydrateCardArt(other);await flush();assert.equal(other.replacement.width,216);api.releaseCardArt(other);assert.equal(other.replacement.width,0);
}));
