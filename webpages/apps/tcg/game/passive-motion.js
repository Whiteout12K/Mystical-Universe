import {formatText} from '../shared/formatter.js';
import {floatBattleFeedback} from './battle-feedback.js';
import {emphasizeCard} from './card-feedback.js';
import {triggerLabel} from '../shared/abilities.js';
// Opening cues wait for the player to see the board; later cues stay immediate.
const histories=new WeakMap(),active=new Set();
export const openingEffectDelay=260;
export function releasePassiveMotion(){
 for(const cue of active){clearTimeout(cue.timer);cue.sequences.forEach(sequence=>cue.history.pending.delete(sequence));cue.animation?.cancel();cue.removeLabel?.();cue.card.classList.remove('tcg-passive-triggered');cue.restore?.();}
 active.clear();
}
export function showPassiveTriggers(game,root){
 let history=histories.get(game);
 if(!history){history={seen:new Set(game.turn>1?game.triggerEvents?.map(event=>event.sequence):[]),pending:new Set(),readyAt:performance.now()+(game.turn===1?openingEffectDelay:0)};histories.set(game,history);}
 if(!game.triggerEvents?.length)return;
 const cards=new Map([...root.querySelectorAll('[data-card-uid]')].map(card=>[card.dataset.cardUid,card])),sources=new Map(),valid=new Set(game.triggerEvents.map(event=>event.sequence));
 for(const sequence of history.seen)if(!valid.has(sequence))history.seen.delete(sequence);
 for(const event of game.triggerEvents){
  if(history.seen.has(event.sequence)||history.pending.has(event.sequence))continue;
  const card=cards.get(event.visualUid);
  if(!card||!sources.has(card)&&(sources.size>=5||!card.getClientRects().length)){history.seen.add(event.sequence);continue;}
  if(!sources.has(card))sources.set(card,[]);sources.get(card).push(event.sequence);
 }
 for(const [card,sequences]of sources){
  const cue={card,sequences,history,timer:0,animation:null};sequences.forEach(sequence=>history.pending.add(sequence));active.add(cue);
  const show=()=>{
   sequences.forEach(sequence=>history.pending.delete(sequence));
   if(!card.isConnected){active.delete(cue);return;}
   sequences.forEach(sequence=>history.seen.add(sequence));
   const label=document.createElement('span');label.className='tcg-passive-label';label.setAttribute('role','status');const event=game.triggerEvents.find(e=>e.sequence===sequences.at(-1));formatText(label,event?.label||triggerLabel(event?.trigger)||'Effect activated');label.title=event?.detail||label.textContent;cue.restore=emphasizeCard(card);cue.removeLabel=floatBattleFeedback(card,label);card.classList.add('tcg-passive-triggered');
   const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
   const animation=label.animate(reduced?[{opacity:1},{opacity:1,offset:.95},{opacity:0}]:[{opacity:.2,translate:'0 4px'},{opacity:1,translate:'0 0',offset:.12},{opacity:1,translate:'0 -3px',offset:.86},{opacity:0,translate:'0 -8px'}],{duration:1700,easing:'ease-out'});cue.animation=animation;
   animation.finished.catch(()=>{}).finally(()=>{cue.removeLabel?.();card.classList.remove('tcg-passive-triggered');cue.restore?.();active.delete(cue);});
  };
  const delay=Math.max(0,history.readyAt-performance.now());
  if(delay)cue.timer=setTimeout(show,delay);else show();
 }
}
