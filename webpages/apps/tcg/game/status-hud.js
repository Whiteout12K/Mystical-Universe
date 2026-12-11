import {statusPosition,statusOccluded} from './overlay-layout.js';
// Labels remain inside their card stacking context, while viewport clamping keeps
// visible labels readable. One shared frame batches reads before style writes.
const labels=new Map(),points=new Map();let pointsLayer=null,frame=0;
function update(){
 frame=0;const viewport=window.visualViewport,screen={left:viewport?.offsetLeft||0,top:viewport?.offsetTop||0,right:(viewport?.offsetLeft||0)+(viewport?.width||innerWidth),bottom:(viewport?.offsetTop||0)+(viewport?.height||innerHeight)},updates=[],fields=new Map();
 for(const [card,label]of labels){
  if(!card.isConnected){resize.unobserve(card);resize.unobserve(label);label.remove();labels.delete(card);continue;}
  const r=card.getBoundingClientRect(),parent=card.closest('.tcg-free-field');
  if(parent&&!fields.has(parent))fields.set(parent,{bounds:parent.getBoundingClientRect(),cards:[...parent.querySelectorAll(':scope>.tcg-field-card')].map(c=>({element:c,rect:c.getBoundingClientRect(),layer:Number(getComputedStyle(c).zIndex)||0}))});
  const field=fields.get(parent)?.bounds||screen,position=statusPosition(r,{width:Math.max(label.scrollWidth,label.offsetWidth),height:label.offsetHeight,rowHeight:label.firstElementChild?.offsetHeight},screen,field);
  const siblings=fields.get(parent)?.cards||[],layer=siblings.find(c=>c.element===card)?.layer||0;
  const occluded=statusOccluded({left:position.left,right:position.left+label.offsetWidth,top:position.top,bottom:position.top+label.offsetHeight},layer,siblings);
  updates.push({label,...position,occluded,left:position.left-r.left,top:position.top-r.top});
 }
 for(const {label,visible,maxWidth,left,top,occluded}of updates){
  if(label.hidden===visible)label.hidden=!visible;
  label.classList.toggle('is-occluded',occluded);
  for(const [key,value]of Object.entries({maxWidth:maxWidth+'px',left:left+'px',top:top+'px'}))if(label.style[key]!==value)label.style[key]=value;
 }
 for(const [anchor,point]of points){if(!anchor.isConnected){resize.unobserve(anchor);point.remove();points.delete(anchor);continue;}const r=anchor.getBoundingClientRect();point.hidden=r.bottom<screen.top||r.top>screen.bottom;point.style.left=Math.max(screen.left+4,Math.min(r.left,screen.right-point.offsetWidth-4))+'px';point.style.top=Math.max(screen.top+4,Math.min(r.top,screen.bottom-point.offsetHeight-4))+'px';}
}
export function scheduleStatusHUD(){if((labels.size||points.size)&&!frame)frame=requestAnimationFrame(update);}
const resize=new ResizeObserver(scheduleStatusHUD);
export function pinStatus(card,label){
 label.classList.add('tcg-pinned-status');label.dataset.cardUid=card.dataset.cardUid;card.append(label);labels.set(card,label);resize.observe(card);resize.observe(label);scheduleStatusHUD();
}
export function pinPoints(anchor){if(!pointsLayer){pointsLayer=document.createElement('div');pointsLayer.className='tcg-points-layer';document.body.append(pointsLayer);}const point=anchor.cloneNode(true);point.style.visibility='';point.classList.add('tcg-pinned-dp');pointsLayer.append(point);anchor.style.visibility='hidden';points.set(anchor,point);resize.observe(anchor);scheduleStatusHUD();}
export function unpinStatus(root){for(const [card,label]of labels)if(root.contains(card)){resize.unobserve(card);resize.unobserve(label);labels.delete(card);}for(const [anchor,point]of points)if(root.contains(anchor)){resize.unobserve(anchor);point.remove();points.delete(anchor);}}
export function repinStatus(root){for(const label of root.querySelectorAll(':scope .tcg-pinned-status')){const card=label.parentElement;labels.set(card,label);resize.observe(card);resize.observe(label);}for(const anchor of root.querySelectorAll('.tcg-dp'))pinPoints(anchor);scheduleStatusHUD();}
export function releaseStatusHUD(){resize.disconnect();cancelAnimationFrame(frame);frame=0;labels.clear();points.clear();pointsLayer?.remove();pointsLayer=null;}
window.addEventListener('scroll',scheduleStatusHUD,{capture:true,passive:true});window.addEventListener('resize',scheduleStatusHUD,{passive:true});window.visualViewport?.addEventListener('resize',scheduleStatusHUD,{passive:true});window.visualViewport?.addEventListener('scroll',scheduleStatusHUD,{passive:true});
