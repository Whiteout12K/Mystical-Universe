// Brief source-card cues, driven by resolved engine events rather than render loops.
const histories=new WeakMap(),active=new Set();
export function releasePassiveMotion(){for(const cue of active){cue.animation.cancel();cue.overlay.remove();cue.card.classList.remove('tcg-passive-triggered');}active.clear();}
export function showPassiveTriggers(game,root){
 if(!game.triggerEvents?.length)return;
 let seen=histories.get(game);if(!seen){seen=new Set();histories.set(game,seen);}
 const cards=new Map([...root.querySelectorAll('[data-card-uid]')].map(card=>[card.dataset.cardUid,card])),sources=new Set(),valid=new Set(game.triggerEvents.map(event=>event.sequence));
 for(const sequence of seen)if(!valid.has(sequence))seen.delete(sequence);
 for(const event of game.triggerEvents){if(seen.has(event.sequence))continue;const card=cards.get(event.visualUid);if(!card||!card.getClientRects().length)continue;seen.add(event.sequence);sources.add(card);}
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 for(const card of sources){
  const overlay=document.createElement('span');overlay.className='tcg-passive-flash';overlay.setAttribute('role','status');const label=document.createElement('span');label.className='tcg-passive-label';label.textContent='Effect activated';overlay.append(label);card.append(overlay);card.classList.add('tcg-passive-triggered');
  const animation=overlay.animate(reduced?[{opacity:1},{opacity:1,offset:.95},{opacity:0}]:[{opacity:0},{opacity:1,offset:.05},{opacity:1,offset:.9},{opacity:0}],{duration:2000,easing:'ease-out'}),cue={card,overlay,animation};active.add(cue);
  animation.finished.catch(()=>{}).finally(()=>{overlay.remove();card.classList.remove('tcg-passive-triggered');active.delete(cue);});
 }
}
