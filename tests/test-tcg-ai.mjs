import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog,deckPresets} from '../webpages/apps/tcg/shared/cards.js';
import {createGame,attack,legalTargets} from '../webpages/apps/tcg/game/engine.js';
import {chooseAIAction,applyAIAction,aiDefender} from '../webpages/apps/tcg/game/ai.js';
const configs=()=>deckPresets.slice(0,2).map((d,i)=>({...d,name:i?'AI':'Human'}));
const decision=a=>({kind:a.kind,uid:a.uid,index:a.index,targetUid:a.targetUid,abilityId:a.abilityId});
test('AI planning leaves live state untouched and does not base its choice on the other hand',()=>{
 const g=createGame(configs(),()=>.4,{startingPlayer:1}),before=structuredClone(g),action=chooseAIAction(g);
 assert.deepEqual(g,before);assert.notEqual(action.kind,'end');
 g.players[0].hand=['skill-inferno','weapon-axe'];assert.deepEqual(decision(chooseAIAction(g)),decision(action));
 applyAIAction(g,action);assert.notDeepEqual(g,before);
});
test('AI defends legally and avoids sacrificing its leader when another recipient survives',()=>{
 const g=createGame([{leader:'pyrus',district:'regnum'},{leader:'kaden',district:'agency'}],()=>.4);
 g.players[1].characters[0].hp=1;g.players[0].characters[0].tempAtk=10;attack(g,g.players[0].characters[0].uid,'card:'+catalog.pyrus.attacks[0].id,{targetCount:1});
 const chosen=aiDefender(g);assert.ok(legalTargets(g).includes(chosen));assert.equal(chosen.leader,false);
 applyAIAction(g,chooseAIAction(g));assert.equal(g.pending,null);assert.equal(g.winner,null);
});
test('AI completes opening choices and rejects incompatible skill attachment',()=>{
 const g=createGame(configs(),()=>.4,{mulligan:true});applyAIAction(g,chooseAIAction(g));applyAIAction(g,chooseAIAction(g));assert.equal(g.phase,'play');
 const h=createGame(configs(),()=>.4,{startingPlayer:1});h.players[1].hand=['skill-radiance'];h.players[1].mana={light:20,colorless:20};
 const action=chooseAIAction(h);assert.notEqual(action.kind,'play');applyAIAction(h,action);
 assert.equal(h.players[1].characters[0].skills.length,0);
});
test('all preset matchups advance through legal bounded turns without getting stuck',()=>{
 for(const preset of deckPresets){
  const g=createGame([{...deckPresets[0],name:'A'},{...preset,name:'B'}],()=>.37);let turn=-1,steps=0,used=new Set(),actions=0;
  while(g.winner===null&&g.turn<24&&actions<800){
   if(turn!==g.turn){turn=g.turn;steps=0;used=new Set();}
   const action=steps>=32&&!g.pending?{kind:'end'}:chooseAIAction(g,{used});assert.ok(action);applyAIAction(g,action);if(action.key)used.add(action.key);steps++;actions++;
  }
  assert.ok(g.winner!==null||g.turn>=24,preset.name+' stalled');assert.ok(actions<800);
 }
});

// Regnum Academy's INT ranks can make a defender too tough for a test attack to be worth it;
// these tests are about move choice, so the aura is switched off while they run.
const withoutAuras=(id,run)=>{const saved=catalog[id].abilities;catalog[id].abilities=saved.filter(a=>a.trigger!=='while-active');try{return run();}finally{catalog[id].abilities=saved;}};
test('an available attack is preferred over channeling away the same action',()=>withoutAuras('regnum',()=>{
 const previous=catalog.kaden.abilities;catalog.kaden.abilities=previous.filter(a=>a.id==='channel');
 try{const g=createGame([{leader:'pyrus',district:'regnum'},{leader:'kaden',district:'agency'}],()=>.4,{startingPlayer:1});
 g.players[1].hand=[];g.players[1].characters[0].skills.push({...structuredClone(g.players[1].characters[0]),uid:'frost-attack',id:'skill-frost',skills:[],equipment:[]});const used=new Set();let sawAttack=false;
 for(let i=0;i<8;i++){const action=chooseAIAction(g,{used});if(action.kind==='attack'){sawAttack=true;break;}if(action.kind==='end')break;applyAIAction(g,action);if(action.key)used.add(action.key);}
 assert.equal(sawAttack,true);
 }finally{catalog.kaden.abilities=previous;}
}));

test('AI attaches an affordable matching attack skill and uses it before ending the turn',()=>withoutAuras('regnum',()=>{
 const opponent={leader:'pyrus',district:'regnum'},starter=configs()[1];
 const definition=catalog[starter.leader],previous=definition.abilities;
 // Isolate the attach-and-attack sequence from competing control and summon effects.
 definition.abilities=[];
 try{
  const g=createGame([opponent,starter],()=>.4,{startingPlayer:1}),p=g.players[1];
  const skillId='skill-frost',leader=p.characters[0],used=new Set();
  p.hand=[skillId];p.mana={water:8,colorless:8};
  const attach=chooseAIAction(g,{used});assert.equal(attach.kind,'play');
  applyAIAction(g,attach);if(attach.key)used.add(attach.key);
  assert.equal(leader.skills[0]?.id,skillId);
  const strike=chooseAIAction(g,{used});assert.equal(strike.kind,'attack');
  assert.equal(strike.attackId,leader.skills[0].uid);
  applyAIAction(g,strike);
 }finally{definition.abilities=previous;}
}));
test('AI prepares equipment and equips it instead of wasting an otherwise useful turn',async()=>{
 const {cardAbilities}=await import('../webpages/apps/tcg/shared/abilities.js');
 const g=createGame(configs(),()=>.4),p=g.players[g.active];
 for(const card of [p.district,...p.characters])for(const ability of cardAbilities(catalog[card.id]))card.abilityUses[ability.id]=ability.limit==='turn'?g.turn:true;
 // Unlimited rest abilities ignore abilityUses; keep them unavailable in this equipment-only scenario.
 for(const card of [p.district,...p.characters])card.rested=true;
 p.hand=['weapon-axe'];p.mana={colorless:4,light:1,water:1};
 const first=chooseAIAction(g);assert.equal(first.kind,'play');applyAIAction(g,first);
 const second=chooseAIAction(g);assert.equal(second.kind,'equip');applyAIAction(g,second);
 assert.equal(p.armory.length,0);assert.equal(p.characters[0].equipment[0].id,'weapon-axe');
});
