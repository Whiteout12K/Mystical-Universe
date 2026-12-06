import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cardDatabase} from '../webpages/apps/tcg/shared/cards.js';
import {libraryIndex} from '../webpages/apps/tcg/editor/library.js';
import {cardIdentities} from '../webpages/apps/tcg/shared/card-identities.js';

test('compact card identities preserve profile species and affiliations',()=>{
 const roster=JSON.parse(readFileSync(new URL('../images/mlg-assets/data-character.json',import.meta.url)));
 for(const person of Object.values(roster))if(person?.name){assert.deepEqual(cardIdentities[person.name],{species:person.species||[],affiliation:person.affiliation||[]});}
});
test('cached library index preserves multi-element and mechanic search',()=>{
 const index=libraryIndex(cardDatabase.cards),avery=index.find(c=>c.id==='001'),kiara=index.find(c=>c.id==='002');
 assert(avery.search.includes('water'));assert(avery.search.includes('light'));assert(kiara.search.includes('charged'));assert(kiara.search.includes('recover'));assert.equal(index.length,Object.keys(cardDatabase.cards).length);
});
test('status HUD batches field measurements, skips idle frames and releases detached observers',async()=>{
 const frames=new Map(),observed=new Set();let serial=0,fieldReads=0,writes=0;
 globalThis.requestAnimationFrame=fn=>{frames.set(++serial,fn);return serial;};globalThis.cancelAnimationFrame=id=>frames.delete(id);
 globalThis.ResizeObserver=class{observe(n){observed.add(n);}unobserve(n){observed.delete(n);}disconnect(){observed.clear();}};
 globalThis.window={addEventListener(){}};globalThis.innerWidth=800;globalThis.innerHeight=600;
 globalThis.document={createElement:()=>({append(){},remove(){}}),body:{append(){}}};
 const {pinStatus,scheduleStatusHUD,releaseStatusHUD}=await import('../webpages/apps/tcg/game/status-hud.js');
 const flush=()=>{const pending=[...frames.values()];frames.clear();for(const fn of pending)fn();};
 scheduleStatusHUD();assert.equal(frames.size,0);
 const field={getBoundingClientRect(){fieldReads++;return{left:0,top:0,right:800,bottom:600};}};
 const card=()=>({dataset:{cardUid:'fixture'},isConnected:true,closest:()=>field,getBoundingClientRect:()=>({left:30,top:60,right:130,bottom:200,width:100,height:140})});
 const label=()=>({dataset:{},hidden:false,offsetHeight:20,classList:{add(){}},remove(){},style:new Proxy({},{set(o,k,v){writes++;o[k]=v;return true;}})});
 const a=card(),b=card(),la=label(),lb=label();pinStatus(a,la);pinStatus(b,lb);assert.equal(frames.size,1);flush();assert.equal(fieldReads,1);assert.equal(writes,6);assert.equal(la.dataset.cardUid,'fixture');assert.equal(la.style.top,'36px');
 scheduleStatusHUD();flush();assert.equal(fieldReads,2);assert.equal(writes,6);
 a.isConnected=false;scheduleStatusHUD();flush();assert(!observed.has(a));assert(!observed.has(la));releaseStatusHUD();assert.equal(observed.size,0);assert.equal(frames.size,0);
});
