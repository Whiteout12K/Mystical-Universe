import {statusPosition} from './overlay-layout.js';
// Keep status labels in the visible part of the battlefield, even when a card
// is clipped. One shared animation frame batches reads before any style writes.
const labels=new Map(),points=new Map();let layer=null,pointsLayer=null,frame=0;
function update(){
 frame=0;const viewport=window.visualViewport,screen={left:viewport?.offsetLeft||0,top:viewport?.offsetTop||0,right:(viewport?.offsetLeft||0)+(viewport?.width||innerWidth),bottom:(viewport?.offsetTop||0)+(viewport?.height||innerHeight)},updates=[],fields=new Map();
 for(const [card,label]of labels){
  if(!card.isConnected){resize.unobserve(card);resize.unobserve(label);label.remove();labels.delete(card);continue;}
  const r=card.getBoundingClientRect(),parent=card.closest('.tcg-free-field');
  if(parent&&!fields.has(parent))fields.set(parent,parent.getBoundingClientRect());
  const field=fields.get(parent)||screen,position=statusPosition(r,{width:Math.max(label.scrollWidth,label.offsetWidth),height:label.offsetHeight},screen,field);
  updates.push({label,...position});
 }
 for(const {label,visible,maxWidth,left,top}of updates){
  if(label.hidden===visible)label.hidden=!visible;
  for(const [key,value]of Object.entries({maxWidth:maxWidth+'px',left:left+'px',top:top+'px'}))if(label.style[key]!==value)label.style[key]=value;
 }
 for(const [anchor,point]of points){if(!anchor.isConnected){resize.unobserve(anchor);point.remove();points.delete(anchor);continue;}const r=anchor.getBoundingClientRect();point.hidden=r.bottom<screen.top||r.top>screen.bottom;point.style.left=Math.max(screen.left+4,Math.min(r.left,screen.right-point.offsetWidth-4))+'px';point.style.top=Math.max(screen.top+4,Math.min(r.top,screen.bottom-point.offsetHeight-4))+'px';}
}
export function scheduleStatusHUD(){if((labels.size||points.size)&&!frame)frame=requestAnimationFrame(update);}
const resize=new ResizeObserver(scheduleStatusHUD);
export function pinStatus(card,label){
 if(!layer){layer=document.createElement('div');layer.className='tcg-status-layer';document.body.append(layer);}
 label.classList.add('tcg-pinned-status');label.dataset.cardUid=card.dataset.cardUid;layer.append(label);labels.set(card,label);resize.observe(card);resize.observe(label);scheduleStatusHUD();
}
export function pinPoints(anchor){if(!pointsLayer){pointsLayer=document.createElement('div');pointsLayer.className='tcg-points-layer';document.body.append(pointsLayer);}const point=anchor.cloneNode(true);point.classList.add('tcg-pinned-dp');pointsLayer.append(point);anchor.style.visibility='hidden';points.set(anchor,point);resize.observe(anchor);scheduleStatusHUD();}
export function releaseStatusHUD(){resize.disconnect();cancelAnimationFrame(frame);frame=0;labels.clear();points.clear();layer?.remove();pointsLayer?.remove();layer=pointsLayer=null;}
window.addEventListener('scroll',scheduleStatusHUD,{capture:true,passive:true});window.addEventListener('resize',scheduleStatusHUD,{passive:true});window.visualViewport?.addEventListener('resize',scheduleStatusHUD,{passive:true});window.visualViewport?.addEventListener('scroll',scheduleStatusHUD,{passive:true});
