const clamp=(n,min,max)=>Math.max(min,Math.min(n,Math.max(min,max)));
// Screen bounds, rather than card width, constrain long status groups.
export function statusPosition(card,size,screen,field=screen){
 const left=screen.left+6,right=screen.right-6,top=screen.top+6,bottom=screen.bottom-6,maxWidth=Math.max(1,right-left),width=Math.min(size.width,maxWidth),height=Math.min(size.height,Math.max(1,bottom-top));
 return {maxWidth,left:clamp(card.left-(size.rowHeight||20)/2,left,right-width),top:clamp(card.top-(size.rowHeight||20)/2,top,bottom-height),visible:card.right>screen.left&&card.left<screen.right&&card.bottom>Math.max(screen.top,field.top)&&card.top<Math.min(screen.bottom,field.bottom)};
}

// Only higher sibling cards dim an effect strip; the strip keeps its own layer.
export function statusOccluded(strip,layer,cards){
 return cards.some(card=>card.layer>layer&&card.rect.left<strip.right&&card.rect.right>strip.left&&card.rect.top<strip.bottom&&card.rect.bottom>strip.top);
}
