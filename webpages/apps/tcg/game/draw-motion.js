// Draw cues run once per event and are cancelled when the private view changes.
const seen=new WeakMap(),animations=new Set(),frames=new Set();
function frame(fn){const id=requestAnimationFrame(()=>{frames.delete(id);fn();});frames.add(id);}
export function releaseDrawMotion(){for(const id of frames)cancelAnimationFrame(id);frames.clear();for(const animation of animations)animation.cancel();animations.clear();}
export function animateDraws(game,owner,row,deck,{concealed=false}={}){
 const player=game.players[owner],history=seen.get(game)||[];
 seen.set(game,history);
 const before=history[owner]??player.drawSerial;
 history[owner]=player.drawSerial;
 if(!row||!deck||before>=player.drawSerial)return;
 // Wait for the hand's ResizeObserver to finish its fan layout before measuring.
 frame(()=>frame(()=>{
  if(!row.isConnected||!row.clientWidth)return;
  const events=player.drawEvents.filter(event=>event.sequence>before),cards=[...row.querySelectorAll(concealed?'.tcg-card-back':':scope > .tcg-card')];
  const start=(deck.querySelector('.tcg-card-back')||deck).getBoundingClientRect(),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const moves=events.slice(-4).flatMap(event=>{
   const card=cards[event.index];if(!card)return [];const end=card.getBoundingClientRect();
   const dx=start.x+start.width/2-end.x-end.width/2,dy=start.y+start.height/2-end.y-end.height/2;
   return [{card,dx,dy}];
  });
  moves.forEach(({card,dx,dy},index)=>{
   const animation=card.animate(reduced?[{opacity:.55},{opacity:1}]:[{translate:dx+'px '+dy+'px',scale:.5,opacity:.35},{translate:'0px 0px',scale:1,opacity:1}],{duration:reduced?120:370,delay:reduced?0:index*40,fill:'backwards',easing:'cubic-bezier(.2,.75,.25,1)'});
   card.classList.add('tcg-drawn');animations.add(animation);animation.finished.catch(()=>{}).finally(()=>{card.classList.remove('tcg-drawn');animations.delete(animation);});
  });
 }));
}
