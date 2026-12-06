// Compare public field state, so redraws and device handoffs never replay actions.
const histories=new WeakMap(),animations=new Set(),frames=new Set();
function frame(fn){const id=requestAnimationFrame(()=>{frames.delete(id);fn();});frames.add(id);}
function animate(element,keyframes,options,cleanup=()=>{}){
 const animation=element.animate(keyframes,options);animations.add(animation);
 animation.finished.catch(()=>{}).finally(()=>{animations.delete(animation);cleanup();});
}
export function releaseFieldMotion(){
 for(const id of frames)cancelAnimationFrame(id);frames.clear();
 for(const animation of animations)animation.cancel();animations.clear();
}
export function fieldChanges(previous,players){
 const current=new Map(),changes=[];
 for(const player of players)for(const card of [player.district,...player.characters,...player.locations]){
  const state={hp:card.hp,rested:!!card.rested,attachments:(card.skills||[]).length+(card.equipment||[]).length,effects:(card.modifiers||[]).length+(card.statuses||[]).length,attacked:!!card.attacked};current.set(card.uid,state);
  const old=previous?.get(card.uid);
  if(!old)changes.push({uid:card.uid,kind:'enter'});
  else if(old.hp!==state.hp)changes.push({uid:card.uid,kind:state.hp<old.hp?'damage':'heal',amount:state.hp-old.hp});
  else if(old.rested!==state.rested)changes.push({uid:card.uid,kind:state.rested?'rest':'ready'});
  else if(old.attacked!==state.attacked&&state.attacked)changes.push({uid:card.uid,kind:'attack'});
  else if(old.attachments!==state.attachments||old.effects!==state.effects)changes.push({uid:card.uid,kind:'effect'});
 }
 return{current,changes};
}
export function stageFieldCard(game,card,uid){if(!histories.get(game)?.has(uid))card.style.opacity='0';}
export function animateField(game,root){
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
    animate(card,reduced?[{opacity:.5},{opacity:1}]:[{translate:'0 '+(opponent?'-64px':'70px'),scale:.94,opacity:0},{translate:'0 0',scale:1,opacity:1}],{duration:reduced?100:680,delay:reduced?0:delay,fill:'backwards',easing:'cubic-bezier(.22,.7,.25,1)'});
   }else if(change.kind==='damage'||change.kind==='heal'){
    if(!reduced)animate(card,change.kind==='damage'?[{translate:'0 0'},{translate:'-4px 0',offset:.25},{translate:'4px 0',offset:.6},{translate:'0 0'}]:[{scale:1},{scale:1.035},{scale:1}],{duration:340,easing:'ease-out'});
    const label=document.createElement('span');label.className='tcg-field-delta is-'+change.kind;label.textContent=(change.amount>0?'+':'−')+Math.abs(change.amount);label.setAttribute('aria-hidden','true');card.append(label);
    animate(label,reduced?[{opacity:1},{opacity:0}]:[{opacity:0,translate:'0 6px'},{opacity:1,translate:'0 -5px',offset:.15},{opacity:1,translate:'0 -14px',offset:.7},{opacity:0,translate:'0 -24px'}],{duration:reduced?300:850,easing:'ease-out'},()=>label.remove());
   }else if(!reduced){
    animate(card,change.kind==='attack'?[{translate:'0 0'},{translate:'0 '+(opponent?'10px':'-10px')},{translate:'0 0'}]:[{scale:1},{scale:change.kind==='rest'?.96:1.04},{scale:1}],{duration:420,easing:'ease-out'});
   }
  }
 }));
}
