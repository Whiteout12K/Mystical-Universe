import test from 'node:test';
import assert from 'node:assert/strict';
import {fieldChanges,animateField,releaseFieldMotion} from '../webpages/apps/tcg/game/field-motion.js';
const field=()=>[{district:{uid:'district',hp:20},characters:[{uid:'leader',hp:12,skills:[],equipment:[]}],locations:[]}];
test('field cues track opening placement once, damage, healing, readiness and attachments',()=>{
 const players=field();let snapshot=fieldChanges(null,players);
 assert.deepEqual(snapshot.changes.map(c=>c.kind),['enter','enter']);
 assert.deepEqual(fieldChanges(snapshot.current,players).changes,[]);
 players[0].characters[0].hp=8;let next=fieldChanges(snapshot.current,players);
 assert.deepEqual(next.changes,[{uid:'leader',kind:'damage',amount:-4}]);snapshot=next;
 players[0].characters[0].hp=10;next=fieldChanges(snapshot.current,players);assert.equal(next.changes[0].kind,'heal');snapshot=next;
 players[0].characters[0].rested=true;next=fieldChanges(snapshot.current,players);assert.equal(next.changes[0].kind,'rest');snapshot=next;
 players[0].characters[0].rested=false;next=fieldChanges(snapshot.current,players);assert.equal(next.changes[0].kind,'ready');snapshot=next;
 players[0].characters[0].skills.push({uid:'skill'});assert.equal(fieldChanges(snapshot.current,players).changes[0].kind,'effect');
 players[0].locations.push({uid:'site',hp:4});assert.equal(fieldChanges(snapshot.current,players).changes.at(-1).kind,'enter');
});
test('handoff cancels pending cues without consuming placement, and reduced motion never moves cards',()=>{
 const saved={requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame,matchMedia:globalThis.matchMedia};
 let serial=0,played=0,cancelled=0;const frames=new Map(),game={players:field()},root={isConnected:true,querySelectorAll:()=>[card]},card={dataset:{cardUid:'leader'},closest:()=>null,animate(keyframes,options){played++;assert.ok(keyframes.every(k=>!k.translate&&!k.scale));assert.equal(options.duration,100);return{finished:new Promise(()=>{}),cancel(){cancelled++;}};}};
 globalThis.requestAnimationFrame=fn=>{frames.set(++serial,fn);return serial;};globalThis.cancelAnimationFrame=id=>frames.delete(id);globalThis.matchMedia=()=>({matches:true});
 const flush=()=>{for(const [id,fn]of [...frames]){frames.delete(id);fn();}};
 try{
  animateField(game,root);releaseFieldMotion();flush();assert.equal(played,0);
  animateField(game,root);flush();flush();assert.equal(played,1);releaseFieldMotion();assert.equal(cancelled,1);
  animateField(game,root);flush();flush();assert.equal(played,1);
 }finally{releaseFieldMotion();Object.assign(globalThis,saved);}
});
