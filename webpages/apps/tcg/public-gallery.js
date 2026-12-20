import {renderEffectDescription} from './shared/effect-description.js';
import {bindEffectGlossary,setEffectContext} from './shared/effect-glossary.js';
import {updateEditorLinks} from './shared/editor-access.js';
import {manaCostParts} from './shared/abilities.js';
import {catalog,cardDatabase} from './shared/cards.js';
import {cardImage,releaseCardImages} from './shared/card-image.js';
import {appendCardRules,appendIdentity,formatText,formatParagraphs} from './shared/formatter.js';
import {characterCards,characterTag} from './shared/character-tags.js';
import {el} from './shared/dom.js';

export function galleryCard(card){const button=el('button','tcg-public-card');button.type='button';button.setAttribute('aria-label','View '+card.name);button.append(cardImage(card),el('span','tcg-public-card-name',card.name));button.onclick=()=>openCard(card);return button;}
// An explanation pop-up; any [Effect] inside it opens its own explanation on top.
function explainEffect(context){
 const open=(name,text)=>{const explanation=el('dialog','tcg-public-dialog tcg-effect-explanation'),heading=el('h2','',name),description=el('p'),close=el('button','tcg-link','Close');renderEffectDescription(description,name,text);close.onclick=()=>explanation.close();explanation.append(heading,description,close);explanation.onclick=e=>{if(e.target===explanation)explanation.close();};explanation.addEventListener('close',()=>explanation.remove(),{once:true});document.body.append(explanation);setEffectContext(explanation,context);bindEffectGlossary(description,open,{exclude:name});explanation.showModal();};
 return open;
}
export function openCard(card){
 const dialog=el('dialog','tcg-public-dialog tcg-card-inspector'),image=el('div','tcg-public-full-card'),copy=el('div','tcg-public-card-copy tcg-inspect-actions');dialog.setAttribute('aria-label',card.name);
 image.append(cardImage(card,{immediate:true,quality:'full'}));copy.append(el('h2','',card.name));const cost=el('p');formatText(cost,'Mana '+(card.type==='equipment'?'Equip':'Cast')+' Cost: '+(manaCostParts(card.cost).join(' + ')||'0'));copy.append(cost);const stats=el('p');formatText(stats,Object.entries({HP:card.hp,ATK:card.atk,DEF:card.def,INT:card.int,DP:card.dp}).filter(([,value])=>value!==undefined).map(([key,value])=>value+' '+key).join(' · '));copy.append(stats);const identity=el('p');appendIdentity(identity,card);copy.append(identity);const rules=el('div','tcg-detail-rules');appendCardRules(rules,card);copy.append(rules);const edit=el('a','tcg-link','Open in Card Editor');edit.hidden=true;edit.dataset.tcgEditorLink='';edit.href='/webpages/apps/tcg/card_maker.html?id='+encodeURIComponent(Object.entries(cardDatabase.cards).find(([,d])=>d.game.id===card.id)?.[0]||card.id);copy.append(edit);updateEditorLinks(copy);
 const close=el('button','tcg-link tcg-card-inspector-close','Close');close.type='button';close.autofocus=true;close.onclick=()=>dialog.close();
 dialog.append(close,image,copy);dialog.onclick=e=>{if(e.target===dialog)dialog.close();};const linked=!!document.querySelector('[data-tcg-gallery]');if(linked){const url=new URL(location.href);url.searchParams.set('card',card.id);history.replaceState(history.state,'',url);}
 dialog.addEventListener('close',()=>{releaseCardImages(dialog);dialog.remove();if(linked){const url=new URL(location.href);url.searchParams.delete('card');history.replaceState(history.state,'',url);}},{once:true});setEffectContext(copy,[card]);bindEffectGlossary(copy,explainEffect([card]));document.body.append(dialog);dialog.showModal();
}
const root=document.querySelector('[data-tcg-gallery]');
if(root){
 const params=new URLSearchParams(location.search),cards=Object.values(catalog),query=root.querySelector('input'),character=root.querySelector('[name=character]'),type=root.querySelector('[name=type]'),grid=root.querySelector('.tcg-public-grid'),count=root.querySelector('[role=status]'),empty=el('p','tcg-public-empty','No matching cards. Try another character or search.');
 for(const tag of [...new Set(cards.flatMap(c=>c.characterTags||[]))].sort((a,b)=>Number(a.slice(1))-Number(b.slice(1))))character.add(new Option(tag,tag));character.value=characterTag(params.get('character'));type.value=params.get('type')||'';query.value=params.get('q')||'';
 // Build every card once; filtering only shows or hides them, so typing never rebuilds artwork.
 const tiles=characterCards(cards,'').map(card=>({card,node:galleryCard(card),words:[card.name,card.text,card.type,card.affinity,card.rarity,...(card.identity?.species||[]),...(card.identity?.affiliations||[]),...(card.characterTags||[])].join(' ').toLowerCase()}));
 grid.append(...tiles.map(t=>t.node),empty);
 function render(){
  const words=query.value.trim().toLowerCase().split(/\s+/).filter(Boolean),allowed=new Set(characterCards(cards,character.value));let shown=0;
  for(const t of tiles){const show=allowed.has(t.card)&&(!type.value||t.card.type===type.value)&&words.every(w=>t.words.includes(w));t.node.hidden=!show;if(show)shown++;}
  count.textContent=shown+(shown===1?' card':' cards');empty.hidden=shown>0;
  // Keep filters in the address bar so a copied link or Back restores this view.
  const url=new URL(location.href);for(const [key,value] of [['q',query.value.trim()],['character',character.value],['type',type.value]])value?url.searchParams.set(key,value):url.searchParams.delete(key);history.replaceState(history.state,'',url);
 }
 query.oninput=render;character.onchange=type.onchange=render;render();
 // "/" jumps to the search box, as on most sites.
 addEventListener('keydown',e=>{if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName||'')&&!document.querySelector('dialog[open]')){e.preventDefault();query.focus();}});
 const selected=catalog[params.get('card')];if(selected)openCard(selected);
}
for(const host of document.querySelectorAll('[data-featured-cards]'))for(const id of host.dataset.featuredCards.split(','))if(catalog[id])host.append(galleryCard(catalog[id]));

if(document.querySelector('[data-tcg-editor-link]'))updateEditorLinks();

formatParagraphs(document.querySelector('main')||document.body);
