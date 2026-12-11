import test from 'node:test';import assert from 'node:assert/strict';
import {defaultDeck,catalog,cards,deckPresets,cardDatabase,normalizeCard} from '../shared/cards.js';
import {readDecks,saveDeck,deleteDeck,deckAnalysis,matchingCards} from './deck-tools.js';
import {logTurns} from './battle-log.js';
import {createGame,validateDeck,pay,play,equip,attack,defend,legalTargets,endTurn,dp,stats,rest,summonBlessing,attachSummonGift,activateAbility,abilityState,attachmentChoices,resolveOpening} from './engine.js';
const duel=()=>createGame([{name:'One',leader:'avery',district:'regnum'},{name:'Two',leader:'kaden',district:'agency'}],()=>.4);
const effectState=(g,c,id)=>abilityState(g,c,catalog[c.id].abilities.find(a=>a.id===id));
const strike=(g,uid)=>{const c=g.players[g.active].characters.find(c=>c.uid===uid);if(!c.skills.length)c.skills.push({uid:'test-gale-'+uid,id:'skill-gale'});attack(g,uid,c.skills[0].uid);};

test('all deck presets are legal, include their leader and have exactly forty total cards',()=>{for(const d of deckPresets){assert.equal(validateDeck(d.deck,d.leader),'',d.name);assert.equal(d.deck.length,39);assert.equal(catalog[d.district].type,'district');}});

test('saved decks overwrite without history, duplicate independently and recover from invalid storage',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)},base=deckPresets[0];
 const saved=saveDeck(storage,base,{name:'Covenant'});saveDeck(storage,{...base,district:'agency'},{id:saved.id,name:'Revised'});assert.equal(readDecks(storage).length,1);assert.equal(readDecks(storage)[0].district,'agency');
 const copy=saveDeck(storage,base,{name:'Copy'});assert.notEqual(saved.id,copy.id);assert.equal(readDecks(storage).length,2);deleteDeck(storage,saved.id);assert.equal(readDecks(storage)[0].id,copy.id);
 const before=[...values.values()][0];assert.throws(()=>saveDeck(storage,{...base,deck:[]}),/40/);assert.equal([...values.values()][0],before);
 const key=[...values.keys()][0];values.set(key,'bad json');assert.deepEqual(readDecks(storage),[]);values.set(key,JSON.stringify([{id:'bad',name:'Bad',leader:'avery',district:'regnum',deck:['__proto__']}]));assert.deepEqual(readDecks(storage),[]);
 assert.deepEqual(readDecks({getItem:()=>{throw Error('disabled');}}),[]);
});

test('optional opening redraw preserves every card, replaces before shuffling and never reveals choices',()=>{
 const config=[{name:'One',leader:'avery',district:'regnum'},{name:'Two',leader:'kaden',district:'agency'}],g=createGame(config,()=>.4,{mulligan:true}),p=g.players[0],before=[...p.hand,...p.deck].sort(),replacements=p.deck.slice(0,2);
 assert.equal(g.turn,0);assert.equal(g.phase,'opening');assert.throws(()=>endTurn(g),/opening/);assert.throws(()=>play(g,0),/opening/);assert.throws(()=>resolveOpening(g,[1,1]),/valid/);
 resolveOpening(g,[1,3]);assert.deepEqual([p.hand[1],p.hand[3]],replacements);assert.equal(p.hand.length,7);assert.equal(p.deck.length,31);assert.deepEqual([...p.hand,...p.deck].sort(),before);assert.equal(g.openingPlayer,1);assert.equal(g.turn,0);assert.equal(g.log[0].message,'One replaces 2 opening cards.');assert(!Object.hasOwn(g.log[0],'cardId'));
 resolveOpening(g);assert.equal(g.phase,'play');assert.equal(g.turn,1);assert.equal(g.active,0);assert.equal(p.hand.length,7);assert.equal(p.drawSerial,0);assert.throws(()=>resolveOpening(g),/settled/);endTurn(g);assert.equal(g.players[1].hand.length,8);
});
test('an alternate starting player keeps the first-turn draw exception and private redraw order',()=>{
 const config=[{leader:'avery',district:'regnum'},{leader:'kaden',district:'agency'}],g=createGame(config,()=>.4,{startingPlayer:1,mulligan:true});assert.equal(g.openingPlayer,1);resolveOpening(g);assert.equal(g.openingPlayer,0);resolveOpening(g);assert.equal(g.active,1);assert.equal(g.players[1].hand.length,7);endTurn(g);assert.equal(g.active,0);assert.equal(g.players[0].hand.length,8);
 const direct=createGame(config,()=>.4,{startingPlayer:1});assert.equal(direct.active,1);assert.equal(direct.players[1].hand.length,7);assert.throws(()=>createGame(config,Math.random,{startingPlayer:2}),/starting/);
});

test('mana costs require colored mana and failed payments are atomic',()=>{const p={colorless:3,water:2};assert.equal(pay(p,{fire:1}),false);assert.deepEqual(p,{colorless:3,water:2});assert.equal(pay(p,{water:1,colorless:4}),true);assert.equal(Object.values(p).reduce((a,b)=>a+b),0);});

test('defeating either the leader or district ends the match immediately',()=>{
 for(const type of ['leader','district']){const g=duel(),p=g.players[0],enemy=g.players[1],target=type==='leader'?enemy.characters[0]:enemy.district;target.hp=1;strike(g,p.characters[0].uid);defend(g,target.uid);
  assert.equal(g.winner,0,type);assert.equal(g.pending,null);assert.equal(target.hp,0);assert.match(g.log.at(-1).message,new RegExp('opposing '+type));assert.deepEqual(legalTargets(g),[]);assert.equal(enemy.discard.at(-1),target.id);assert.deepEqual(p.discard,[]);
  assert(type==='leader'?enemy.district.hp>0:enemy.characters[0].hp>0);const logLength=g.log.length;
  assert.throws(()=>endTurn(g),/ended/);assert.throws(()=>play(g,0),/ended/);assert.throws(()=>attack(g,p.characters[0].uid),/ended/);assert.throws(()=>defend(g,target.uid),/No attack/);assert.equal(g.log.length,logLength);
 }
});

test('characters and leaders cannot attack without an attack source',()=>{const g=duel(),c=g.players[0].characters[0];assert.throws(()=>attack(g,c.uid),/required/);assert.equal(c.attacked,false);assert.equal(g.pending,null);assert.throws(()=>attack(g,c.uid,'unknown'),/required/);});

test('equipped-item effects target their owner and keep their own activation limits',()=>{
 const id='generic-artifact';catalog[id]={id,name:'Example Artifact',type:'equipment',subtype:'artifact',cost:{},abilities:[{id:'recover',trigger:'activated',effects:[{type:'heal',amount:2}]}]};
 try{const g=duel(),p=g.players[0],c=p.characters[0];p.hand=[id];play(g,0);equip(g,p.armory[0].uid,c.uid);c.hp=5;const item=c.equipment[0];activateAbility(g,item.uid,'recover');assert.equal(c.hp,7);assert.throws(()=>activateAbility(g,item.uid,'recover'),/used/);assert.equal(c.abilityUses.recover,undefined);}finally{delete catalog[id];}
});

test('ability descriptions and trigger labels use values from data',async()=>{
 const {abilityText,triggerLabel}=await import('../shared/abilities.js');assert.equal(triggerLabel('on_summon'),'On Summon');assert.equal(triggerLabel('on damage'),'On Damage');assert.equal(triggerLabel('guard'),'Passive Effect');
 assert.match(abilityText({target:'ally',effects:[{type:'buff',stats:{atk:7,def:2}}]}),/another ally \+7 ATK and \+2 DEF/);
 assert.match(abilityText({exhaust:true,effects:[{type:'mana',amounts:{water:4}}]}),/Rest self.*4 \[Water\]/);
});

test('End Turn only commits on a confirming second press and reset cancels intent',async()=>{
 const {confirmTurn}=await import('./turn-confirm.js'),classes=new Set(),attrs={};
 const button={textContent:'End Turn →',classList:{add:c=>classes.add(c),remove:c=>classes.delete(c)},setAttribute:(key,value)=>{attrs[key]=value;}};
 let committed=0;const reset=confirmTurn(button,()=>committed++);
 button.onclick();assert.equal(committed,0);assert.equal(button.textContent,'Confirm End Turn');assert.equal(classes.has('tcg-turn-armed'),true);
 reset();button.onclick();assert.equal(committed,0);button.onclick();assert.equal(committed,1);assert.equal(button.textContent,'End Turn →');assert.equal(classes.has('tcg-turn-armed'),false);reset();
});

test('End Turn confirmation expires instead of committing a later stray tap',async()=>{
 const {confirmTurn}=await import('./turn-confirm.js'),button={textContent:'End Turn →',classList:{add(){},remove(){}},setAttribute(){}};let committed=0;
 const reset=confirmTurn(button,()=>committed++,{timeout:5});button.onclick();await new Promise(resolve=>setTimeout(resolve,20));assert.equal(button.textContent,'End Turn →');button.onclick();assert.equal(committed,0);reset();
});

test('only the starting player skips their opening draw; subsequent turns draw once with bounded cues',()=>{
 const g=duel(),[a,b]=g.players;assert.equal(a.hand.length,7);assert.equal(a.drawSerial,0);assert.deepEqual(a.drawEvents,[]);assert.equal(b.hand.length,7);assert.equal(b.drawSerial,0);
 endTurn(g);assert.equal(b.hand.length,8);assert.equal(b.drawSerial,1);assert.deepEqual(b.drawEvents,[{sequence:1,index:7}]);assert.equal(a.hand.length,7);
 endTurn(g);assert.equal(a.hand.length,8);assert.equal(a.drawSerial,1);assert.deepEqual(a.drawEvents,[{sequence:1,index:7}]);assert.equal(b.hand.length,8);
 for(let i=0;i<36;i++)endTurn(g);assert(a.drawEvents.length<=16);assert(b.drawEvents.length<=16);
 const total=a.hand.length+a.deck.length;while(a.deck.length||b.deck.length)endTurn(g);assert.equal(a.hand.length,total);assert.equal(a.deck.length,0);assert.doesNotThrow(()=>{endTurn(g);endTurn(g);});
});


test('action cost labels omit zero prices and use bracketed affinity names',async()=>{
 const {manaCostParts}=await import('../shared/abilities.js');assert.deepEqual(manaCostParts(),[]);assert.deepEqual(manaCostParts({light:0,colorless:0}),[]);assert.deepEqual(manaCostParts({colorless:2,light:1}),['2 [Colorless]','1 [Light]']);
});


test('equipment healing cues the equipped character while retaining the item as source',()=>{
 const g=duel(),p=g.players[0],c=p.characters[0];c.hp=4;p.hand=['artifact-aegis'];play(g,0);const item=p.armory[0],serial=g.triggerSerial;equip(g,item.uid,c.uid);
 assert.equal(c.hp,6);assert(g.triggerEvents.some(event=>event.sequence>serial&&event.sourceUid===item.uid&&event.visualUid===c.uid&&event.trigger==='on-equip'));
});

test('automatic summon effects produce cues and passive history stays bounded',()=>{
 // Any character whose summon draw is automatic (read from the live cards).
 const drawer=Object.values(catalog).find(c=>c.type==='character'&&c.summonDraw);const g=duel(),p=g.players[0];for(const k of Object.keys(drawer.cost||{}))p.mana[k]=(p.mana[k]||0)+drawer.cost[k];p.hand=[drawer.id];const serial=g.triggerSerial;play(g,0);const ted=p.characters.at(-1);
 assert(g.triggerEvents.some(event=>event.sequence>serial&&event.sourceUid===ted.uid&&event.trigger==='on-summon'));
 for(let i=0;i<80;i++)endTurn(g);assert(g.triggerSerial>32);assert.equal(g.triggerEvents.length,32);
});
