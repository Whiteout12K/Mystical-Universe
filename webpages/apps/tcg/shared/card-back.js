// Native image decoding is more reliable than CSS masks on scaled mobile cards.
// One shared rasterized back replaces scaled masks and repeated decorative layers.
export function createCardBack(){
 const back=document.createElement('span');back.className='tcg-card-back tcg-card-back-native';back.setAttribute('aria-hidden','true');
 const image=document.createElement('img');image.className='tcg-card-back-art';image.alt='';image.loading='eager';image.decoding='async';image.draggable=false;
 const fallback=document.createElement('span');fallback.className='tcg-card-back-fallback';fallback.textContent='✦';fallback.hidden=true;
 image.onerror=()=>{image.hidden=true;fallback.hidden=false;};image.width=430;image.height=602;image.src='/images/ai_ML/tcg-card-back.png';back.append(image,fallback);return back;
}
