// Fit an overlapping hand to its available space, including after a tab switch.
function layout(row){
 if(!row.clientWidth)return;
 const cards=[...row.querySelectorAll(':scope > .tcg-card')],count=cards.length;
 if(!count)return;
 const width=cards[0].offsetWidth,height=cards[0].offsetHeight;
 const spread=Math.min(24,Math.max(0,(count-1)*4));
 // The top corners travel outward around the low pivot as the hand rotates.
 const radians=spread*Math.PI/180,edge=width*.5*Math.cos(radians)+height*.85*Math.sin(radians);
 const step=count>1?Math.min(width*.58,Math.max(0,(row.clientWidth-2*edge-16)/(count-1))):0;
 cards.forEach((card,index)=>{
  const position=count>1?(index/(count-1)*2-1):0;
  card.style.setProperty('--fan-x',((index-(count-1)/2)*step)+'px');
  card.style.setProperty('--fan-angle',(position*spread)+'deg');
  card.style.setProperty('--fan-drop',(position*position*26)+'px');
  card.style.setProperty('--fan-order',index+1);
 });
}
const observer=new ResizeObserver(entries=>{for(const {target}of entries)layout(target);});
export function fanHand(row){observer.observe(row);}
export function releaseHands(){observer.disconnect();}
