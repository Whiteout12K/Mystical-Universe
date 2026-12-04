import {authoredCard,appendCardRules,appendIdentity} from './formatter.js';
// Static printed card face; live game state is rendered separately by the table.
document.addEventListener('error',event=>{const image=event.target;if(image instanceof HTMLImageElement&&image.dataset.cardFallback&&image.getAttribute('src')!==image.dataset.cardFallback)image.src=image.dataset.cardFallback;},true);
const make=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;};
export function cardFace(d){
 const original=authoredCard(d),rarity=(d.rarity||original?.rarity||'C').toLowerCase(),shell=make('div','maker-shell rarity-'+rarity),card=make('div','maker-card card-'+rarity+' maker-type-'+d.type);
 const art=make('img','card-art');art.src=original?.art||d.image||'';art.alt=d.name;if(d.image)art.dataset.cardFallback=d.image;
 if(art.getAttribute('src')){art.style.objectPosition=original?.design?.art_position||'center';if(!original)art.style.objectFit='contain';card.append(art);}
 else card.append(make('div','maker-location-art',({district:'⌘',location:'◇',skill:'✧',equipment:'◈'})[d.type]));
 card.append(make('div','art-shade'),make('div','card-pattern'),make('div','inner-frame'),make('div','corner tl'),make('div','corner br'));
 if(original?.role){const role=make('img','card-role');role.src=original.role;role.alt='Role';card.append(role);}
 const stats=make('div','stats');
 const rows=d.type==='character'?[['hp','HP',d.hp],['attack','ATK',d.atk],['defense','DEF',d.def],['intelligence','INT',d.int]]:d.hp?[['hp','HP',d.hp],['defense','DEF',d.def],['intelligence','DP',d.dp||0]]:[['attack','BONUS',d.bonus||d.atk||d.def||d.int||0]];
 for(const [kind,label,value]of rows){const stat=make('div','stat '+kind+(label==='DP'?' district-points':'')),text=make('div','stat-text');text.append(make('span','stat-label',label),make('span','stat-value',String(value||0)));stat.append(text);stats.append(stat);}
 const info=make('div','card-info');appendCardRules(info,d);
 const mana=make('div','maker-mana-cost');mana.setAttribute('aria-label',(d.type==='equipment'?'Equip cost: ':'Mana cost: ')+Object.entries(d.cost||{}).map(([color,count])=>count+' '+color).join(', '));
 for(const color of ['colorless','light','shadow','fire','water','wind','earth'])for(let i=0;i<(d.cost?.[color]||0);i++){const dot=make('span','maker-mana-dot mana-dot-'+color);dot.title=color+' mana';mana.append(dot);}card.append(mana);
 const subtype=make('div','card-subtype');appendIdentity(subtype,d);subtype.title=subtype.textContent;
 card.append(stats,info,make('div','bottom-panel name-'+rarity),make('div','card-category',d.type.toUpperCase()),make('div','card-name',d.name),subtype,make('div','card-id',original?.card_number||'PROTOTYPE'),make('div','card-rarity '+rarity,d.rarity||original?.rarity||'C'),make('div','card-legal','Mystical Legends © · All Rights Reserved'));
 shell.append(card);return shell;
}
const observer=new ResizeObserver(entries=>{for(const {target,contentRect}of entries)target.style.setProperty('--maker-scale',Math.max(.05,Math.min((contentRect.width-12)/430,(contentRect.height-12)/602)))});
export function fitCard(card){observer.observe(card);}
export function releaseCardSizing(){observer.disconnect();}

