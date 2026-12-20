import {characterCards,characterTag,galleryURL} from './shared/character-tags.js';
const section=document.querySelector('[data-character-tcg]');
if(section){
 const cap=6,more=section.querySelector('[data-tcg-more]');
 let revision=0,visible=false,expanded=false,previousTag='';
 const styles=()=>{for(const href of ['/webpages/apps/tcg/shared/card-face.css','/webpages/apps/tcg/shared/formatter.css','/webpages/apps/tcg/site.css'])if(!document.querySelector('link[href="'+href+'"]')){const link=document.createElement('link');link.rel='stylesheet';link.href=href;document.head.append(link);}};
 async function render(){if(!visible)return;const current=++revision,tag=characterTag(section.dataset.character||new URLSearchParams(location.search).get('char')||'C1');styles();
  if(tag!==previousTag){expanded=false;previousTag=tag;}
  const [{catalog},{cardImage,releaseCardImages}]=await Promise.all([import('./shared/cards.js'),import('./shared/card-image.js')]);if(current!==revision)return;
  const grid=section.querySelector('[data-character-cards]'),cards=characterCards(Object.values(catalog),tag);releaseCardImages(grid);grid.replaceChildren();
  for(const card of cards.slice(0,expanded?cards.length:cap)){const link=document.createElement('a');link.className='tcg-public-card';link.href=galleryURL(tag,card.id);link.setAttribute('aria-label','View '+card.name+' in Card Gallery');link.append(cardImage(card));const name=document.createElement('span');name.className='tcg-public-card-name';name.textContent=card.name;link.append(name);grid.append(link);}
  more.hidden=cards.length<=cap;
  more.textContent=expanded?'Show Fewer Cards':'Show All '+cards.length+' Cards';
  more.setAttribute('aria-expanded',String(expanded));
  section.querySelector('[data-tcg-gallery-link]').href=galleryURL(cards.length?tag:'');
  section.querySelector('[data-tcg-count]').textContent=cards.length?cards.length+(cards.length===1?' related card':' related cards'):'Explore the full collection.';
 }
 more.onclick=()=>{expanded=!expanded;render();};
 document.addEventListener('tcg-character-change',()=>render());
 if('IntersectionObserver' in window){const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){visible=true;observer.disconnect();render();}},{rootMargin:'300px'});observer.observe(section);}else{visible=true;render();}
}
