// Character associations are ordinary card metadata, shared by every gallery.
export const characterTag=value=>/^c\d+/i.exec(String(value||''))?.[0].toUpperCase()||'';
export const characterPortraitCards=(cards,value)=>characterCards(cards,value).filter(card=>card.type==='character');
export function characterCards(cards,value){const tag=characterTag(value);return cards.filter(card=>!tag||(card.characterTags||[]).includes(tag)).sort((a,b)=>Number(a.print?.card_number?.match(/\d+/)?.[0]||0)-Number(b.print?.card_number?.match(/\d+/)?.[0]||0)||a.name.localeCompare(b.name));}
export const galleryURL=(tag='',id='',type='')=>'/webpages/apps/tcg/gallery.html'+(tag||id||type?'?'+new URLSearchParams({...tag&&{character:characterTag(tag)},...id&&{card:id},...type&&{type}}):'');
