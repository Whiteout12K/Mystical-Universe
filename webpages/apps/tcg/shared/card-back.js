// Native image decoding is more reliable than CSS masks on scaled mobile cards.
// The original asset is reused; this does not generate or store card renders.
export function createCardBack(){
 const back=document.createElement('span');back.className='tcg-card-back tcg-card-back-native';back.setAttribute('aria-hidden','true');
 const image=document.createElement('img');image.className='tcg-card-back-emblem';image.alt='';image.loading='eager';image.decoding='async';image.draggable=false;
 const fallback=document.createElement('span');fallback.className='tcg-card-back-fallback';fallback.textContent='✦';fallback.hidden=true;
 image.onerror=()=>{image.hidden=true;fallback.hidden=false;};image.src='/images/website/torch_round_trans.png';back.append(image,fallback);return back;
}
