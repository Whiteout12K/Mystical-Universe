import {CardImageCache} from './card-image-cache.js';
import {cardFace} from './card-face.js?v=card-numbers-1';

// Print a face once, then share a session-only PNG across the table and viewer.
// Original artwork stays in its original files; nothing is written to disk.
const pending=new Map(),imageEntries=new WeakMap(),cache=new CardImageCache(key=>print(key.definition,key.scale),{limit:128}),keys=new WeakMap();
const minionKeys=new Map();
let styles=null;
function cardStyles(){
 return styles??=[...document.styleSheets].filter(sheet=>/(?:\/shared\/(?:card-face|formatter)|\/assets\/css\/mlg)\.css/.test(sheet.href||''))
  .map(sheet=>[...sheet.cssRules].map(rule=>rule.cssText).join('\n')).join('\n');
}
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
async function embedImages(face,scale){
 await Promise.all([...face.querySelectorAll('img')].map(async image=>{
  const source=image.dataset.artSource||image.src,fallback=image.dataset.cardFallback;
  let response=await fetch(source);
  if(!response.ok&&fallback&&fallback!==source)response=await fetch(fallback);
  if(!response.ok)throw Error('Card artwork could not load.');
  const blob=await response.blob(),texture=image.classList.contains('card-art')?await artworkTexture(blob,scale):blob;
  image.src=await dataURL(texture);image.removeAttribute('srcset');
 }));
}
function decode(src){return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('Card image could not render.'));image.src=src;});}
async function print(d,scale){
 await new Promise(resolve=>requestAnimationFrame(resolve));
 const face=cardFace(d,{hydrate:false});await embedImages(face,scale);
 const css=cardStyles()+`\n*{box-sizing:border-box} .maker-shell{position:absolute;left:8px;top:8px;transform:none!important;filter:none!important;isolation:isolate} .maker-shell .maker-card{width:430px;height:602px}`;
 const markup=new XMLSerializer().serializeToString(face);
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="446" height="618"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:446px;height:618px;font:16px/1.5 Arial,sans-serif"><style>${css.replaceAll('&','&amp;').replaceAll('<','&lt;')}</style>${markup}</div></foreignObject></svg>`;
 const source='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg),image=await decode(source);
 const canvas=document.createElement('canvas');canvas.width=446*scale;canvas.height=618*scale;
 try{
  const context=canvas.getContext('2d');if(!context)return source;
  context.drawImage(image,0,0,canvas.width,canvas.height);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob)return source;const url=URL.createObjectURL(blob);try{await decode(url);return url;}catch(error){URL.revokeObjectURL(url);throw error;}
 }catch{return source;}finally{canvas.width=canvas.height=0;}
}
function imageKey(d,scale){if(d.minion){const key=[scale,d.hp,d.def,d.atk].join(':');if(!minionKeys.has(key)){if(minionKeys.size>=64)minionKeys.delete(minionKeys.keys().next().value);minionKeys.set(key,{definition:d,scale});}return minionKeys.get(key);}let sizes=keys.get(d);if(!sizes){sizes=new Map();keys.set(d,sizes);}if(!sizes.has(scale))sizes.set(scale,{definition:d,scale});return sizes.get(scale);}
function load(shell,d,scale){
 const image=shell.firstElementChild,value=cache.get(imageKey(d,scale),image,{priority:scale>1});imageEntries.set(image,value);
 const apply=url=>{image.decoding='sync';image.src=url;shell.classList.remove('is-printing');};
 if(value.url){apply(value.url);return;}
 value.promise.then(apply).catch(()=>{
  // Stay image-only even when a browser cannot print an SVG card face.
  image.src=d.print?.art||d.image||'';image.alt=d.name+' — open for card details';
  shell.classList.remove('is-printing');shell.classList.add('card-image-fallback');
 });
}
const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
 for(const {target,isIntersecting}of entries)if(isIntersecting){const item=pending.get(target);pending.delete(target);observer.unobserve(target);if(item)load(target,item.definition,item.scale);}
},{rootMargin:'48px'}):null;
export function cardImage(d,{immediate=false,quality='table'}={}){
 const scale=quality==='full'?2:1;
 const shell=document.createElement('div');shell.className='maker-shell maker-image rarity-'+(d.rarity||'C').toLowerCase();
 const image=document.createElement('img');image.className='tcg-card-bitmap';image.alt=d.name;image.width=446;image.height=618;image.decoding='async';shell.append(image);shell.classList.add('is-printing');
 if(immediate||cache.peek(imageKey(d,scale))?.url||!observer)load(shell,d,scale);else{pending.set(shell,{definition:d,scale});observer.observe(shell);}
 return shell;
}
export function releaseCardImages(root){
 for(const shell of root.querySelectorAll('.maker-image')){
  if(pending.has(shell)){observer?.unobserve(shell);pending.delete(shell);}
  const image=shell.firstElementChild,value=imageEntries.get(image);
  if(value){cache.release(value,image);imageEntries.delete(image);}
 }
}

export function prepareCardImages(definitions){return Promise.allSettled([...new Set(definitions)].map(d=>cache.prepare(imageKey(d,1))));}
