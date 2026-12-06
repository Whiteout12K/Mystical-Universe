// Preview only the artwork at a small in-memory resolution. Text and frames stay
// native HTML; expanded cards use the original URL without any conversion.
const requests=new WeakMap(),previews=new Map();
function preview(source){
 if(previews.has(source))return previews.get(source);
 const task=(async()=>{
  const response=await fetch(source,{signal:AbortSignal.timeout(8000)});if(!response.ok)throw Error('Artwork unavailable');
  const bitmap=await createImageBitmap(await response.blob(),{resizeWidth:216,resizeQuality:'low'});
  try{const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;const context=canvas.getContext('2d');if(!context)throw Error('Preview unavailable');context.drawImage(bitmap,0,0);return canvas;}finally{bitmap.close();}
 })();previews.set(source,task);if(previews.size>32)previews.delete(previews.keys().next().value);
 task.catch(()=>{if(previews.get(source)===task)previews.delete(source);});return task;
}
function original(img,state){
 img.loading='eager';img.onerror=()=>{if(state.fallback&&img.src!==new URL(state.fallback,document.baseURI).href){img.src=state.fallback;}else{img.onerror=null;img.style.opacity='0';}};img.src=state.source;
}
async function load(img){
 const state=requests.get(img);if(!state||state.started)return;state.started=true;
 if(state.quality==='full'||typeof createImageBitmap!=='function'||/\.gif(?:[?#]|$)/i.test(state.source)){original(img,state);return;}
 try{
  let surface;try{surface=await preview(state.source);}catch(error){if(!state.fallback||state.fallback===state.source)throw error;surface=await preview(state.fallback);}
  if(requests.get(img)!==state||state.released)return;
  const canvas=document.createElement('canvas');canvas.width=surface.width;canvas.height=surface.height;canvas.className=img.className;canvas.style.cssText=img.style.cssText;canvas.setAttribute('role','img');canvas.setAttribute('aria-label',img.alt);canvas.dataset.artQuality='preview';
  const context=canvas.getContext('2d');if(!context)throw Error('Preview unavailable');context.drawImage(surface,0,0);img.replaceWith(canvas);
 }catch{if(!state.released)original(img,state);}
}
const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{for(const {target,isIntersecting}of entries)if(isIntersecting){observer.unobserve(target);load(target);}},{rootMargin:'180px'}):null;
export function hydrateCardArt(root,{quality='preview',immediate=false}={}){
 for(const img of root.querySelectorAll('img[data-art-source]')){
  if(requests.has(img))continue;
  const state={source:img.dataset.artSource,fallback:img.dataset.cardFallback||'',quality,started:false,released:false};requests.set(img,state);
  img.decoding='async';img.fetchPriority=quality==='full'?'high':'auto';img.dataset.artQuality=quality;
  if(immediate||quality==='full'||!observer)load(img);else observer.observe(img);
 }
}
export function releaseCardArt(root){
 for(const img of root.querySelectorAll('img[data-art-source]')){observer?.unobserve(img);const state=requests.get(img);if(state)state.released=true;img.onload=img.onerror=null;requests.delete(img);}
 for(const canvas of root.querySelectorAll('canvas.card-art'))canvas.width=canvas.height=0;
}
