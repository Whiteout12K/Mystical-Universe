// Use the authored image URL directly on every card surface.
// No generated thumbnails, bitmap conversions, or preview files.
const requests=new WeakMap();
export function hydrateCardArt(root,{quality='preview'}={}){
 for(const img of root.querySelectorAll('img[data-art-source]')){
  const src=img.dataset.artSource,fallback=img.dataset.cardFallback||'',key=src+'|'+fallback;
  img.decoding='async';img.fetchPriority=quality==='full'?'high':'auto';
  if(requests.get(img)===key)continue;requests.set(img,key);
  img.onerror=()=>{if(fallback&&fallback!==src&&requests.get(img)===key){img.onerror=()=>{img.style.opacity='0';};img.src=fallback;}else{img.onerror=null;img.style.opacity='0';}};
  img.src=src;
 }
}
