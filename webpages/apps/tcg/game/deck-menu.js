import {cards} from '../shared/cards.js';
import {availableDecks,saveDeck,deleteDeck,deckAnalysis,matchingCards} from './deck-tools.js';
const el=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const button=(text,fn)=>{const n=el('button','',text);n.type='button';n.onclick=fn;return n;};
const field=(label,input)=>{const n=el('label','tcg-tool-field');n.append(el('span','',label),input);return n;};
export function cardFilters(onChange,initial={}){
 const bar=el('div','tcg-library-filters'),search=el('input',''),controls={query:search};search.type='search';search.placeholder='Name or rules…';search.setAttribute('aria-label','Search cards');search.value=initial.query||'';
 bar.append(search);
 for(const [key,label,values]of [['type','Card Type',['character','location','skill','equipment','district']],['affinity','Affinity',['light','shadow','fire','water','wind','earth']],['cost','Mana Cost',['0','1','2','3','4','5','6','7']]]){
  const select=el('select','');select.setAttribute('aria-label',label);select.append(new Option('All '+(key==='type'?'Types':key==='cost'?'Costs':'Affinities'),''));for(const v of values)select.append(new Option(key==='cost'?(v==='7'?'7+':v):v[0].toUpperCase()+v.slice(1),v));select.value=initial[key]||'';controls[key]=select;bar.append(select);
 }
 const read=()=>Object.fromEntries(Object.entries(controls).map(([k,c])=>[k,c.value]));for(const c of Object.values(controls))c.addEventListener(c===search?'input':'change',()=>onChange(read()));
 return {bar,read};
}
export function deckTools({read,apply,onChange,inspect,player}){
 const root=el('div','tcg-deck-tools'),savedRow=el('div','tcg-deck-saved'),picker=el('select',''),name=el('input',''),notice=el('p','tcg-tool-notice'),analysis=el('div','tcg-deck-analysis'),list=el('div','tcg-deck-list');let selected='',filter={};
 picker.setAttribute('aria-label','Deck for Player '+player);name.maxLength=60;name.placeholder='Deck name';name.setAttribute('aria-label','Deck name for Player '+player);notice.setAttribute('role','status');
 let storage;try{storage=localStorage;}catch{}
 const stored=()=>availableDecks(storage);
 const paintPicker=()=>{remove.disabled=!selected||!!stored().find(d=>d.id===selected)?.preset;picker.replaceChildren(new Option('Custom Deck',''));for(const d of stored())picker.append(new Option(d.name+(d.preset?' · Preset':''),d.id));picker.value=selected;};
 const protect=fn=>{try{notice.textContent=fn()||'';}catch(e){notice.textContent=e.name==='QuotaExceededError'?'Device storage is full. Remove an unused saved deck.':storage?e.message:'Saving is unavailable in this browser.';}};
 const save=duplicate=>protect(()=>{if(!storage)throw Error('Saving is unavailable in this browser.');const current=stored().find(d=>d.id===selected),saved=saveDeck(storage,read(),{id:duplicate||current?.preset?'':selected,name:(name.value.trim()||current?.name||'My Deck')+(duplicate?' (Copy)':'')});selected=saved.id;name.value=saved.name;paintPicker();return duplicate?'Created a copy.':'Saved on this device.';});
 picker.addEventListener('focus',paintPicker);
 picker.onchange=()=>{selected=picker.value;const d=stored().find(d=>d.id===selected);remove.disabled=!selected||!!d?.preset;if(d){name.value=d.name;apply(d);refresh();onChange();}};
 const remove=button('Delete',()=>protect(()=>{if(!storage||!selected||stored().find(d=>d.id===selected)?.preset)throw Error('Choose one of your saved decks to delete.');deleteDeck(storage,selected);selected='';name.value='';paintPicker();}));
 savedRow.append(field('Load Deck',picker),field('Save As',name),button('Save',()=>save(false)),button('Duplicate',()=>save(true)),remove);root.append(savedRow,notice,analysis);
 const filters=cardFilters(value=>{filter=value;paintList();});root.append(filters.bar,list);
 function paintList(){
  const deck=read().deck,counts={};for(const id of deck)counts[id]=(counts[id]||0)+1;
  list.replaceChildren();for(const c of matchingCards(cards,filter)){
   const row=el('div','tcg-deck-item'),view=button(c.name,()=>inspect(c)),meta=el('span','tcg-deck-item-meta',c.type+(c.subtype?' · '+c.subtype:'')),amount=el('select','');view.className='tcg-card-name-button';
   amount.setAttribute('aria-label',c.name+' copies for Player '+player);for(const n of [0,1,2])amount.append(new Option(String(n),String(n)));amount.value=String(counts[c.id]||0);
   amount.onchange=()=>{const current=read(),next=current.deck.filter(id=>id!==c.id);next.push(...Array(Number(amount.value)).fill(c.id));apply({...current,deck:next});refresh(false);onChange();};row.append(view,meta,amount);list.append(row);
  }
  if(!list.children.length)list.append(el('p','tcg-muted','No cards match these filters.'));
 }
 function refresh(repaint=true){
  const current=read(),data=deckAnalysis(current.deck,current.leader,current.district);analysis.replaceChildren();
  const totals=el('div','tcg-deck-totals');for(const [type,count]of Object.entries(data.types))totals.append(el('span','',count+' '+(type[0].toUpperCase()+type.slice(1))+(count===1||type==='equipment'?'':'s')));
  const curve=el('div','tcg-mana-curve');curve.setAttribute('aria-label','Mana curve for the draw pile, including equipment attachment costs');const max=Math.max(1,...data.curve);
  for(const [cost,count]of data.curve.entries()){const bar=el('span','');bar.style.setProperty('--curve-height',Math.max(2,count/max*36)+'px');bar.title=count+' cards at '+cost+(cost===7?'+':'')+' mana';bar.append(el('small','',String(count)),el('i',''),el('small','',cost===7?'7+':String(cost)));curve.append(bar);}
  const note=el('p','tcg-muted','Mana curve · Draw pile · Equip costs included');analysis.append(totals,curve,note);
  const needs=Object.keys(data.affinities).filter(color=>!data.sources[color]);if(needs.length)analysis.append(el('p','tcg-mana-warning','No location source for '+needs.join(', ')+'. Character effects may still supply mana.'));
  root.dispatchEvent(new CustomEvent('deckchange',{detail:data}));if(repaint)paintList();
 }
 paintPicker();refresh();return {element:root,refresh};
}
