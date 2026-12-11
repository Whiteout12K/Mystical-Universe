import {eventText} from './event-text.js';
import {fieldY} from './card-layout.js';
import {scheduleStatusHUD} from './status-hud.js';
// Cosmetic positions are normalized to the field and survive resize/re-render.
const positions=new Map(),layers=new Map(),mounted=new Map(),dirty=new Set();
const bound=n=>Math.max(0,Math.min(1,n));let frame=0,measureFrame=0;
function paint(card){const config=mounted.get(card),p=config&&positions.get(config.key);if(!config||!p)return;
 config.x=config.minX+(config.maxX-config.minX)*p.x;config.y=config.minY+(config.maxY-config.minY)*fieldY(p.y,config.invertY);
 if(config.paintX===config.x&&config.paintY===config.y)return;
 card.style.transform='translate3d('+config.x+'px,'+config.y+'px,0)';config.paintX=config.x;config.paintY=config.y;scheduleStatusHUD();
}
function schedule(card){dirty.add(card);if(!frame)frame=requestAnimationFrame(()=>{frame=0;for(const item of dirty)paint(item);dirty.clear();});}
function measure(){
 // Read every size first, then write positions; pointer movement never reads layout.
 for(const [card,config]of mounted){
  const field=card.parentElement;if(!field)continue;
  const rect=card.getBoundingClientRect(),hud=[...card.querySelectorAll(':scope>.tcg-live-stats,:scope>.tcg-skill-strip')].map(el=>el.getBoundingClientRect());
  // Reserve the actual HUD overhang, rather than letting a stat panel leave the screen.
  config.minX=Math.ceil(Math.max(0,...hud.map(r=>rect.left-r.left)));
  config.minY=Math.ceil(Math.max(0,...hud.map(r=>rect.top-r.top)));
  const right=Math.ceil(Math.max(0,...hud.map(r=>r.right-rect.right))),bottom=Math.ceil(Math.max(Number(card.dataset.stackPeek)||0,...hud.map(r=>r.bottom-rect.bottom)));
  config.maxX=Math.max(config.minX,field.clientWidth-card.offsetWidth-right);config.maxY=Math.max(config.minY,field.clientHeight-card.offsetHeight-bottom);
 }
 // Shared vertical bounds keep equal row positions aligned despite attachments.
 const rows=new Map();
 for(const [card,config]of mounted){const field=card.parentElement,row=rows.get(field)||{min:0,max:Infinity};row.min=Math.max(row.min,config.minY);row.max=Math.min(row.max,config.maxY);rows.set(field,row);}
 for(const [card,config]of mounted){const row=rows.get(card.parentElement);config.minY=row.min;config.maxY=Math.max(row.min,row.max);paint(card);}
}
const resize=new ResizeObserver(()=>{if(!measureFrame)measureFrame=requestAnimationFrame(()=>{measureFrame=0;measure();});});
export function releasePlacements(){resize.disconnect();cancelAnimationFrame(frame);cancelAnimationFrame(measureFrame);frame=measureFrame=0;dirty.clear();mounted.clear();}
export function arrangeField(keys){const columns=Math.max(2,Math.ceil(Math.sqrt(keys.length)));keys.forEach((key,index)=>positions.set(key,{x:keys.length===1?.45:.05+(index%columns+.5)/columns*.8,y:(Math.floor(index/columns)+.5)/Math.ceil(keys.length/columns)}));}
export function flushPlacements(){cancelAnimationFrame(measureFrame);measureFrame=0;measure();}
export function clearPlacements(){releasePlacements();positions.clear();layers.clear();}
const wired=new WeakMap();
// A card built but never shown (an identical board was kept instead) leaves no trace.
export function unmount(card){mounted.delete(card);dirty.delete(card);resize.unobserve(card);}
export function movable(card,key,{index=0,total=1,enabled=true,invertY=false}={}){
 if(!positions.has(key))positions.set(key,{x:total===1?.5:(index+.5)/total,y:.5});
 // A card kept across redraws keeps its listeners and config object; only re-register it.
 const kept=wired.get(card),config=kept||{key,invertY,minX:0,minY:0,maxX:0,maxY:0,x:0,y:0};mounted.set(card,config);card.classList.add('tcg-field-card');
 resize.observe(card);resize.observe(card.parentElement);
 card.style.zIndex=String(layers.get(key)||index+1);
 if(kept)return;wired.set(card,config);
 if(!enabled)return;
 const lift=()=>{const siblings=[...mounted.keys()].filter(c=>c!==card&&c.parentElement===card.parentElement).sort((a,b)=>Number(a.style.zIndex)-Number(b.style.zIndex));siblings.push(card);siblings.forEach((c,i)=>{layers.set(mounted.get(c).key,i+1);c.style.zIndex=String(i+1);});};
 let moved=false,start=null;card.classList.add('tcg-movable');card.setAttribute('aria-description','Drag anywhere in your battlefield, or use Alt and arrow keys. Click to inspect.');
 function place(x,y){const p={x:bound((x-config.minX)/Math.max(1,config.maxX-config.minX)),y:fieldY(bound((y-config.minY)/Math.max(1,config.maxY-config.minY)),config.invertY)};positions.set(key,p);config.x=config.minX+p.x*(config.maxX-config.minX);config.y=config.minY+fieldY(p.y,config.invertY)*(config.maxY-config.minY);schedule(card);}
 card.addEventListener('pointerdown',e=>{if(e.button!==0||e.isPrimary===false||start)return;start={id:e.pointerId,x:e.clientX,y:e.clientY,left:config.x,top:config.y};moved=false;card.setPointerCapture(e.pointerId);});
 card.addEventListener('pointermove',e=>{if(!start||e.pointerId!==start.id)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;if(!moved&&Math.hypot(dx,dy)<8)return;if(!moved)lift();moved=true;card.classList.add('tcg-dragging');place(start.left+dx,start.top+dy);});
 const finish=e=>{if(!start||e.pointerId!==start.id)return;paint(card);dirty.delete(card);start=null;card.classList.remove('tcg-dragging');if(card.hasPointerCapture(e.pointerId))card.releasePointerCapture(e.pointerId);};
 card.addEventListener('pointerup',finish);card.addEventListener('pointercancel',finish);card.addEventListener('lostpointercapture',finish);
 card.addEventListener('click',e=>{if(moved){e.stopImmediatePropagation();e.preventDefault();moved=false;}},true);
 card.addEventListener('keydown',e=>{if(!e.altKey||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();lift();place(config.x+(e.key==='ArrowLeft'?-16:e.key==='ArrowRight'?16:0),config.y+(e.key==='ArrowUp'?-16:e.key==='ArrowDown'?16:0));});
}
let noticeTimer=0;
export function announce(text){if(!text)return;clearTimeout(noticeTimer);let status=document.querySelector('.tcg-status-box');if(!status){status=document.createElement('aside');status.className='tcg-status-box';status.setAttribute('role','status');document.body.append(status);}const line=document.createElement('p');eventText(line,text);status.prepend(line);noticeTimer=setTimeout(()=>{line.remove();if(!status.children.length)status.remove();},3200);}
