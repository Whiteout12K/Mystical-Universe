import {inspectDeck,deckSuggestions} from './features/deck-insights.js';
import {cards,catalog,districts,deckPresets} from '../shared/cards.js';
import {readDecks,saveDeck,deleteDeck} from './deck-tools.js?v=deck-menu-1';
import {deckSections,drawCopies,deckCompletionError,setDeckRole,deckFromTemplate} from './deck-selection.js';
import {cardFilters} from './deck-menu.js?v=deck-roles-1';
import {matchingCards} from './deck-tools.js?v=deck-menu-1';
import {confirmTurn} from './turn-confirm.js?v=deck-menu-1';
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const button=(text,fn)=>{const b=el('button','',text);b.type='button';b.onclick=fn;return b;};
const closeTop=()=>[...document.querySelectorAll('dialog[open]')].at(-1)?.close();
export function savedDeckSection({storage,cardView,inspect,popup,releaseCardImages,unfitCard}){
 const section=el('section','tcg-saved-decks'),heading=el('div','tcg-saved-heading'),list=el('div','tcg-saved-list'),notice=el('p','tcg-muted');notice.setAttribute('role','status');
 const title=el('h3','','Saved Decks'),profile=el('p','tcg-saved-profile'),create=button('+ New Deck',()=>edit());heading.append(title,create);section.append(heading,profile,list,notice,el('p','tcg-art-notice','AI was used to create the card images, based on original characters created entirely by the artist of Mystical Legends. Official artwork will eventually replace these AI-generated images.'));
 function clean(grid){releaseCardImages(grid);for(const card of grid.querySelectorAll('.tcg-card'))unfitCard(card);}
 function paint(){
  const records=readDecks(storage);title.textContent='Saved Decks · '+records.length+' / 10';profile.textContent=storage.label;notice.textContent=storage.message;create.disabled=!storage.loaded||records.length>=10;list.replaceChildren();
  if(!storage.loaded){list.append(el('p','tcg-muted','Loading your decks…'));return;}
  if(!records.length)list.append(el('p','tcg-deck-empty','Your decks will appear here. Create one from the card library.'));
  for(const record of records){
   const row=el('div','tcg-saved-row'),copy=el('div','tcg-saved-copy'),actions=el('div','tcg-saved-actions');copy.append(el('strong','',record.name),el('small','',catalog[record.leader].name+' · '+catalog[record.district].name));
   const view=button('View',()=>viewDeck(record)),change=button('Edit',()=>edit(record));view.setAttribute('aria-label','View '+record.name);change.setAttribute('aria-label','Edit '+record.name);actions.append(view,change);row.append(copy,actions);list.append(row);
  }
 }
 function viewDeck(record){
  const content=el('div'),front=el('div','tcg-library-grid tcg-deck-roles'),grid=el('div','tcg-library-grid tcg-deck-view-grid'),parts=deckSections(record),counts=new Map();let dialog;
  const open=c=>inspect(c,{parent:dialog,back:closeTop});
  for(const [role,id]of [['Leader',parts.leader],['District',parts.district]]){const cell=el('div','tcg-deck-view-card');cell.append(el('strong','tcg-deck-role-label',role),cardView(catalog[id],null,null,{fit:false,onInspect:open}));front.append(cell);}
  for(const id of parts.draw)counts.set(id,(counts.get(id)||0)+1);
  content.append(el('p','tcg-muted','40 cards · 1 Leader + 1 District + 38 draw cards'),front,el('h3','tcg-deck-draw-title','Draw Pile · 38'),grid);
  for(const [id,count]of counts){const cell=el('div','tcg-deck-view-card');cell.append(cardView(catalog[id],null,null,{fit:false,onInspect:open}),el('span','tcg-deck-copy-count',count+'×'));grid.append(cell);}
  dialog=popup(record.name,content,{closeOnly:true});dialog.addEventListener('close',()=>{clean(front);clean(grid);},{once:true});
 }
 function chooseTemplate(){
  const content=el('div','tcg-template-picker'),choices=el('div','tcg-template-choices');let dialog;
  content.append(el('p','tcg-muted','Choose a balanced 40-card starting deck. You can change its cards, Leader and District afterward.'));
  for(const template of deckPresets){
   const row=el('section','tcg-template-choice'),preview=el('div','tcg-template-preview'),copy=el('div','tcg-template-copy');
   preview.append(cardView(catalog[template.leader],null,null,{fit:false,onInspect:card=>inspect(card,{parent:dialog,back:closeTop})}));
   copy.append(el('h3','',template.name),el('p','',template.description),button('Use '+template.name,()=>{dialog.close();edit(null,template);}));row.append(preview,copy);choices.append(row);
  }
  content.append(choices);dialog=popup('Choose a Deck Template',content,{closeOnly:true});dialog.addEventListener('close',()=>clean(content),{once:true});
 }
 function edit(original,template){
  if(!original&&!template){chooseTemplate();return;}
  const source=original||deckFromTemplate(template,template.name+' · My Deck'),draft=structuredClone(source),content=el('div','tcg-saved-editor'),fields=el('div','tcg-saved-fields tcg-deck-name-field');
  const name=el('input');name.value=draft.name;name.maxLength=60;name.setAttribute('aria-label','Deck name');const nameField=el('label');nameField.append(el('span','','Deck name'),name);fields.append(nameField);
  const roles=el('div','tcg-library-grid tcg-deck-roles'),status=el('p','tcg-deck-editor-status'),grid=el('div','tcg-library-grid tcg-deck-choice-grid'),footer=el('div','tcg-deck-editor-footer'),message=el('p','tcg-tool-notice');message.setAttribute('role','status');let filter={},selectedOnly=true,dialog;
  const insights=el('details','tcg-deck-insights'),insightTitle=el('summary','','Deck Check & Composition'),analysisBody=el('div');insights.append(insightTitle,analysisBody);
  const save=button('Save Deck',()=>{
   try{
    const invalid=inspectDeck(draft).errors[0];if(invalid)throw Error(invalid);
    if(original){const latest=readDecks(storage).find(d=>d.id===original.id);if(JSON.stringify(latest)!==JSON.stringify(original))throw Error('This deck changed in another window. Reopen it before saving.');}
    saveDeck(storage,draft,{id:original?.id||'',name:name.value});dialog.close();paint();
   }catch(error){message.textContent=error.message;}
  });
  function openCard(card){inspect(card,{parent:dialog,back:closeTop,extraActions:d=>{
   const actions=el('div','tcg-deck-role-actions');
   if(['character','district'].includes(d.type)){
    const role=d.type==='character'?'Leader':'District',current=d.type==='character'?draft.leader:draft.district;
    const assign=button(current===d.id?'Current '+role:'Set as '+role,()=>{
     try{setDeckRole(draft,d.id);closeTop();paintRoles();paintGrid();message.textContent=d.name+' is your '+role.toLowerCase()+'.';dialog.scrollTop=0;}catch(error){note.textContent=error.message;}
    }),note=el('p','tcg-muted');assign.disabled=current===d.id;actions.append(assign,note);
    if(current===d.id)actions.append(button('Clear '+role,()=>{draft[d.type==='character'?'leader':'district']='';closeTop();paintRoles();paintGrid();}));
   }else actions.append(el('p','tcg-muted','Choose a Character for Leader or a District card for District.'));
   return actions;
  }});}
  const selected=button('In Deck',()=>{selectedOnly=true;filter={};for(const control of Object.values(filters.controls))control.value='';paintGrid();}),available=button('Card Library',()=>{selectedOnly=false;paintGrid();}),tabs=el('div','tcg-deck-editor-tabs');tabs.append(selected,available);
  function chooseRole(type){selectedOnly=false;filter={query:'',type,affinity:'',cost:''};filters.controls.query.value='';filters.controls.type.value=type;filters.controls.affinity.value='';filters.controls.cost.value='';paintGrid();}
  function paintRoles(){
   clean(roles);roles.replaceChildren();
   for(const [role,id,type]of [['Leader',draft.leader,'character'],['District',draft.district,'district']]){
    const cell=el('div','tcg-deck-view-card');cell.append(el('strong','tcg-deck-role-label',role));
    if(id)cell.append(cardView(catalog[id],null,null,{fit:false,onInspect:openCard}));
    else cell.append(button('Choose '+role,()=>chooseRole(type)));
    roles.append(cell);
   }
  }
  function update(){
   const analysis=inspectDeck(draft),error=analysis.errors[0],total=draft.deck.length+(draft.district?1:0);status.textContent=total+' / 40 cards'+(error?' · '+error:' · Ready to save');status.classList.toggle('is-invalid',!!error);save.disabled=!!error||!name.value.trim();paintInsights(analysis);
   for(const cell of grid.children){
    const id=cell.dataset.cardId;if(catalog[id]?.type==='district')continue;
    const count=drawCopies(draft,id),totalCopies=draft.deck.filter(value=>value===id).length;cell.querySelector('.tcg-deck-quantity').textContent=String(count);cell.querySelector('[data-remove]').disabled=count===0;cell.querySelector('[data-add]').disabled=totalCopies>=2||draft.deck.length>=39;
   }
  }
  function paintInsights(analysis){
   analysisBody.replaceChildren();insightTitle.textContent=analysis.errors.length?'Deck Check · '+analysis.errors.length+' issue(s)':'Deck Check · Ready';
   for(const issue of analysis.errors)analysisBody.append(el('p','tcg-deck-error',issue));for(const warning of analysis.warnings)analysisBody.append(el('p','tcg-deck-warning',warning));
   analysisBody.append(el('p','',Object.entries(analysis.types).map(([type,n])=>n+' '+type).join(' · ')),el('p','','Cost curve (0–7+): '+analysis.curve.join(' / ')),el('p','','Element requirements: '+(Object.entries(analysis.affinities).map(([c,n])=>c+' '+n).join(' · ')||'Colorless')),el('p','','Printed mana sources: '+Object.entries(analysis.production).map(([c,n])=>c+' '+n).join(' · ')),el('p','',analysis.draw+' draw · '+analysis.search+' search · '+analysis.discard+' discard effects'));
   const suggestions=el('div','tcg-deck-suggestions');suggestions.append(el('h4','','Suggested for this leader'));
   for(const {card,reason}of deckSuggestions(draft)){const row=el('div');row.append(el('strong','',card.name),el('small','',reason),button('Find in Library',()=>{selectedOnly=false;filter={query:card.name};for(const [key,input]of Object.entries(filters.controls))input.value=key==='query'?card.name:'';paintGrid();}));suggestions.append(row);}analysisBody.append(suggestions);
  }
  function paintGrid(){
   clean(grid);grid.replaceChildren();selected.setAttribute('aria-pressed',String(selectedOnly));available.setAttribute('aria-pressed',String(!selectedOnly));
   const visible=matchingCards([...cards,...districts],filter).filter(c=>!selectedOnly||c.type!=='district'&&drawCopies(draft,c.id)>0);
   for(const d of visible){
    const cell=el('div','tcg-deck-choice');cell.dataset.cardId=d.id;cell.append(cardView(d,null,null,{fit:false,onInspect:openCard}));
    if(d.type==='district'){cell.append(el('p','tcg-deck-district-hint',draft.district===d.id?'Selected District':'Open card to set as District'));grid.append(cell);continue;}
    const counter=el('div','tcg-deck-counter'),quantity=el('strong','tcg-deck-quantity'),remove=button('−',()=>{if(drawCopies(draft,d.id)>0)draft.deck.splice(draft.deck.indexOf(d.id),1);update();}),add=button('+',()=>{if(draft.deck.length<39&&draft.deck.filter(id=>id===d.id).length<2)draft.deck.push(d.id);update();});
    remove.dataset.remove='';add.dataset.add='';remove.setAttribute('aria-label','Remove '+d.name);add.setAttribute('aria-label','Add '+d.name);counter.append(remove,quantity,add);cell.append(counter);grid.append(cell);
   }
   update();
  }
  name.oninput=update;const filters=cardFilters(value=>{filter=value;paintGrid();});footer.append(status,save);
  if(original){const remove=button('Delete Deck',()=>{}),reset=confirmTurn(remove,()=>{try{deleteDeck(storage,original.id);dialog.close();paint();}catch(error){message.textContent=error.message;}},{confirmation:'Confirm Delete Deck'});footer.append(remove);content.addEventListener('dispose',reset,{once:true});}
  content.append(fields,el('p','tcg-muted','Open a card to set your Leader and District. Both count toward the 40-card deck.'),roles,insights,tabs,filters.bar,grid,message,footer);paintRoles();paintGrid();dialog=popup(original?'Edit '+original.name:'Create a Deck',content,{closeOnly:true});dialog.addEventListener('close',()=>{clean(roles);clean(grid);content.dispatchEvent(new Event('dispose'));},{once:true});
 }
 paint();const unsubscribe=storage.subscribe(paint);return {element:section,dispose:unsubscribe};
}
