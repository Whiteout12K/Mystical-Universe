import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog,deckPresets} from '../webpages/apps/tcg/shared/cards.js';
import {effectTemplate} from '../webpages/apps/tcg/shared/effects.js';
import {statusCodex,statusHas} from '../webpages/apps/tcg/shared/status-codex.js';
import {addStatus} from '../webpages/apps/tcg/shared/modifiers.js';
import {createGame,activateAbility,abilityTargets,abilityChoices,targetedAttackTargets,attack,legalTargets,defend,damagePreview,resolveAreaAttack,endTurn} from '../webpages/apps/tcg/game/engine.js';

const id='invisible-fixture';
const action=(name,type,target='enemy-character',extra={})=>({id:name,trigger:'activated',target,limit:'none',effects:[{type,...extra}]});
function fixture(run){
 catalog[id]={id,name:'Visibility fixture',type:'character',affinity:'water',hp:100,atk:5,def:0,int:0,cost:{},abilities:[
  action('damage','damage','enemy-character',{amount:2}),action('heal','heal','character',{amount:2}),
  action('bounce','return-hand','character'),action('attachments','return-all-hand','character'),
  {...action('group-bounce','return-all-hand','all-enemies'),targetFilter:{id}},
  action('area','damage','all-enemies',{amount:2}),
  {id:'step',trigger:'activated',target:'self',limit:'none',effects:[{type:'heal',amount:1},{type:'damage',amount:1,target:'enemy-character'}]}
 ],attacks:[{id:'chosen',targeted:true,affinity:'water',bonus:0},{id:'normal',affinity:'water',bonus:0},{id:'area',affinity:'water',pattern:'enemy-characters',bonus:0}]};
 const g=createGame(deckPresets.slice(0,2),()=>0.5);
 let serial=0;const unit=()=>({uid:'visibility-'+(++serial),id,hp:100,rested:false,attacked:false,blocked:false,skills:[],equipment:[],modifiers:[],statuses:[],abilityUses:{}});
 const source=unit(),hidden=unit(),visible=unit();g.players[0].characters.push(source);g.players[1].characters.push(hidden,visible);
 addStatus(hidden,effectTemplate('status:invisible'),source);
 try{return run(g,source,hidden,visible,unit);}finally{delete catalog[id];}
}
test('Invisible is editable data, excludes chosen enemy targets, and still allows allied support',()=>fixture((g,source,hidden,visible)=>{
 assert(statusHas(hidden,'prevent-targeting'));assert(statusHas(hidden,'prevent-return-hand'));
 assert.equal(statusCodex.invisible.kind,'buff');
 const abilities=catalog[id].abilities;
 assert(!targetedAttackTargets(g).includes(hidden));assert(targetedAttackTargets(g).includes(visible));
 assert(!abilityTargets(g,source.uid,abilities[0]).includes(hidden));
 assert.throws(()=>activateAbility(g,source.uid,'damage',{targetUid:hidden.uid}));
 assert.throws(()=>attack(g,source.uid,'card:chosen',{targetUid:hidden.uid}));assert.equal(source.attacked,false);
 const options=abilityChoices(g,source.uid,abilities.find(a=>a.id==='step')).find(c=>c.key==='target:1').options;
 assert(!options.some(([uid])=>uid===hidden.uid));
 assert.throws(()=>activateAbility(g,source.uid,'step',{choices:{'target:1':hidden.uid}}));
 g.active=1;hidden.hp=90;
 assert(abilityTargets(g,visible.uid,abilities.find(a=>a.id==='heal')).includes(hidden));
 activateAbility(g,visible.uid,'heal',{targetUid:hidden.uid});assert.equal(hidden.hp,92);
 for(const ability of ['bounce','attachments'])assert.throws(()=>activateAbility(g,visible.uid,ability,{targetUid:hidden.uid}));
 assert(g.players[1].characters.includes(hidden));
}));
test('Invisible cannot be bounced by untargeted group effects, but still takes area damage',()=>fixture((g,source,hidden,visible)=>{
 activateAbility(g,source.uid,'area');assert.equal(hidden.hp,98);assert.equal(visible.hp,98);
 activateAbility(g,source.uid,'group-bounce');
 assert(g.players[1].characters.includes(hidden));assert(!g.players[1].characters.includes(visible));
 assert.match(g.log.at(-1).message,/cannot be returned to hand/);
}));
test('Invisible can volunteer as a blocker and can be hit by an area attack',()=>fixture((g,source,hidden)=>{
 attack(g,source.uid,'card:normal');assert(legalTargets(g).includes(hidden));const blocked=damagePreview(g,hidden);assert(blocked>0);defend(g,hidden.uid);assert.equal(hidden.hp,100-blocked);
 source.rested=false;source.attacked=false;
 attack(g,source.uid,'card:area');assert(g.pending.areaTargets.includes(hidden.uid));const area=damagePreview(g,hidden);assert(area>0);resolveAreaAttack(g);assert.equal(hidden.hp,100-blocked-area);
}));
test('Invisible expires normally and its protections then disappear',()=>fixture((g,source,hidden)=>{
 for(let i=0;i<4;i++)endTurn(g);
 assert(!hidden.statuses.some(s=>s.id==='invisible'));assert(targetedAttackTargets(g).includes(hidden));
 assert(abilityTargets(g,source.uid,catalog[id].abilities[0]).includes(hidden));
}));
