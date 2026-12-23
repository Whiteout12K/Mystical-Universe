import {shieldValue} from '../shared/modifiers.js';
import {floatBattleFeedback,scheduleBattleFeedback} from './battle-feedback.js';
import {damageImpact} from './damage-feedback.js';
import {emphasizeCard} from './card-feedback.js';

const histories=new WeakMap(),animations=new Set(),moving=new Set();
const fieldSelector='.tcg-free-field > [data-card-uid], .tcg-shared-spell[data-card-uid]';
const ease='cubic-bezier(.2,.72,.28,1)';
let tracking=0,onMotionFrame=null;
function track(){
 tracking=0;
 if(moving.size){onMotionFrame?.();tracking=requestAnimationFrame(track);}
}
function animate(element,keyframes,options,cleanup=()=>{},movesCard=false){
 const animation=element.animate(keyframes,options);
 animations.add(animation);
 if(movesCard){moving.add(animation);if(!tracking)tracking=requestAnimationFrame(track);}
 const finish=()=>{animations.delete(animation);moving.delete(animation);cleanup();if(movesCard)onMotionFrame?.();};
 animation.finished.then(finish,finish);
}
export function releaseFieldMotion(){
 if(tracking)cancelAnimationFrame(tracking);
 tracking=0;onMotionFrame=null;
 for(const animation of animations)animation.cancel();
 animations.clear();moving.clear();
}
const publicField=player=>[player.district,...player.characters,...player.locations,...(player.spells||[])];
export function fieldChanges(previous,players){
 const current=new Map(),changes=[];
 for(const player of players)for(const card of publicField(player)){
  const state={damageSerial:card.lastDamage?.serial||0,hp:card.hp,shield:shieldValue(card),rested:!!card.rested,blockTurn:card.blockTurn,blocks:card.blocksThisTurn||0,attachments:[...(card.skills||[]),...(card.equipment||[])].map(item=>item.uid).join(' '),effects:JSON.stringify([card.modifiers||[],card.statuses||[]]),attacked:!!card.attacked};current.set(card.uid,state);
  const old=previous?.get(card.uid);
  if(!old){changes.push({uid:card.uid,kind:'enter'});continue;}
  const {uid}=card;
  const blocked=state.blocks>0&&(state.blockTurn!==old.blockTurn||state.blocks>old.blocks);
  if(blocked)changes.push({uid,kind:'block'});
  if(state.damageSerial!==old.damageSerial&&card.lastDamage&&state.hp>=old.hp){
   changes.push({uid,kind:'damage',amount:-card.lastDamage.amount,affinity:card.lastDamage.affinity},{uid,kind:'heal',amount:card.lastDamage.amount+state.hp-old.hp});
  }else if(old.hp!==state.hp){
   changes.push({uid,kind:state.hp<old.hp?'damage':'heal',amount:state.hp-old.hp,affinity:state.damageSerial!==old.damageSerial?card.lastDamage?.affinity:undefined});
  }else if(old.attacked!==state.attacked&&state.attacked)changes.push({uid,kind:'attack'});
  else if(old.rested!==state.rested)changes.push({uid,kind:state.rested?'rest':'ready'});
  if(old.shield!==state.shield)changes.push({uid,kind:'shield',amount:state.shield-old.shield});
  if(old.attachments!==state.attachments)changes.push({uid,kind:'attach'});
  else if(old.effects!==state.effects&&old.shield===state.shield&&old.hp===state.hp)changes.push({uid,kind:'effect'});
 }
 return{current,changes};
}

// Capture only outgoing public positions before the field redraw. The departing
// silhouette contains no artwork or card data and never handles input.
export function fieldDepartures(game,root){
 const previous=histories.get(game)?.field;
 if(!previous||matchMedia('(prefers-reduced-motion: reduce)').matches)return [];
 const visible=new Set(game.players.flatMap(publicField).map(card=>card.uid)),rects=[];
 for(const card of root.querySelectorAll(fieldSelector)){
  if(!previous.has(card.dataset.cardUid)||visible.has(card.dataset.cardUid))continue;
  const rect=card.getBoundingClientRect();
  if(rect.width&&rect.height)rects.push(rect);
  if(rects.length===3)break;
 }
 return rects;
}
const pulse=(element,scale=1.09)=>{if(element)animate(element,[{scale:1},{scale,offset:.36},{scale:1}],{duration:240,easing:ease});};
function moveCard(card,kind,opponent){
 const offset=kind==='attack'?(opponent?'18px':'-18px'):kind==='enter'?(opponent?'-26px':'26px'):kind==='ready'?'4px':kind==='rest'?'-4px':'0';
 const frames=kind==='enter'?[{translate:'0 '+offset,scale:.97,opacity:0},{translate:'0 0',scale:1,opacity:1}]:
  kind==='damage'?[{translate:'0 0'},{translate:'-4px 0',offset:.24},{translate:'2px 0',offset:.56},{translate:'0 0'}]:
  [{translate:'0 0',scale:1},{translate:'0 '+offset,scale:kind==='rest'?.97:kind==='block'?1.025:1.035,offset:.34},{translate:'0 0',scale:1}];
 animate(card,frames,{duration:kind==='enter'?320:250,easing:ease},()=>{},true);
}
function floatDelta(card,change,reduced){
 const {kind,amount}=change,label=document.createElement('span'),restore=emphasizeCard(card);
 label.className='tcg-field-delta is-'+kind;label.textContent=(amount>0?'+':'−')+Math.abs(amount)+(kind==='heal'?' HP':kind==='shield'?' Shield':' damage');
 label.setAttribute('aria-hidden','true');const release=floatBattleFeedback(card,label);
 const frames=reduced?[{opacity:1},{opacity:1,offset:.88},{opacity:0}]:[{translate:'0 5px',opacity:.4},{translate:'0 -6px',opacity:1,offset:.18},{translate:'0 -14px',opacity:1,offset:.78},{translate:'0 -22px',opacity:0}];
 animate(label,frames,{duration:reduced?1050:1650,easing:'ease-out'},()=>{release();restore();});
}
export function animateField(game,root,{onFrame=null,owner,status,departures=[]}={}){
 const previous=histories.get(game),{current,changes}=fieldChanges(previous?.field,game.players),player=game.players[owner];
 const visual={field:current,owner,turn:game.turn,mana:{...player?.mana},discard:game.players.map(p=>p.discard?.length||0),armory:player?.armory?.length||0,log:game.logSerial||0};
 histories.set(game,visual);
 onMotionFrame=()=>{onFrame?.();scheduleBattleFeedback();};
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const cards=new Map([...root.querySelectorAll(fieldSelector)].map(card=>[card.dataset.cardUid,card])),moved=new Set();
 let feedback=0,impacts=0;
 for(const change of changes){
  const card=cards.get(change.uid);if(!card)continue;
  const {kind}=change;
  if(!reduced&&!moved.has(card)&&moved.size<6){moved.add(card);moveCard(card,kind,!!card.closest('.tcg-board-opponent'));}
  if(impacts<4&&['damage','heal','shield','block','attach'].includes(kind)){
   impacts++;damageImpact(card,change.affinity,animate,{reduced,kind});
  }
  if(change.amount&&feedback<6){feedback++;floatDelta(card,change,reduced);}
 }
 if(reduced||!previous)return;
 for(const rect of departures){
  const mark=document.createElement('span');mark.className='tcg-field-departure';mark.setAttribute('aria-hidden','true');
  Object.assign(mark.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'});
  document.body.append(mark);
  animate(mark,[{opacity:.7,scale:1},{opacity:0,scale:.78,translate:'0 10px'}],{duration:300,easing:ease},()=>mark.remove());
 }
 if(visual.turn!==previous.turn)pulse(root.querySelector('.tcg-turn-label'),1.04);
 game.players.forEach((p,index)=>{
  if(visual.discard[index]>previous.discard[index])pulse(root.querySelector((index===owner?'.tcg-board-active':'.tcg-board-opponent')+' .tcg-discard-pile'));
 });
 if(owner===previous.owner){
  const newMana=Object.keys(visual.mana).filter(color=>visual.mana[color]!==previous.mana[color]&&visual.mana[color]>0);
  for(const color of newMana.slice(0,4))pulse(root.querySelector('.tcg-mana .mana-'+CSS.escape(color)+' strong'));
  if(!newMana.length&&Object.keys(previous.mana).some(color=>previous.mana[color]>0&&!visual.mana[color]))pulse(root.querySelector('.tcg-mana'),1.035);
  if(visual.armory!==previous.armory)pulse(root.querySelector('.tcg-armory-tab'));
 }
 if(game.log?.some(entry=>entry.id>previous.log&&entry.type==='Crit'))pulse(status?.querySelector('.tcg-dice-result,.tcg-attack-phase-heading')||status?.firstElementChild,1.05);
}
