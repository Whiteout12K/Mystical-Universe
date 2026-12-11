import {fanPose} from './card-layout.js';
// Fit an overlapping hand to its available space, including after a tab switch.
// Runs from the ResizeObserver, after the browser has already measured the page, so reading
// sizes here never forces an extra layout of the whole board (that was the main mobile cost).
function layout(row,rowWidth=row.clientWidth){
 if(!rowWidth)return;
 const cards=[...row.querySelectorAll(':scope > .tcg-card')],count=cards.length;
 if(!count)return;
 const width=cards[0].offsetWidth,height=cards[0].offsetHeight;
 const spread=Math.min(24,Math.max(0,(count-1)*4));
 // The top corners travel outward around the low pivot as the hand rotates.
 const radians=spread*Math.PI/180,edge=width*.5*Math.cos(radians)+height*.85*Math.sin(radians);
 const step=count>1?Math.min(width*.58,Math.max(0,(rowWidth-2*edge-16)/(count-1))):0;
 cards.forEach((card,index)=>{
  const pose=fanPose(index,count);
  card.style.setProperty('--fan-x',((index-(count-1)/2)*step)+'px');
  card.style.setProperty('--fan-angle',pose.angle+'deg');
  card.style.setProperty('--fan-drop',(pose.drop*26)+'px');
  card.style.setProperty('--fan-order',index+1);
 });
}
const observer=new ResizeObserver(entries=>{for(const {target,contentRect}of entries)layout(target,contentRect.width+parseFloat(getComputedStyle(target).paddingLeft||0)+parseFloat(getComputedStyle(target).paddingRight||0));});
// Observing a new row reports its size before the next paint, which fans it with no flash.
export function fanHand(row,{lock=false}={}){observer.observe(row);if(!gestures.has(row))scrub(row,lock);}
export function releaseHands(){observer.disconnect();for(const dispose of gestures.values())dispose();gestures.clear();}

// Scrub the hand with one finger. Raising a card never plays it: release opens
// its inspection sheet, where the player can deliberately choose an action.
const gestures=new Map();
function scrub(row,lock){
 let gesture=null,raised=null,suppressUntil=0;
 const clear=()=>{raised?.classList.remove('tcg-hand-raised');raised=null;};
 const pick=x=>{const cards=[...row.querySelectorAll(':scope>.tcg-card')];let best=null,distance=Infinity;for(const card of cards){const rect=card.getBoundingClientRect(),d=Math.abs(x-(rect.left+rect.width/2));if(d<distance){distance=d;best=card}}if(best!==raised){clear();raised=best;raised?.classList.add('tcg-hand-raised');}};
 const down=e=>{if(e.pointerType!=='touch'||!e.isPrimary||gesture||e.target.closest('button,select'))return;gesture={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};pick(e.clientX);row.setPointerCapture(e.pointerId);};
 const move=e=>{if(gesture?.id!==e.pointerId)return;if(Math.abs(e.clientX-gesture.x)>8)gesture.moved=true;pick(e.clientX);};
 const finish=e=>{if(gesture?.id!==e.pointerId)return;const chosen=raised;gesture=null;if(!lock||e.type!=='pointerup')clear();if(row.hasPointerCapture(e.pointerId))row.releasePointerCapture(e.pointerId);if(e.type==='pointerup'&&chosen){suppressUntil=performance.now()+600;chosen.dispatchEvent(new CustomEvent('tcg-inspect',{bubbles:false}));}};
 const click=e=>{if(performance.now()<suppressUntil){e.preventDefault();e.stopImmediatePropagation();}};
 row.addEventListener('pointerdown',down);row.addEventListener('pointermove',move);row.addEventListener('pointerup',finish);row.addEventListener('pointercancel',finish);row.addEventListener('lostpointercapture',finish);row.addEventListener('click',click,true);
 gestures.set(row,()=>{clear();for(const [event,handler]of [['pointerdown',down],['pointermove',move],['pointerup',finish],['pointercancel',finish],['lostpointercapture',finish]])row.removeEventListener(event,handler);row.removeEventListener('click',click,true);});
}
