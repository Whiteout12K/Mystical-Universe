import {cardImage} from '../shared/card-image.js';
import {definition,abilityState,reactionDetails,characterAttacks} from './engine.js';
import {cardAbilities} from '../shared/abilities.js';
import {fitCard} from '../shared/card-face.js';
import {appendCardRules,formatText} from '../shared/formatter.js';
import {modifierStats,statusLabels,shieldValue,compactStatusLabel,expandedStatusLabel} from '../shared/modifiers.js';
import {cardIcon,cardIconKind} from '../shared/card-icons.js';
import {statusPrevents} from '../shared/status-codex.js';
import {el} from '../shared/dom.js';

function mini(item){const face=el('span','tcg-mini-face');face.setAttribute('aria-hidden','true');face.append(cardImage(definition(item)));fitCard(face);return face;}
export function attachmentDetails(character,{inspectItem,back}){
 const section=el('section','tcg-attachment-details'),slots=new Map();
 for(const [label,items]of [['Skills',character.skills],['Equipment',character.equipment]]){
  if(!items.length)continue;section.append(el('h4','',label));
  for(const item of items){
   const d=definition(item);
   const entry=el('article','tcg-attachment-entry'),heading=el('div','tcg-attachment-row'),copy=el('span','tcg-attachment-name'),open=el('button','tcg-attachment-arrow','↗'),rules=el('div','tcg-detail-rules tcg-attachment-rules');
   open.type='button';open.setAttribute('aria-label','View attached '+d.name);open.title='Open '+d.name;open.onclick=e=>{e.preventDefault();inspectItem(item,back);};
   const type=el('small','');type.append(cardIcon(d),document.createTextNode(d.subtype||d.type));copy.append(el('strong','',d.name),type);heading.append(mini(item),copy,open);slots.set(item.uid,appendCardRules(rules,d));entry.append(heading,rules);section.append(entry);
  }
 }
 return {element:section,slots};
}
// Attached Skills and Equipment peek out beneath the character; each peek opens that card.
// (The old vertical icon strip beside the card was removed; peeks replace it.)
export function mountAttachments(card,character,{inspectItem,inspectCharacter}){
 const items=[...character.equipment,...character.skills],shown=items.slice(0,5);
 for(const [index,item]of shown.entries()){
  const d=definition(item),layer=el('span','tcg-equipment-underlay tcg-mini-face'),tab=el('span','tcg-equipment-tab');layer.style.setProperty('--equipment-offset',(index+1)*14+'px');layer.style.zIndex=String(-1-index);layer.dataset.equipmentUid=item.uid;tab.tabIndex=0;tab.setAttribute('role','button');tab.setAttribute('aria-label','View attached '+d.name);tab.title=d.name+' · '+(d.subtype||d.type);
  const open=()=>index===shown.length-1&&items.length>shown.length?inspectCharacter():inspectItem(item,inspectCharacter);
  layer.append(cardImage(d),tab);fitCard(layer);tab.addEventListener('pointerdown',e=>e.stopPropagation());tab.addEventListener('click',e=>{e.stopPropagation();open();});tab.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();e.stopPropagation();open();}});card.append(layer);
 }
 card.dataset.stackPeek=String(shown.length*14);
}
export function mountStatus(card,character,game,interactive,onEffect=null,{statChanges=null,onStat=null}={}){
 card.querySelector(':scope>.tcg-field-status')?.remove();
 const status=el('span','tcg-field-status');
 if(character.minion)status.append(el('span','is-minion-kind',definition(character).name));
 if(character.rested)status.append(el('span','is-resting','Resting'));else if(character.attacked&&!statusPrevents(character,'attack'))status.append(el('span','is-used','Acted'));
 const modifiers=modifierStats(character),buffs={ATK:(character.tempAtk||0)+(character.tempStats?.atk||0)+(modifiers.atk||0),DEF:(character.tempStats?.def||0)+(modifiers.def||0),INT:(character.tempStats?.int||0)+(modifiers.int||0),HP:(character.tempHp||0)+(modifiers.hp||0)};
 // Expanded card view: one pill per changed stat (every source: effects, buffs, equipment,
 // auras, district, locations), each opening its full breakdown. The field keeps compact pills.
 if(onEffect&&statChanges)for(const {stat,amount}of statChanges){const label=(amount>0?'+':amount<0?'−':'±')+Math.abs(amount)+' '+stat.toUpperCase(),item=el('button','is-effect is-stat-change');item.type='button';formatText(item,label);item.title='Where this '+stat.toUpperCase()+' comes from';item.addEventListener('pointerdown',e=>e.stopPropagation());item.onclick=e=>{e.stopPropagation();onStat?.(stat);};item.onkeydown=e=>e.stopPropagation();status.append(item);}
 else for(const [stat,value]of Object.entries(buffs))if(value){const item=el('span','is-buffed');formatText(item,(value>0?'+':'')+value+' '+stat);status.append(item);}
 const shield=shieldValue(character);if(shield){const item=el('span','tcg-shield-badge','+'+shield);item.setAttribute('aria-label',shield+' Shield');status.append(item);}
 if(!onEffect&&card.dataset.awakeningState){const star=el('span','tcg-awakening-indicator is-'+card.dataset.awakeningState,'✦');star.setAttribute('aria-label','Awakening '+card.dataset.awakeningLabel);star.title=card.dataset.awakeningDescription;status.append(star);}
 for(const label of statusLabels(character,{includeShield:false,includeStats:false})){const item=el(onEffect?'button':'span','is-effect');formatText(item,onEffect?expandedStatusLabel(label):compactStatusLabel(label));item.title=label;if(onEffect){item.type='button';item.title='Explain '+label;item.addEventListener('pointerdown',e=>e.stopPropagation());item.onclick=e=>{e.stopPropagation();onEffect(label);};item.onkeydown=e=>e.stopPropagation();}status.append(item);}
 const attachments=[...(character.skills||[]),...(character.equipment||[])];if(attachments.length){const icons=el('span','tcg-overhead-attachments');icons.title=attachments.map(item=>definition(item).name).join(' · ');icons.setAttribute('aria-label',icons.title);for(const item of attachments.slice(0,4))icons.append(cardIcon(definition(item)));if(attachments.length>4)icons.append(document.createTextNode('+'+(attachments.length-4)));status.append(icons);}
 const reactions=(game.pendingReactions||[]).filter(r=>[character,...(character.skills||[]),...(character.equipment||[])].some(c=>c.uid===r.sourceUid)&&reactionDetails(game,r.id)?.state.enabled).length;if(reactions){const ready=el('span','is-ready','↳ '+reactions);ready.title='Optional paid reactions available';status.append(ready);}
 if(interactive){const available=[character,...(character.skills||[]),...(character.equipment||[])].flatMap(source=>cardAbilities(definition(source)).filter(a=>abilityState(game,source,a).enabled));const attacks=!character.attacked&&!character.rested&&!statusPrevents(character,'attack')&&characterAttacks(character).length;if(available.length||attacks){const ready=el('span','is-ready','◇ '+(available.length+(attacks?1:0)));ready.title=available.length+' available abilities'+(attacks?' · Attack available':'');ready.setAttribute('aria-label',ready.title);status.append(ready);}}
 if(status.children.length){if(onEffect){card.append(status);return;}status.tabIndex=0;status.setAttribute('role','button');status.setAttribute('aria-label','Inspect '+definition(character).name+' effects and attachments');const inspect=()=>card.dispatchEvent(new CustomEvent('tcg-inspect'));status.onclick=e=>{e.stopPropagation();inspect();};status.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();e.stopPropagation();inspect();}};card.append(status);}
}
