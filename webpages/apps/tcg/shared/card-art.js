// Small display textures avoid keeping full splash-size bitmaps on every card.
// This is a bounded, memory-only preview pool; no files or persistent cache.
const previews=new Map(),limit=16,previewWidth=512;
let work=Promise.resolve();
function dispose(entry){if(entry.evicted&&!entry.users&&entry.url?.startsWith('blob:')){URL.revokeObjectURL(entry.url);entry.url='';}}
function remember(key,entry){
 previews.delete(key);previews.set(key,entry);
 while(previews.size>limit){const [old,value]=previews.entries().next().value;previews.delete(old);value.evicted=true;dispose(value);}
 return entry;
}
async function prepare(src,fallback){
 if(typeof createImageBitmap!=='function')return fallback||src;
 let response=await fetch(src);if(!response.ok&&fallback)response=await fetch(fallback);
 if(!response.ok)throw Error('Card artwork unavailable.');
 const blob=await response.blob();
 const bitmap=await createImageBitmap(blob,{resizeWidth:previewWidth,resizeQuality:'medium'});
 try{
  const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
  const context=canvas.getContext('2d');if(!context)throw Error('Canvas unavailable.');context.drawImage(bitmap,0,0);
  const preview=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.88));canvas.width=canvas.height=0;
  if(!preview)throw Error('Card preview unavailable.');return URL.createObjectURL(preview);
 }finally{bitmap.close();}
}
function preview(src,fallback){
 const key=src+'|'+(fallback||'');
 if(previews.has(key)){const entry=previews.get(key);previews.delete(key);previews.set(key,entry);return entry;}
 // Serialize decoding so a new hand never decodes several giant splashes at once.
 const entry={users:0,evicted:false,url:''};entry.promise=work.then(()=>prepare(src,fallback)).catch(()=>fallback||src).then(url=>{entry.url=url;dispose(entry);return url;});work=entry.promise.then(()=>{});return remember(key,entry);
}
export function hydrateCardArt(root){
 for(const img of root.querySelectorAll('img[data-art-source]')){
  const src=img.dataset.artSource,fallback=img.dataset.cardFallback||'';img.decoding='async';
  const entry=preview(src,fallback);entry.users++;
  entry.promise.then(async url=>{if(!img.isConnected)return;img.onerror=()=>{img.onerror=null;img.src=fallback||src;};img.src=url;try{await img.decode();}catch{/* Native fallback may be decoding instead. */}}).finally(()=>{entry.users--;dispose(entry);});
 }
}
