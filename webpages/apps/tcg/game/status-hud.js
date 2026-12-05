// Keep status labels in the visible part of the battlefield, even when a card
// is clipped. One shared animation frame batches reads before any style writes.
const labels=new Map();let layer=null,frame=0;
function update(){
 frame=0;const viewport=window.visualViewport,screen={left:viewport?.offsetLeft||0,top:viewport?.offsetTop||0,right:(viewport?.offsetLeft||0)+(viewport?.width||innerWidth),bottom:(viewport?.offsetTop||0)+(viewport?.height||innerHeight)},updates=[];
 for(const [card,label]of labels){
  if(!card.isConnected){label.remove();labels.delete(card);continue;}
  const r=card.getBoundingClientRect(),field=card.closest('.tcg-free-field')?.getBoundingClientRect()||screen;
  const left=Math.max(screen.left,field.left)+4,right=Math.min(screen.right,field.right)-4,top=Math.max(screen.top,field.top)+4,bottom=Math.min(screen.bottom,field.bottom)-4;
  const visible=r.right>left&&r.left<right&&r.bottom>top&&r.top<bottom;
  updates.push({label,visible,width:Math.max(1,Math.min(r.width,right-left)),left:Math.max(left,Math.min(r.left,right-Math.min(r.width,right-left))),top:Math.max(top,Math.min(r.top-label.offsetHeight-4,bottom-label.offsetHeight))});
 }
 for(const {label,visible,width,left,top}of updates){label.hidden=!visible;label.style.maxWidth=width+'px';label.style.left=left+'px';label.style.top=top+'px';}
}
export function scheduleStatusHUD(){if(!frame)frame=requestAnimationFrame(update);}
const resize=new ResizeObserver(scheduleStatusHUD);
export function pinStatus(card,label){
 if(!layer){layer=document.createElement('div');layer.className='tcg-status-layer';document.body.append(layer);}
 label.classList.add('tcg-pinned-status');layer.append(label);labels.set(card,label);resize.observe(card);resize.observe(label);scheduleStatusHUD();
}
export function releaseStatusHUD(){resize.disconnect();cancelAnimationFrame(frame);frame=0;labels.clear();layer?.remove();layer=null;}
window.addEventListener('scroll',scheduleStatusHUD,{capture:true,passive:true});window.addEventListener('resize',scheduleStatusHUD,{passive:true});window.visualViewport?.addEventListener('resize',scheduleStatusHUD,{passive:true});window.visualViewport?.addEventListener('scroll',scheduleStatusHUD,{passive:true});
