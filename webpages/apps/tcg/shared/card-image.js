import {cardFace} from './card-face.js';
import {hydrateCardArt,releaseCardArt} from './card-art.js';

// A cached DOM template supplies current card data immediately. Only artwork is
// downsampled in previews; no card screenshots, PNG exports, or render queues.
const sizing=new ResizeObserver(entries=>{for(const {target,contentRect}of entries){
 const responsive=!!target.closest('.tcg-public-card,.tcg-public-full-card,.tcg-library-grid');
 target.style.setProperty('--direct-scale',responsive?contentRect.width/446:1);
 target.style.setProperty('--direct-inset',responsive?'0px':'-8px');
}});
export function cardImage(definition,{immediate=false,quality='table'}={}){
 const shell=document.createElement('div');shell.className='maker-shell maker-direct';
 const face=document.createElement('div');face.className='tcg-direct-face';face.append(cardFace(definition,{hydrate:false}));shell.append(face);
 hydrateCardArt(face,{quality:quality==='full'?'full':'preview',immediate});sizing.observe(shell);return shell;
}
export function releaseCardImages(root){
 for(const shell of root.querySelectorAll('.maker-direct')){sizing.unobserve(shell);releaseCardArt(shell);}
}
// Kept as a non-blocking setup hook: mounting cards starts normal artwork loads.
export function prepareCardImages(){return Promise.resolve();}
