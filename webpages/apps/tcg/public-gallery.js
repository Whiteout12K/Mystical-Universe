import {renderEffectDescription} from './shared/effect-description.js';
import {bindEffectGlossary,setEffectContext} from './shared/effect-glossary.js';
import {updateEditorLinks} from './shared/editor-access.js';
import {manaCostParts} from './shared/abilities.js';
import {catalog,cardDatabase} from './shared/cards.js';
import {cardImage,releaseCardImages} from './shared/card-image.js?v=move-flow-2';
import {appendCardRules,appendIdentity,formatText,formatParagraphs} from './shared/formatter.js';
import {characterCards,characterTag} from './shared/character-tags.js';
const el=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;};
export function galleryCard(card){const button=el('button','tcg-public-card');button.type='button';button.setAttribute('aria-label','View '+card.name);button.append(cardImage(card),el('span','tcg-public-card-name',card.name));button.onclick=()=>openCard(card);return button;}
// An explanation pop-up; any [Effect] inside it opens its own explanation on top.
function explainEffect(context){
 const open=(name,text)=>{const explanation=el('dialog','tcg-public-dialog tcg-effect-explanation'),heading=el('h2','',name),description=el('p'),close=el('button','tcg-link','Close');renderEffectDescription(description,name,text);close.onclick=()=>explanation.close();explanation.append(heading,description,close);explanation.onclick=e=>{if(e.target===explanation)explanation.close();};explanation.addEventListener('close',()=>explanation.remove(),{once:true});document.body.append(explanation);setEffectContext(explanation,context);bindEffectGlossary(description,open);explanation.showModal();};
 return open;
}
export function openCard(card){
 const dialog=el('dialog','tcg-public-dialog'),image=el('div','tcg-public-full-card'),copy=el('div','tcg-public-card-copy tcg-inspect-actions');dialog.setAttribute('aria-label',card.name);
 image.append(cardImage(card,{immediate:true,quality:'full'}));copy.append(el('h2','',card.name));const cost=el('p');formatText(cost,'Mana '+(card.type==='equipment'?'Equip':'Cast')+' Cost: '+(manaCostParts(card.cost).join(' + ')||'0'));copy.append(cost);const stats=el('p');formatText(stats,Object.entries({HP:card.hp,ATK:card.atk,DEF:card.def,INT:card.int,DP:card.dp}).filter(([,value])=>value!==undefined).map(([key,value])=>value+' '+key).join(' · '));copy.append(stats);const identity=el('p');appendIdentity(identity,card);copy.append(identity);const rules=el('div','tcg-detail-rules');appendCardRules(rules,card);copy.append(rules);const edit=el('a','tcg-link','Open in Card Editor');edit.hidden=true;edit.dataset.tcgEditorLink='';edit.href='/webpages/apps/tcg/card_maker.html?id='+encodeURIComponent(Object.entries(cardDatabase.cards).find(([,d])=>d.game.id===card.id)?.[0]||card.id);copy.append(edit);updateEditorLinks(copy);
 const hint=el('p','tcg-dismiss-hint','Tap or click outside the card view to return.');copy.prepend(hint,el('p','tcg-kicker','CARD DETAILS'));dialog.append(image,copy);dialog.onclick=e=>{if(e.target===dialog)dialog.close();};dialog.addEventListener('close',()=>{releaseCardImages(dialog);dialog.remove();},{once:true});setEffectContext(copy,[card]);bindEffectGlossary(copy,explainEffect([card]));document.body.append(dialog);dialog.showModal();
}
const root=document.querySelector('[data-tcg-gallery]');
if(root){
 const params=new URLSearchParams(location.search),cards=Object.values(catalog),query=root.querySelector('input'),character=root.querySelector('[name=character]'),type=root.querySelector('[name=type]'),grid=root.querySelector('.tcg-public-grid'),count=root.querySelector('[role=status]');
 for(const tag of [...new Set(cards.flatMap(c=>c.characterTags||[]))].sort((a,b)=>Number(a.slice(1))-Number(b.slice(1))))character.add(new Option(tag,tag));character.value=characterTag(params.get('character'));type.value=params.get('type')||'';
 function render(){releaseCardImages(grid);grid.replaceChildren();const words=query.value.trim().toLowerCase().split(/\s+/).filter(Boolean),matches=characterCards(cards,character.value).filter(c=>(!type.value||c.type===type.value)&&words.every(w=>[c.name,c.text,c.type,...(c.identity?.species||[]),...(c.identity?.affiliations||[]),...(c.characterTags||[])].join(' ').toLowerCase().includes(w)));for(const card of matches)grid.append(galleryCard(card));count.textContent=matches.length+' cards';if(!matches.length)grid.append(el('p','','No matching cards. Try another character or search.'));}
 query.oninput=render;character.onchange=type.onchange=render;render();const selected=catalog[params.get('card')];if(selected)openCard(selected);
}
for(const host of document.querySelectorAll('[data-featured-cards]'))for(const id of host.dataset.featuredCards.split(','))if(catalog[id])host.append(galleryCard(catalog[id]));

if(document.querySelector('[data-tcg-editor-link]'))updateEditorLinks();

formatParagraphs(document.querySelector('main')||document.body);
