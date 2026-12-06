import {cardThemeVersion} from './card-theme.js';
// Content-addressed PNGs cannot silently display an older card definition.
export function cardRenderKey(card){
 const text=cardThemeVersion+'|'+JSON.stringify(card);let a=2166136261,b=2246822519;
 for(let i=0;i<text.length;i++){a=Math.imul(a^text.charCodeAt(i),16777619);b=Math.imul(b^text.charCodeAt(i),3266489917);}
 return (a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');
}
export function publishedCardPath(card,scale=1){return '/webpages/apps/tcg/rendered/'+encodeURIComponent(card.id)+'.'+cardRenderKey(card)+'.'+scale+'.png';}
