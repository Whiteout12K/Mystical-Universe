import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,attackPower,attack,stats,activateAbility} from '../webpages/apps/tcg/game/engine.js';
import {catalog} from '../webpages/apps/tcg/shared/cards.js';
import {recordLog} from '../webpages/apps/tcg/game/battle-log.js';
import {addModifier} from '../webpages/apps/tcg/shared/modifiers.js';

test('attack label calculation equals resolved power with live buffs, printed bonus and elemental bonus',()=>{
 const g=createGame([{leader:'pyrus',district:'regnum'},{leader:'kaden',district:'agency'}],()=>.4),p=g.players[0],c=p.characters[0],d=catalog.pyrus.attacks[0];
 c.tempAtk=3;addModifier(c,{kind:'stats',stats:{atk:2}},0);addModifier(c,{kind:'element',affinity:d.affinity||catalog.pyrus.affinity,amount:4},0);
 const expected=stats(p,c).atk+(d.bonus||0)+4;assert.equal(attackPower(p,c,d),expected);
 attack(g,c.uid,'card:'+d.id,{targetCount:1});assert.equal(g.pending.power,expected);
});
test('battle log links damage and reactions to their parent without indenting the next player action',()=>{
 const g={turn:1,active:0,log:[]};const root=recordLog(g,'Attack','Attack');const damage=recordLog(g,'Damage','Damage');
 assert.equal(damage.depth,1);assert.equal(damage.parentId,root.id);
 g.ruleQueue={running:true};const reaction=recordLog(g,'Ability','Reaction',{reaction:true});assert.equal(reaction.depth,2);assert.equal(reaction.parentId,damage.id);
 g.ruleQueue.running=false;const next=recordLog(g,'Ability','Manual activation');assert.equal(next.depth,0);assert.equal(next.parentId,null);
 g.turn++;const turn=recordLog(g,'Turn','Next turn');assert.equal(turn.depth,0);
});
test('touch hand scrub selects across cards, opens only on release, and cancels safely',async()=>{
 globalThis.ResizeObserver=class{observe(){}disconnect(){}};
 const {fanHand,releaseHands}=await import('../webpages/apps/tcg/game/hand-fan.js');
 class Card extends EventTarget{constructor(x){super();this.x=x;const names=new Set();this.classList={add:n=>names.add(n),remove:n=>names.delete(n),contains:n=>names.has(n)};}getBoundingClientRect(){return {left:this.x,width:70};}}
 const cards=[new Card(0),new Card(50),new Card(100)],row=new EventTarget();row.querySelectorAll=()=>cards;row.setPointerCapture=()=>{};row.hasPointerCapture=()=>false;
 let opens=[0,0,0];cards.forEach((card,i)=>card.addEventListener('tcg-inspect',()=>opens[i]++));
 fanHand(row);
 const send=(type,x)=>{const e=new Event(type,{cancelable:true});Object.assign(e,{pointerType:'touch',isPrimary:true,pointerId:1,clientX:x,clientY:0});Object.defineProperty(e,'target',{value:{closest:()=>null}});row.dispatchEvent(e);};
 send('pointerdown',35);assert(cards[0].classList.contains('tcg-hand-raised'));send('pointermove',135);assert(cards[2].classList.contains('tcg-hand-raised'));assert.deepEqual(opens,[0,0,0]);
 send('pointerup',135);assert.deepEqual(opens,[0,0,1]);assert(cards.every(c=>!c.classList.contains('tcg-hand-raised')));
 send('pointerdown',85);send('pointercancel',85);assert.deepEqual(opens,[0,0,1]);releaseHands();
});

test('ability is logged before the damage it causes',()=>{
 const old=catalog.pyrus.abilities;catalog.pyrus.abilities=[{id:'test-impact',trigger:'activated',target:'enemy-character',effects:[{type:'damage',amount:1}]}];
 try{const g=createGame([{leader:'pyrus',district:'regnum'},{leader:'kaden',district:'agency'}],()=>.4),source=g.players[0].characters[0],target=g.players[1].characters[0];
 const start=g.log.length;activateAbility(g,source.uid,'test-impact',{targetUid:target.uid});const entries=g.log.slice(start);assert.equal(entries[0].type,'Ability');assert.equal(entries[1].type,'Damage');assert.equal(entries[1].parentId,entries[0].id);assert.equal(entries[1].depth,1);
 }finally{catalog.pyrus.abilities=old;}
});

test('opponent vertical positions reflect the owner view without changing saved placement',async()=>{
 const {fieldY}=await import('../webpages/apps/tcg/game/card-layout.js');
 // Cards pushed toward the opponent on your turn remain beside the center line
 // when the same field is shown at the top of the next player's screen.
 assert.equal(fieldY(0,false),0);assert.equal(fieldY(0,true),1);
 assert.equal(fieldY(1,true),0);assert.equal(fieldY(.5,true),.5);
 for(const saved of [0,.15,.8,1])assert(Math.abs(fieldY(fieldY(saved,true),true)-saved)<1e-12);
});
test('both hands use the same upright fan geometry, including a single card',async()=>{
 const {fanPose}=await import('../webpages/apps/tcg/game/card-layout.js');
 assert.deepEqual(fanPose(0,1),{angle:0,drop:0});
 const left=fanPose(0,7),middle=fanPose(3,7),right=fanPose(6,7);
 assert(left.angle<0&&right.angle>0);assert.equal(left.angle,-right.angle);assert.equal(left.drop,right.drop);assert.equal(middle.angle,0);assert.equal(middle.drop,0);assert(left.drop>middle.drop);
});
