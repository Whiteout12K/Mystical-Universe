import {formatText} from '../shared/formatter.js';
import {floatBattleFeedback} from './battle-feedback.js';
import {emphasizeCard} from './card-feedback.js';
import {triggerLabel} from '../shared/abilities.js';
// Opening cues wait for the player to see the board; later cues stay immediate.
const histories=new WeakMap(),active=new Set();
export const openingEffectDelay=900;
export function releasePassiveMotion(){
 for(const cue of active){clearTimeout(cue.timer);cue.sequences.forEach(sequence=>cue.history.pending.delete(sequence));cue.animation?.cancel();cue.labelAnimation?.cancel();cue.removeLabel?.();cue.overlay?.remove();cue.card.classList.remove('tcg-passive-triggered');cue.restore?.();}
 active.clear();
}
export function showPassiveTriggers(game,root){
 if(!game.triggerEvents?.length)return;
 let history=histories.get(game);
 if(!history){history={seen:new Set(),pending:new Set(),readyAt:performance.now()+(game.turn===1?openingEffectDelay:0)};histories.set(game,history);}
 const cards=new Map([...root.querySelectorAll('[data-card-uid]')].map(card=>[card.dataset.cardUid,card])),sources=new Map(),valid=new Set(game.triggerEvents.map(event=>event.sequence));
 for(const sequence of history.seen)if(!valid.has(sequence))history.seen.delete(sequence);
 for(const event of game.triggerEvents){
  if(history.seen.has(event.sequence)||history.pending.has(event.sequence))continue;
  const card=cards.get(event.visualUid);if(!card||!card.getClientRects().length)continue;
  if(!sources.has(card))sources.set(card,[]);sources.get(card).push(event.sequence);
 }
 for(const [card,sequences]of sources){
  const cue={card,sequences,history,timer:0,overlay:null,animation:null};sequences.forEach(sequence=>history.pending.add(sequence));active.add(cue);
  const show=()=>{
   sequences.forEach(sequence=>history.pending.delete(sequence));
   if(!card.isConnected){active.delete(cue);return;}
   sequences.forEach(sequence=>history.seen.add(sequence));
   const overlay=document.createElement('span');overlay.className='tcg-passive-flash';overlay.setAttribute('role','status');
   const label=document.createElement('span');label.className='tcg-passive-label';const event=game.triggerEvents.find(e=>e.sequence===sequences.at(-1));formatText(label,event?.label||triggerLabel(event?.trigger)||'Effect activated');label.title=event?.detail||label.textContent;cue.restore=emphasizeCard(card);cue.removeLabel=floatBattleFeedback(card,label);card.append(overlay);card.classList.add('tcg-passive-triggered');cue.overlay=overlay;
   const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
   const animation=overlay.animate(reduced?[{opacity:1},{opacity:1,offset:.95},{opacity:0}]:[{opacity:0},{opacity:1,offset:.05},{opacity:1,offset:.9},{opacity:0}],{duration:2000,easing:'ease-out'});cue.animation=animation;cue.labelAnimation=label.animate([{opacity:0},{opacity:1,offset:.05},{opacity:1,offset:.9},{opacity:0}],{duration:2000,easing:'ease-out'});
   animation.finished.catch(()=>{}).finally(()=>{overlay.remove();cue.removeLabel?.();card.classList.remove('tcg-passive-triggered');cue.restore?.();active.delete(cue);});
  };
  const delay=Math.max(0,history.readyAt-performance.now());
  if(delay)cue.timer=setTimeout(show,delay);else show();
 }
}
