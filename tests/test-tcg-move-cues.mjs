import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,definition} from '../webpages/apps/tcg/game/engine.js';
import {describeMove,moveHoldMs} from '../webpages/apps/tcg/game/move-cues.js';
import {stageFieldCard,animateField,releaseFieldMotion} from '../webpages/apps/tcg/game/field-motion.js';
test('move messages name the played card, attachment target and exact payment',()=>{
 const g=createGame([{name:'You',leader:'avery',district:'regnum'},{name:'Rival',leader:'kaden',district:'agency'}],()=>.4);g.players[0].hand=['skill-radiance'];
 const target=g.players[0].characters[0],cue=describeMove(g,{kind:'play',index:0,targetUid:target.uid,payment:{light:1,colorless:2}},0);
 assert.match(cue.text,/attaches Radiant Strike → Avery Obtainia/);assert.match(cue.text,/Pays 1 \[Light\] \+ 2 \[Colorless\]/);assert.equal(cue.targetUid,target.uid);assert.ok(moveHoldMs>=2000);
});
test('identical minion faces reuse a stable definition for their session card image',()=>{
 assert.equal(definition({minion:{hp:3,def:1,atk:0}}),definition({minion:{hp:3,def:1,atk:0}}));
 assert.notEqual(definition({minion:{hp:3,def:1,atk:0}}),definition({minion:{hp:4,def:1,atk:0}}));
});
test('entering cards stay hidden until positioning settles, including during stagger delay',()=>{
 const saved={requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame,matchMedia:globalThis.matchMedia};const queue=new Map();let id=0,played=0,tracked=0;
 globalThis.requestAnimationFrame=fn=>{queue.set(++id,fn);return id;};globalThis.cancelAnimationFrame=n=>queue.delete(n);globalThis.matchMedia=()=>({matches:false});
 const card={dataset:{cardUid:'new'},style:{removeProperty(key){delete this[key];}},closest:()=>null,animate(frames,options){played++;assert.equal(frames[0].opacity,0);assert.equal(options.fill,'backwards');assert.ok(options.duration>=600);return{finished:new Promise(()=>{}),cancel(){}};}},game={players:[{district:{uid:'new',hp:20},characters:[],locations:[]}]},root={isConnected:true,querySelectorAll:()=>[card]};
 const flush=()=>{for(const [n,fn]of [...queue]){queue.delete(n);fn();}};
 try{stageFieldCard(game,card,'new');assert.equal(card.style.opacity,'0');animateField(game,root,{onFrame:()=>tracked++});flush();assert.equal(card.style.opacity,'0');flush();assert.equal(card.style.opacity,undefined);assert.equal(played,1);flush();assert.ok(tracked>0,'Indicators track moving entry cards');}
 finally{releaseFieldMotion();Object.assign(globalThis,saved);}
});
