import test from 'node:test';
import assert from 'node:assert/strict';
import {showPassiveTriggers,releasePassiveMotion,openingEffectDelay} from '../webpages/apps/tcg/game/passive-motion.js';

test('opening cue is delayed, survives rerender cancellation, and never repeats',()=>{
 const previous={setTimeout,clearTimeout,performance,document:globalThis.document,matchMedia:globalThis.matchMedia};
 const timers=new Map();let serial=0,now=0,shown=0;
 globalThis.setTimeout=(fn,delay)=>{timers.set(++serial,{fn,delay});return serial;};globalThis.clearTimeout=id=>timers.delete(id);
 globalThis.performance={now:()=>now};globalThis.matchMedia=()=>({matches:false});
 globalThis.document={createElement:()=>({className:'',setAttribute(){},append(){},remove(){},animate(frames,options){shown++;assert.equal(options.duration,2000);return{finished:new Promise(()=>{}),cancel(){}};}})};
 const card={dataset:{cardUid:'district'},isConnected:true,getClientRects:()=>[{}],classList:{add(){},remove(){}},append(){}};
 const root={querySelectorAll:()=>[card]},game={turn:1,triggerEvents:[{sequence:1,visualUid:'district'}]};
 try{
  showPassiveTriggers(game,root);assert.equal(shown,0);assert.equal([...timers.values()][0].delay,openingEffectDelay);
  showPassiveTriggers(game,root);assert.equal(timers.size,1);
  now=300;releasePassiveMotion();assert.equal(timers.size,0);showPassiveTriggers(game,root);assert.equal([...timers.values()][0].delay,600);
  now=900;const timer=[...timers.values()][0];timers.clear();timer.fn();assert.equal(shown,1);
  releasePassiveMotion();showPassiveTriggers(game,root);assert.equal(timers.size,0);assert.equal(shown,1);
  game.turn=2;game.triggerEvents.push({sequence:2,visualUid:'district'});showPassiveTriggers(game,root);assert.equal(shown,2);assert.equal(timers.size,0);
 }finally{releasePassiveMotion();Object.assign(globalThis,previous);}
});
