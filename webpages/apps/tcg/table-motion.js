// Cosmetic placement belongs to the player's battlefield, never to card inspection.
const positions=new Map(),mounted=new Map();
const bound=n=>Math.max(0,Math.min(1,n));
function layout(card){const config=mounted.get(card);if(!config||!card.parentElement)return;const field=card.parentElement,p=positions.get(config.key);if(!p)return;
 card.style.left=Math.max(0,field.clientWidth-card.offsetWidth)*p.x+'px';
 card.style.top=Math.max(0,field.clientHeight-card.offsetHeight)*p.y+'px';
}
const resize=new ResizeObserver(()=>{for(const card of mounted.keys())layout(card);});
export function releasePlacements(){resize.disconnect();mounted.clear();}
export function clearPlacements(){releasePlacements();positions.clear();}
export function movable(card,key,{index=0,total=1,enabled=true}={}){
 if(!positions.has(key))positions.set(key,{x:total===1?.5:(index+.5)/total,y:.5});
 mounted.set(card,{key});card.classList.add('tcg-field-card');
 requestAnimationFrame(()=>{if(!mounted.has(card)||!card.isConnected)return;resize.observe(card);resize.observe(card.parentElement);layout(card);});
 if(!enabled)return;
 let moved=false,start=null;card.classList.add('tcg-movable');card.setAttribute('aria-description','Drag anywhere in your battlefield, or use Alt and arrow keys. Click to inspect.');
 function place(x,y){const field=card.parentElement;positions.set(key,{x:bound(x/Math.max(1,field.clientWidth-card.offsetWidth)),y:bound(y/Math.max(1,field.clientHeight-card.offsetHeight))});layout(card);}
 card.addEventListener('pointerdown',e=>{if(e.button!==0)return;start={x:e.clientX,y:e.clientY,left:card.offsetLeft,top:card.offsetTop};moved=false;card.setPointerCapture(e.pointerId);});
 card.addEventListener('pointermove',e=>{if(!start)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;if(!moved&&Math.hypot(dx,dy)<8)return;moved=true;card.classList.add('tcg-dragging');place(start.left+dx,start.top+dy);});
 const finish=()=>{start=null;card.classList.remove('tcg-dragging');};card.addEventListener('pointerup',finish);card.addEventListener('pointercancel',finish);
 card.addEventListener('click',e=>{if(moved){e.stopImmediatePropagation();e.preventDefault();moved=false;}},true);
 card.addEventListener('keydown',e=>{if(!e.altKey||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();place(card.offsetLeft+(e.key==='ArrowLeft'?-16:e.key==='ArrowRight'?16:0),card.offsetTop+(e.key==='ArrowUp'?-16:e.key==='ArrowDown'?16:0));});
}
export function announce(text){if(!text)return;document.querySelector('.tcg-action-toast')?.remove();const toast=document.createElement('div');toast.className='tcg-action-toast';toast.setAttribute('role','status');toast.textContent=text;document.body.append(toast);setTimeout(()=>toast.remove(),2800);}
