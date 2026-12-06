import {publishedCardPath} from './card-render-key.js';
import {cardThemeCSS} from './card-theme.js';
import {CardImageCache} from './card-image-cache.js';
import {cardFace} from './card-face.js?v=card-numbers-1';

// Print a face once, then share a session-only PNG across the table and viewer.
// Original artwork stays in its original files; nothing is written to disk.
const states=new WeakMap(),recovering=new Set(),preloads=new Map(),cache=new CardImageCache((key,{signal})=>print(key.definition,key.scale,signal),{limit:36}),keys=new WeakMap();
const minionKeys=new Map();
function dataURL(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);});}
async function artworkTexture(blob,scale){
 if(typeof createImageBitmap!=='function')return blob;
 const bitmap=await createImageBitmap(blob),factor=Math.min(1,Math.max(430*scale/bitmap.width,602*scale/bitmap.height));
 if(factor>=1){bitmap.close();return blob;}
 const canvas=document.createElement('canvas');canvas.width=Math.ceil(bitmap.width*factor);canvas.height=Math.ceil(bitmap.height*factor);
 try{
  const context=canvas.getContext('2d');if(!context)return blob;
  context.drawImage(bitmap,0,0,canvas.width,canvas.height);
  return await new Promise(resolve=>canvas.toBlob(result=>resolve(result||blob),blob.type==='image/jpeg'?'image/jpeg':'image/png',.92));
 }finally{bitmap.close();canvas.width=canvas.height=0;}
}
const iconData=new Map();
async function embeddedImage(source,fallback,scale,art,signal){
 const key=source+'|'+(fallback||'');if(!art&&iconData.has(key))return iconData.get(key);
 const task=(async()=>{let response=await fetch(source,{signal:signal||AbortSignal.timeout(7000)});if(!response.ok&&fallback&&fallback!==source)response=await fetch(fallback,{signal:signal||AbortSignal.timeout(7000)});if(!response.ok)throw Error('Card artwork could not load.');const blob=await response.blob();return dataURL(art?await artworkTexture(blob,scale):blob);})();
 if(!art){iconData.set(key,task);if(iconData.size>24)iconData.delete(iconData.keys().next().value);task.catch(()=>{if(iconData.get(key)===task)iconData.delete(key);});}
 return task;
}
async function embedImages(face,scale,signal){
 await Promise.all([...face.querySelectorAll('img')].map(async image=>{image.src=await embeddedImage(image.dataset.artSource||image.src,image.dataset.cardFallback,scale,image.classList.contains('card-art'),signal);image.removeAttribute('srcset');}));
}
function decode(src,signal){return new Promise((resolve,reject)=>{
 const image=new Image();let timer;const done=(error)=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);image.onload=image.onerror=null;error?reject(error):resolve(image);};const abort=()=>done(Error('Card render cancelled.'));
 image.onload=()=>done();image.onerror=()=>done(Error('Card image could not render.'));timer=setTimeout(()=>done(Error('Card image decode timed out.')),7000);signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted){abort();return;}image.src=src;
});}
async function print(d,scale,signal){
 await new Promise(resolve=>setTimeout(resolve,0));if(signal?.aborted)throw Error('Card render cancelled.');
 const face=cardFace(d,{hydrate:false});await embedImages(face,scale,signal);
 const css=await cardThemeCSS()+`\n*{box-sizing:border-box} .maker-shell{position:absolute;left:8px;top:8px;transform:none!important;filter:none!important;isolation:isolate} .maker-shell .maker-card{width:430px;height:602px}`;
 const markup=new XMLSerializer().serializeToString(face);
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="446" height="618"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:446px;height:618px;font:16px/1.5 Arial,sans-serif"><style>${css.replaceAll('&','&amp;').replaceAll('<','&lt;')}</style>${markup}</div></foreignObject></svg>`;
 const source='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg),image=await decode(source,signal);
 const canvas=document.createElement('canvas');canvas.width=446*scale;canvas.height=618*scale;
 try{
  const context=canvas.getContext('2d');if(!context)throw Error('Canvas is unavailable.');
  context.drawImage(image,0,0,canvas.width,canvas.height);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob)throw Error('Card PNG could not be created.');const url=URL.createObjectURL(blob);try{await decode(url,signal);return url;}catch(error){URL.revokeObjectURL(url);throw error;}
 }finally{canvas.width=canvas.height=0;}
}
function imageKey(d,scale){if(d.minion){const key=[scale,d.hp,d.def,d.atk].join(':');if(!minionKeys.has(key)){if(minionKeys.size>=64)minionKeys.delete(minionKeys.keys().next().value);minionKeys.set(key,{definition:d,scale});}return minionKeys.get(key);}let sizes=keys.get(d);if(!sizes){sizes=new Map();keys.set(d,sizes);}if(!sizes.has(scale))sizes.set(scale,{definition:d,scale});return sizes.get(scale);}
// Only failed or slow images mount the current HTML face. Published PNGs stay
// image-only; unsupported SVG/canvas features never leave an empty card slot.
const fallbackSizing=new ResizeObserver(entries=>{for(const {target}of entries)sizeFallback(target);});
function sizeFallback(shell){const state=states.get(shell);if(!state?.fallback)return;const image=state.image;state.fallback.style.left=image.offsetLeft+'px';state.fallback.style.top=image.offsetTop+'px';state.fallback.style.transform='scale('+((image.offsetWidth||446)/446)+')';}
function showFallback(shell){
 const state=states.get(shell);if(!state||state.released||state.fallback)return;
 const fallback=document.createElement('div');fallback.className='tcg-image-live';fallback.setAttribute('aria-hidden','true');fallback.append(cardFace(state.definition));state.fallback=fallback;shell.append(fallback);fallbackSizing.observe(shell);sizeFallback(shell);recovering.add(shell);
}
function ready(shell){const state=states.get(shell);if(!state||state.released)return;clearTimeout(state.timer);state.ready=true;shell.classList.remove('is-printing');shell.querySelector('.tcg-card-loading-name')?.remove();state.fallback?.remove();state.fallback=null;fallbackSizing.unobserve(shell);recovering.delete(shell);}
function clientRender(shell){
 const state=states.get(shell);if(!state||state.released||state.rendering)return;showFallback(shell);state.rendering=true;
 const entry=cache.get(imageKey(state.definition,state.scale),state.image,{priority:true});state.entry=entry;
 entry.promise.then(url=>{if(!state.released){state.rendering=false;state.image.src=url;}}).catch(()=>{state.rendering=false;/* The full, readable HTML face remains visible. */});
}
function visible(shell){const state=states.get(shell);if(!state||state.released)return;state.visible=true;if(state.image.complete&&state.image.naturalWidth){ready(shell);return;}clearTimeout(state.timer);state.timer=setTimeout(()=>showFallback(shell),1000);}
const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{for(const {target,isIntersecting}of entries)if(isIntersecting){observer.unobserve(target);visible(target);}},{rootMargin:'180px'}):null;
export function cardImage(d,{immediate=false,quality='table'}={}){
 const scale=quality==='full'?2:1,shell=document.createElement('div');shell.className='maker-shell maker-image rarity-'+(d.rarity||'C').toLowerCase();
 const image=document.createElement('img');image.className='tcg-card-bitmap';image.alt=d.name;image.width=446;image.height=618;image.decoding='async';image.loading=immediate?'eager':'lazy';image.fetchPriority=immediate?'high':'auto';
 const label=document.createElement('span');label.className='tcg-card-loading-name';label.textContent=d.name;shell.append(image,label);shell.classList.add('is-printing');
 const state={definition:d,scale,image,entry:null,fallback:null,released:false,rendering:false,ready:false,visible:false,timer:0};states.set(shell,state);
 image.onload=()=>{if(image.naturalWidth)ready(shell);else image.onerror();};image.onerror=()=>{if(state.released)return;state.ready=false;shell.classList.add('is-printing');showFallback(shell);if(state.entry){cache.release(state.entry,image);state.entry=null;}else clientRender(shell);};
 image.src=publishedCardPath(d,scale);if(immediate||!observer)visible(shell);else observer.observe(shell);return shell;
}
export function releaseCardImages(root){
 for(const shell of root.querySelectorAll('.maker-image')){const state=states.get(shell);if(!state)continue;state.released=true;clearTimeout(state.timer);observer?.unobserve(shell);fallbackSizing.unobserve(shell);recovering.delete(shell);state.image.onload=state.image.onerror=null;if(state.entry)cache.release(state.entry,state.image);state.fallback?.remove();states.delete(shell);}
}
function retryVisible(){for(const shell of recovering){const state=states.get(shell);if(!state||!shell.isConnected){recovering.delete(shell);continue;}if(state.visible&&!state.ready){state.image.src=publishedCardPath(state.definition,state.scale);}}}
window.addEventListener('online',retryVisible);window.addEventListener('pageshow',retryVisible);
function preload(url){
 if(preloads.has(url))return preloads.get(url);
 const task=decode(url).then(()=>url).catch(error=>{preloads.delete(url);throw error;});preloads.set(url,task);if(preloads.size>128)preloads.delete(preloads.keys().next().value);return task;
}
export function prepareCardImages(definitions){return Promise.allSettled([...new Set(definitions)].map(d=>preload(publishedCardPath(d,1))));}
// Used by the local asset builder; no published card image depends on this path.
export async function exportCardPNG(definition,scale=1){return print(definition,scale,AbortSignal.timeout(15000));}
