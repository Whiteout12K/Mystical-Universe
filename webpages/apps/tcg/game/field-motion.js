import {formatText} from '../shared/formatter.js';
import {floatBattleFeedback,scheduleBattleFeedback} from './battle-feedback.js';
import {damageImpact} from './damage-feedback.js';
import {emphasizeCard} from './card-feedback.js';
// Compare public field state, so redraws and device handoffs never replay actions.
const histories=new WeakMap(),animations=new Set(),moving=new Set(),frames=new Set();let onMotionFrame=null;
function frame(fn){const id=requestAnimationFrame(()=>{frames.delete(id);fn();});frames.add(id);}
function track(){onMotionFrame?.();if(moving.size)frame(track);}
function animate(element,keyframes,options,cleanup=()=>{},movesCard=false){
 const animation=element.animate(keyframes,options);animations.add(animation);if(movesCard&&onMotionFrame){moving.add(animation);if(moving.size===1)frame(track);}
 animation.finished.catch(()=>{}).finally(()=>{animations.delete(animation);moving.delete(animation);cleanup();onMotionFrame?.();});
}
export function releaseFieldMotion(){
 for(const id of frames)cancelAnimationFrame(id);frames.clear();
 for(const animation of animations)animation.cancel();animations.clear();moving.clear();
}
export function fieldChanges(previous,players){
 const current=new Map(),changes=[];
 for(const player of players)for(const card of [player.district,...player.characters,...player.locations]){
  const state={damageSerial:card.lastDamage?.serial||0,hp:card.hp,rested:!!card.rested,attachments:(card.skills||[]).length+(card.equipment||[]).length,effects:JSON.stringify([card.modifiers||[],card.statuses||[]]),attacked:!!card.attacked};current.set(card.uid,state);
  const old=previous?.get(card.uid);
  if(!old)changes.push({uid:card.uid,kind:'enter'});
  else if(old.hp!==state.hp)changes.push({uid:card.uid,kind:state.hp<old.hp?'damage':'heal',amount:state.hp-old.hp,...(state.hp<old.hp&&state.damageSerial!==old.damageSerial?{affinity:card.lastDamage?.affinity}: {})});
  else if(state.damageSerial!==old.damageSerial){changes.push({uid:card.uid,kind:'damage',amount:-card.lastDamage.amount,affinity:card.lastDamage.affinity},{uid:card.uid,kind:'heal',amount:card.lastDamage.amount});}
  else if(old.rested!==state.rested)changes.push({uid:card.uid,kind:state.rested?'rest':'ready'});
  else if(old.attacked!==state.attacked&&state.attacked)changes.push({uid:card.uid,kind:'attack'});
  else if(old.attachments!==state.attachments||old.effects!==state.effects)changes.push({uid:card.uid,kind:'effect'});
 }
 return{current,changes};
}
export function stageFieldCard(game,card,uid){if(!histories.get(game)?.has(uid))card.style.opacity='0';}
export function animateField(game,root,{onFrame=null}={}){
 onMotionFrame=()=>{onFrame?.();scheduleBattleFeedback();};
 // Two frames let the shared field positioning and hand layout settle first.
 frame(()=>frame(()=>{
  if(!root.isConnected)return;
  const {current,changes}=fieldChanges(histories.get(game),game.players);histories.set(game,current);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cards=new Map([...root.querySelectorAll('.tcg-free-field > [data-card-uid]')].map(card=>[card.dataset.cardUid,card]));
  let index=0;
  for(const change of changes){
   const card=cards.get(change.uid);if(!card)continue;if(card.style)card.style.removeProperty('opacity');if(index>=8)continue;
   const opponent=card.closest('.tcg-board-opponent'),delay=change.kind==='enter'?index*90:0;index++;
   if(change.kind==='enter'){
    animate(card,reduced?[{opacity:.5},{opacity:1}]:[{translate:'0 '+(opponent?'-64px':'70px'),scale:.94,opacity:0},{translate:'0 0',scale:1,opacity:1}],{duration:reduced?100:680,delay:reduced?0:delay,fill:'backwards',easing:'cubic-bezier(.22,.7,.25,1)'},()=>{},true);
   }else if(change.kind==='damage'||change.kind==='heal'){
    if(change.kind==='damage')damageImpact(card,change.affinity,animate,{reduced});
    if(!reduced)animate(card,change.kind==='damage'?[{translate:'0 0'},{translate:'-4px 0',offset:.25},{translate:'4px 0',offset:.6},{translate:'0 0'}]:[{scale:1},{scale:1.035},{scale:1}],{duration:340,easing:'ease-out'},()=>{},true);
    const restore=emphasizeCard(card),label=document.createElement('span');label.className='tcg-field-delta is-'+change.kind;formatText(label,(change.amount>0?'+':'−')+Math.abs(change.amount)+(change.kind==='heal'?' HP healed':' HP damage'));label.setAttribute('aria-hidden','true');const releaseLabel=floatBattleFeedback(card,label);
    animate(label,reduced?[{opacity:1},{opacity:0}]:[{opacity:0,translate:'0 6px'},{opacity:1,translate:'0 -5px',offset:.15},{opacity:1,translate:'0 -14px',offset:.7},{opacity:0,translate:'0 -24px'}],{duration:reduced?800:2300,easing:'ease-out'},()=>{releaseLabel();restore();});
   }else if(!reduced){
    const restore=emphasizeCard(card);animate(card,change.kind==='attack'?[{translate:'0 0'},{translate:'0 '+(opponent?'10px':'-10px')},{translate:'0 0'}]:[{scale:1},{scale:change.kind==='rest'?.96:1.04},{scale:1}],{duration:420,easing:'ease-out'},restore,true);
   }
  }
 }));
}
