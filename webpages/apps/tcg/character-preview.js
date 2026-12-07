import {characterTag,galleryURL} from './shared/character-tags.js';
const section=document.querySelector('[data-character-tcg]');
if(section){
 let revision=0,visible=false;
 const styles=()=>{for(const href of ['/webpages/apps/tcg/shared/card-face.css?v=battle-clarity-1','/webpages/apps/tcg/site.css?v=unified-1'])if(!document.querySelector('link[href="'+href+'"]')){const link=document.createElement('link');link.rel='stylesheet';link.href=href;document.head.append(link);}};
 async function render(){if(!visible)return;const current=++revision,tag=characterTag(section.dataset.character||new URLSearchParams(location.search).get('char')||'C1');styles();
  const [{catalog},{cardImage,releaseCardImages},{characterPortraitCards}]=await Promise.all([import('./shared/cards.js'),import('./shared/card-image.js?v=move-flow-2'),import('./shared/character-tags.js')]);if(current!==revision)return;
  const grid=section.querySelector('[data-character-cards]'),cards=characterPortraitCards(Object.values(catalog),tag);releaseCardImages(grid);grid.replaceChildren();
  for(const card of cards.slice(0,6)){const link=document.createElement('a');link.className='tcg-public-card';link.href=galleryURL(tag,card.id,'character');link.setAttribute('aria-label','View '+card.name+' in Card Gallery');link.append(cardImage(card));const name=document.createElement('span');name.className='tcg-public-card-name';name.textContent=card.name;link.append(name);grid.append(link);}
  section.querySelector('[data-tcg-gallery-link]').href=galleryURL(tag,'','character');section.querySelector('[data-tcg-count]').textContent=cards.length?cards.length+' character cards':'Character cards are on the way. Explore the full collection.';
 }
 document.addEventListener('tcg-character-change',()=>render());
 if('IntersectionObserver' in window){const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){visible=true;observer.disconnect();render();}},{rootMargin:'300px'});observer.observe(section);}else{visible=true;render();}
}
