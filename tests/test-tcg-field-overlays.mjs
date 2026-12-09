import test from 'node:test';
import assert from 'node:assert/strict';
import {statusPosition} from '../webpages/apps/tcg/game/overlay-layout.js';
import {createGame,attack,defend,legalTargets,canBlock} from '../webpages/apps/tcg/game/engine.js';
import {catalog} from '../webpages/apps/tcg/shared/cards.js';
test('long labels extend beyond cards and stay inside mobile viewport',()=>{
 const screen={left:0,top:0,right:390,bottom:844};
 for(const x of [-20,0,160,350]){const p=statusPosition({left:x,right:x+80,top:10,bottom:130,width:80},{width:310,height:44},screen);assert(p.left>=6);assert(p.left+310<=384);assert(p.top>=6);assert.equal(p.maxWidth,378);assert(p.visible);}
 const p=statusPosition({left:150,right:230,top:400,bottom:520,width:80},{width:900,height:70},screen);assert.equal(p.left,6);assert.equal(p.maxWidth,378);
});
test('a living eligible blocker can block multiple separate attacks',()=>{
 const g=createGame([{leader:'pyrus',district:'regnum'},{leader:'kaden',district:'agency'}],()=>.4),a=g.players[0].characters[0],b=g.players[1].characters[0];
 b.hp=100;const id='card:'+catalog.pyrus.attacks[0].id;
 for(let i=0;i<3;i++){a.attacked=false;a.rested=false;attack(g,a.uid,id,{targetCount:1});assert(legalTargets(g).some(c=>c.uid===b.uid));defend(g,b.uid);assert(b.hp>0);assert.equal(g.pending,null);assert(canBlock(b));}
 b.rested=true;assert.equal(canBlock(b),false);b.rested=false;b.hp=0;assert.equal(canBlock(b),false);
});
