import {compareCards} from './card-order.js';
// Character associations are ordinary card metadata, shared by every gallery.
export const characterTag=value=>/^c\d+/i.exec(String(value||''))?.[0].toUpperCase()||'';
export function characterTagOptions(roster){
 const grouped=new Map();
 for(const [id,character] of Object.entries(roster)){
  const tag=characterTag(character.base_character||id);
  if(!tag||!character.name)continue;
  if(!grouped.has(tag))grouped.set(tag,[]);
  grouped.get(tag).push(character.name);
 }
 return [...grouped].sort(([a],[b])=>Number(a.slice(1))-Number(b.slice(1)))
  .map(([tag,names])=>[tag,[...new Set(names)].join(' / ')+' · '+tag]);
}
export function characterCards(cards,value){const tag=characterTag(value);return cards.filter(card=>!tag||(card.characterTags||[]).includes(tag)).sort(compareCards);}
export const galleryURL=(tag='',id='',type='')=>'/webpages/apps/tcg/gallery.html'+(tag||id||type?'?'+new URLSearchParams({...tag&&{character:characterTag(tag)},...id&&{card:id},...type&&{type}}):'');
