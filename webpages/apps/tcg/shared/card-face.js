import {authoredCard,appendCardRules,appendIdentity} from './formatter.js';
import {hydrateCardArt} from './card-art.js';
import {cardIcon} from './card-icons.js';
// Static printed card face; live game state is rendered separately by the table.
import {elements} from './elements.js';
const faces=new WeakMap();
const palette={light:['#c3a84f','#3e3827'],shadow:['#8367a8','#2d213a'],water:['#4f95be','#1b3548'],fire:['#c57453','#452620'],earth:['#8c9a53','#303623'],wind:['#5aa99c','#1b3a37']};
const make=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;};
export function cardFace(d,{hydrate=true}={}){
 if(faces.has(d)){const copy=faces.get(d).cloneNode(true);if(hydrate)hydrateCardArt(copy);return copy;}
 const original=authoredCard(d),rarity=(d.rarity||original?.rarity||'C').toLowerCase(),shell=make('div','maker-shell rarity-'+rarity+' maker-type-'+d.type),card=make('div','maker-card card-'+rarity+' maker-type-'+d.type+(original?.design?.full_art_rules?' maker-full-art-rules':''));
 const colors=palette[d.affinity]||['#b8a574','#3a3940'];shell.style.setProperty('--a',colors[0]);shell.style.setProperty('--b',colors[1]);
 const art=make('img','card-art');art.dataset.artSource=original?.art||d.image||'';art.alt=d.name;if(d.image)art.dataset.cardFallback=d.image;
 if(art.dataset.artSource){art.style.objectPosition=original?.design?.art_position||'center';if(!original)art.style.objectFit='contain';card.append(art);const icon=cardIcon(d);if(icon){const badge=make('span','maker-type-badge');badge.append(icon);card.append(badge);}}
 else{const placeholder=make('div','maker-location-art'+(d.minion?' maker-minion-back':'')),icon=cardIcon(d);if(icon)placeholder.append(icon);else placeholder.textContent=({district:'⌘',location:'◇'})[d.type]||(d.minion?'♜':'');if(d.minion){placeholder.replaceChildren();const seal=make('img','maker-minion-seal');seal.src='/webpages/apps/tcg/shared/mana-colorless.svg';seal.alt='Facedown minion';placeholder.append(seal);}card.append(placeholder);}
 card.append(make('div','art-shade'),make('div','card-pattern'),make('div','inner-frame'),make('div','corner tl'),make('div','corner br'));
 if(original?.role){const role=make('img','card-role');role.src=original.role;role.alt='Role';card.append(role);}
 const stats=make('div','stats');
 const rows=d.spellMode||d.noAttack?[]:d.type==='character'?[['hp','HP',d.hp],['attack','ATK',d.atk],['defense','DEF',d.def],['intelligence','INT',d.int]]:d.hp?[['hp','HP',d.hp],['defense','DEF',d.def],['intelligence','DP',d.dp||0]]:[['attack','BONUS',d.bonus||d.atk||d.def||d.int||0]];
 for(const [kind,label,value]of rows){const stat=make('div','stat '+kind+(label==='DP'?' district-points':'')),text=make('div','stat-text');text.append(make('span','stat-label',label),make('span','stat-value',String(value||0)));stat.append(text);stats.append(stat);}
 const info=make('div','card-info');appendCardRules(info,d);
 const mana=make('div','maker-mana-cost');mana.setAttribute('aria-label',(d.type==='equipment'?'Equip cost: ':'Mana cost: ')+Object.entries(d.cost||{}).map(([color,count])=>count+' '+color).join(', '));
 for(const color of elements)for(let i=0;i<(d.cost?.[color]||0);i++){const dot=make('span','maker-mana-dot mana-dot-'+color);dot.title=color+' mana';mana.append(dot);}card.append(mana);
 const subtype=make('div','card-subtype');appendIdentity(subtype,d);subtype.title=subtype.textContent;
 card.append(stats,info,make('div','card-category',d.type.toUpperCase()),make('div','card-name',d.name),subtype,make('div','card-id',original?.card_number||''),make('div','card-rarity '+rarity,d.rarity||original?.rarity||'C'),make('div','card-legal','Mystical Legends © · All Rights Reserved'));
 const streaks=make('span','card-type-streaks');streaks.setAttribute('aria-hidden','true');shell.append(streaks,card);faces.set(d,shell.cloneNode(true));if(hydrate)hydrateCardArt(shell);return shell;
}
// Written on the card shell that reads it (non-inherited, see card-face.css), so fitting a
// card restyles one element instead of all of the card's text and decorations.
const observer=new ResizeObserver(entries=>{for(const {target,contentRect}of entries)(target.querySelector(':scope>.maker-shell')||target).style.setProperty('--maker-scale',Math.max(.05,Math.min((contentRect.width-12)/430,(contentRect.height-12)/602)))});
export function fitCard(card){card.dataset.fitted='';observer.observe(card);}
// Kept board sections stay in the page across redraws; observe their cards again.
export function unfitCards(root){for(const card of root.querySelectorAll('[data-fitted]'))observer.unobserve(card);}
export function refitCards(root){for(const card of root.querySelectorAll('[data-fitted]'))observer.observe(card);}
export function unfitCard(card){observer.unobserve(card);}
export function releaseCardSizing(){observer.disconnect();}

