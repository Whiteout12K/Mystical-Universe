import {catalog,minionDefinition} from '../shared/cards.js';
import {constructDefinition} from '../shared/constructs.js';
import {formatText} from '../shared/formatter.js';
// Damage amounts in announcements are always red and never mention HP.
export const damagePattern=/[−-]?\d+ damage\b/g;
const escape=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const typeColors={character:'#f0abb1',district:'#e8cd82',location:'#acd7a3',skill:'#a8c6ff',equipment:'#d0b1f1'};
export function eventText(parent,text,{players=[],onCard=null}={}){
 parent.replaceChildren();const names=new Map();for(const card of Object.values(catalog))names.set(card.name,{card});for(const player of players){for(const unit of player.characters||[])if(unit.minion){const card=constructDefinition(minionDefinition,unit.minion);if(!names.has(card.name))names.set(card.name,{card});}names.set(player.name,{player});}
 const pattern=[...names.keys()].filter(Boolean).sort((a,b)=>b.length-a.length).map(escape).join('|');let offset=0;
 const append=value=>{if(!value)return;let offset=0;for(const match of String(value).matchAll(damagePattern)){plain(value.slice(offset,match.index));const hit=document.createElement('span');hit.className='tcg-damage-text';hit.style.color='#ff4d4d';hit.textContent=match[0];parent.append(hit);offset=match.index+match[0].length;}plain(value.slice(offset));};
 const plain=value=>{if(!value)return;const span=document.createElement('span');formatText(span,value);parent.append(span);};
 if(!pattern){append(text);return;}
 for(const match of String(text).matchAll(new RegExp(pattern,'g'))){append(text.slice(offset,match.index));const entry=names.get(match[0]),node=document.createElement(entry.card&&onCard?'button':'span');node.textContent=match[0];if(entry.player){node.className='tcg-player-name';node.style.color='#aeb0b7';}else{node.className='tcg-log-card';node.style.color=typeColors[entry.card.type]||'#ead4a5';if(onCard){node.type='button';node.onclick=()=>onCard(entry.card);}}parent.append(node);offset=match.index+match[0].length;}
 append(text.slice(offset));
}
