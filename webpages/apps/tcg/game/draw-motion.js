// Draw cues run once per event and are cancelled when the private view changes.
const seen=new WeakMap(),animations=new Set(),frames=new Set();
function frame(fn){const id=requestAnimationFrame(()=>{frames.delete(id);fn();});frames.add(id);}
export function releaseDrawMotion(){for(const id of frames)cancelAnimationFrame(id);frames.clear();for(const animation of animations)animation.cancel();animations.clear();}
export function animateDraws(player,row,deck,{concealed=false}={}){
 const history=seen;
 if(!row||!deck||(history.get(player)||0)>=player.drawSerial)return;
 // Wait for the hand's ResizeObserver to finish its fan layout before measuring.
 frame(()=>frame(()=>{
  if(!row.isConnected||!row.clientWidth)return;
  const events=player.drawEvents.filter(event=>event.sequence>(history.get(player)||0)),cards=[...row.querySelectorAll(concealed?'.tcg-card-back':':scope > .tcg-card')];history.set(player,player.drawSerial);
  const start=(deck.querySelector('.tcg-card-back')||deck).getBoundingClientRect(),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  events.forEach((event,index)=>{
   const card=cards[event.index];if(!card)return;const end=card.getBoundingClientRect();
   const dx=start.x+start.width/2-end.x-end.width/2,dy=start.y+start.height/2-end.y-end.height/2;
   const animation=card.animate(reduced?[{opacity:.45},{opacity:1}]:[{translate:dx+'px '+dy+'px',scale:.42,opacity:.3},{translate:'0px 0px',scale:1,opacity:1}],{duration:reduced?100:850,delay:reduced?0:Math.min(index,5)*140,easing:'cubic-bezier(.2,.75,.25,1)'});
   card.classList.add('tcg-drawn');animations.add(animation);animation.finished.catch(()=>{}).finally(()=>{card.classList.remove('tcg-drawn');animations.delete(animation);});
  });
 }));
}
