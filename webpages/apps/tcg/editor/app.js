import {reactionPanel,focusReaction,reactionRefs,placeReaction,unplaceReaction} from './reaction-editor.js';
import {reactionAbility,reactionElements,reactionName,reactionSource} from '../shared/element-reactions.js';
import {openEffectManager} from './effect-manager.js';
import {configureStatuses} from '../shared/status-codex.js';
import {configureReactionIndex} from '../shared/reaction-index.js';
import {configureEffectDescriptions} from '../shared/effect-glossary.js';
import {identityFields} from './identity-fields.js';
import {characterTagFields} from './character-tag-fields.js';
import {effectDiagnostics} from './validation.js';
import {editorAccess} from '../shared/editor-access.js';
import {elements} from '../shared/elements.js';
if(!await editorAccess())throw Error('Card editing is restricted to Avery and offline mode.');
import {effectSummary} from '../shared/effect-summary.js';
import {libraryIndex} from './library.js';
import {manaIdentity,skillIdentity,skillIdentityText} from '../shared/mana-identity.js';
import {recipes,addRecipe} from './effect-library.js';
import {hydrateCardArt} from '../shared/card-art.js';
import {cardDatabase,normalizeCard} from '../shared/cards.js';
import {cardFace} from '../shared/card-face.js';
import {clearFormatCache,rich,formatText} from '../shared/formatter.js';
import {abilityText,attackText,triggerLabel,abilitySequenceText} from '../shared/abilities.js';
import {triggerSentence} from '../shared/ability-explain.js';
import {prepareDatabase,compactDatabase,validateDatabase,newCard,setSkillMode,links,setLinks,moveParagraphEffect,synchronize,types,effectTemplate,cardRuleTags,ruleTagFor} from './model.js';
import {CardStorage,download,CARD_FILE_PATH} from './storage.js';
import {el,button,select,input,recordForm,title,targetChip,triggerChip,attackKeys,attackChips} from './fields.js';
const $=id=>document.getElementById(id),storage=new CardStorage(),DRAFT='mystical-tcg-card-draft';
let db=prepareDatabase(cardDatabase),disk=structuredClone(cardDatabase),baseline=compactDatabase(db),active=db.cards[new URLSearchParams(location.search).get('id')]?new URLSearchParams(location.search).get('id'):db.default_card,paragraph=0,revisions=[JSON.stringify(db)],position=0,lastEdit=0,saving=false,saveTimer=null,previewTimer=null,editing=null,saveReview=null;
const effectDisclosure=new Map();
function effectPanel(key,label,tone){const panel=el('details','editor-link editor-effect-panel'),heading=el('summary','editor-link-heading');panel.dataset.tone=String(tone%3);panel.open=effectDisclosure.get(key)??false;panel.addEventListener('toggle',()=>effectDisclosure.set(key,panel.open));heading.append(el('h3','',label));panel.append(heading);return {panel,heading};}
const card=()=>db.cards[active],row=()=>card().additional[paragraph];
function canRemoveReaction(id){
 const users=Object.values(db.cards).filter(entry=>entry.game.reactionLinks?.some(link=>link.cardId===active&&link.abilityId===id));
 if(users.length)status('Remove the shared reaction link from '+users.map(entry=>entry.name).join(', ')+' first.',true);
 return !users.length;
}
function removeSharedReaction(entry,id){
 const section=entry.additional.find(row=>reactionRefs(row).includes(id));
 entry.game.reactionLinks=entry.game.reactionLinks.filter(link=>link.id!==id);
 if(!entry.game.reactionLinks.length)delete entry.game.reactionLinks;
 unplaceReaction(entry,id);
 if(section&&!section.text&&!section.reactionIds?.length&&!section.generated&&!links(section).length&&entry.additional.length>1){
  entry.additional.splice(entry.additional.indexOf(section),1);paragraph=Math.min(paragraph,entry.additional.length-1);
 }
 commit(true);
}
let checkedRevision=null,checkedBaseline=null,hasChanges=false;
function dirty(){
 const revision=revisions[position];
 if(revision!==checkedRevision||baseline!==checkedBaseline){
  hasChanges=compactDatabase(db)!==baseline;checkedRevision=revision;checkedBaseline=baseline;
 }
 return hasChanges;
}
function status(text,error=false){$('status').textContent=text;$('status').classList.toggle('is-error',error);}
function renderDiagnostics(){
 let panel=$('effect-diagnostics');if(!panel){panel=el('section','editor-diagnostics');panel.id='effect-diagnostics';$('status').before(panel);}
 const issues=effectDiagnostics(card());panel.replaceChildren();if(!issues.length){panel.hidden=true;return;}panel.hidden=false;panel.append(el('strong','','Effect Check'));
 for(const issue of issues){const line=button((issue.level==='error'?'Fix: ':'Check: ')+issue.message,()=>{const index=card().additional.findIndex(row=>links(row).includes(issue.abilityId));if(index>=0){paragraph=index;renderParagraphTools();renderInspector();}});line.className='editor-diagnostic '+issue.level;panel.append(line);}
}
function controls(){renderDiagnostics();const changed=dirty();$('save').disabled=saving||!changed;$('save').textContent=saving?'Saving…':'Save Changes';$('save-state').textContent=changed?'Unsaved':'Saved';$('undo').disabled=position===0;$('redo').disabled=position===revisions.length-1;}
function draft(){clearTimeout(saveTimer);saveTimer=setTimeout(()=>{try{if(dirty())localStorage.setItem(DRAFT,JSON.stringify({base:JSON.stringify(disk),data:db,active}));else localStorage.removeItem(DRAFT);}catch{status('Browser draft storage is unavailable. Save or download your changes.');}},400);}
let effectLibraryKey='';
function applyEffectLibrary(){const key=JSON.stringify([db.statusDefinitions,db.effectDescriptions]);if(key!==effectLibraryKey){effectLibraryKey=key;clearFormatCache();configureStatuses(db.statusDefinitions);configureEffectDescriptions(db.effectDescriptions);}configureReactionIndex(db.cards);}
function commit(structural=false,{typing=false}={}){
 applyEffectLibrary();
 searchIndex=null;
 synchronize(card(),db);renderManaSummary();const snapshot=JSON.stringify(db),now=Date.now();
 if(snapshot!==revisions[position]){if(typing&&now-lastEdit<700&&position>0&&position===revisions.length-1)revisions[position]=snapshot;else{revisions=revisions.slice(0,position+1);revisions.push(snapshot);if(revisions.length>50)revisions.shift();position=revisions.length-1;}lastEdit=typing?now:0;}
 controls();draft();clearTimeout(previewTimer);if(!editing)previewTimer=setTimeout(renderPreview,100);if(structural){renderParagraphTools();renderInspector();renderLibrary();}
}
function undo(direction){flushEditing();const next=position+direction;if(next<0||next>=revisions.length)return;position=next;db=JSON.parse(revisions[position]);if(!db.cards[active])active=db.default_card;paragraph=Math.min(paragraph,card().additional.length-1);renderAll();draft();}
function strip(html){const box=el('div');box.innerHTML=html;return box.textContent;}
function cleanHTML(element){const clone=element.cloneNode(true);clone.querySelectorAll('.tcg-linked-reaction').forEach(n=>n.remove());clone.querySelectorAll('.tcg-term,.tcg-number').forEach(n=>n.replaceWith(...n.childNodes));clone.querySelectorAll('div,p').forEach(n=>{n.before(document.createElement('br'));n.replaceWith(...n.childNodes);});const safe=el('div');rich(safe,clone.innerHTML,{numbers:false,terms:false});return safe.innerHTML;}
function selectionOffsets(element){const selection=window.getSelection();if(!selection.rangeCount||!element.contains(selection.anchorNode)||!element.contains(selection.focusNode))return null;const range=selection.getRangeAt(0),prefix=document.createRange();prefix.selectNodeContents(element);prefix.setEnd(range.startContainer,range.startOffset);const start=prefix.toString().length;return {start,end:start+range.toString().length};}
function restoreSelection(element,offsets){if(!element||!offsets)return;const walker=document.createTreeWalker(element,NodeFilter.SHOW_TEXT),range=document.createRange();let cursor=0,start=null,end=null;while(walker.nextNode()){const node=walker.currentNode,len=node.textContent.length;if(!start&&offsets.start<=cursor+len)start=[node,Math.max(0,offsets.start-cursor)];if(offsets.end<=cursor+len){end=[node,Math.max(0,offsets.end-cursor)];break;}cursor+=len;}if(start){range.setStart(...start);range.setEnd(...(end||start));const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);}}
function flushEditing(){if(editing){editing.blur();editing=null;}clearTimeout(previewTimer);}
function bindEditable(element,index){
 element.dataset.flavor=String(/class=["']flavor/.test(card().additional[index]?.text||''));element.contentEditable='true';element.setAttribute('role','textbox');element.setAttribute('aria-label','Card Paragraph '+(index+1));element.setAttribute('aria-multiline','true');element.setAttribute('aria-current',String(index===paragraph));element.spellcheck=true;
 element.onfocus=()=>{editing=element;if(paragraph===index)return;paragraph=index;for(const [i,node]of [...$('card-preview').querySelectorAll('[contenteditable]')].entries())node.setAttribute('aria-current',String(i===index));renderParagraphTools();renderParagraphInspector();};
 const update=()=>{if(!db.cards[active]?.additional[index])return;const offsets=selectionOffsets(element),cleaned=cleanHTML(element),html=element.dataset.flavor==='true'&&!/class=["']flavor/.test(cleaned)?'<span class="flavor">'+cleaned+'</span>':cleaned;card().additional[index].text=html;card().additional[index].generated=false;if($('wording-mode'))$('wording-mode').textContent='Custom Wording';element.replaceChildren();rich(element,html);restoreSelection(element,offsets);commit(false,{typing:true});checkFit();};
 element.oninput=e=>{if(!e.isComposing)update();};element.addEventListener('compositionend',update);element.onblur=()=>{editing=null;controls();clearTimeout(previewTimer);previewTimer=setTimeout(renderPreview,0);};
 element.onpaste=e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));};
 element.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();const selection=window.getSelection(),range=selection.rangeCount?selection.getRangeAt(0):null;let after='';if(range&&element.contains(range.startContainer)){range.deleteContents();const tail=range.cloneRange();tail.setEnd(element,element.childNodes.length);const box=el('div');box.append(tail.extractContents());after=cleanHTML(box);}card().additional[index].text=cleanHTML(element);card().additional[index].generated=false;card().additional.splice(index+1,0,{text:after,style:{paddingTop:5}});paragraph=index+1;editing=null;commit(true);renderPreview();const next=$('card-preview').querySelectorAll('[contenteditable]')[paragraph];next?.focus();restoreSelection(next,{start:0,end:0});}};
}
new ResizeObserver(([entry])=>{$('card-preview').style.setProperty('--editor-scale',Math.min(1,(entry.contentRect.width-24)/430,(entry.contentRect.height-24)/602));}).observe($('card-preview'));
function renderPreview(){if(editing)return;synchronize(card(),db);const face=cardFace(normalizeCard(card(),db));$('card-preview').replaceChildren(face);hydrateCardArt(face,{quality:'full'});face.querySelectorAll('.card-info>.additional').forEach(bindEditable);checkFit();}
// Printed rules must stay in the lower half of the 602-pixel card face.
const CARD_MIDLINE=301;
function checkFit(){
 const face=$('card-preview').querySelector('.maker-card'),info=face?.querySelector('.card-info');let note=$('editor-fit');
 if(!note){note=el('p','editor-fit');note.id='editor-fit';note.setAttribute('role','status');$('card-preview').after(note);}
 if(!info){note.hidden=true;return;}
 const top=info.offsetTop,over=top<CARD_MIDLINE;note.hidden=false;note.className='editor-fit '+(over?'is-over':'is-ok');
 note.textContent=over?'⚠ Card text rises '+(CARD_MIDLINE-top)+'px above the middle of the card. Shorten wording or remove a section.':'✓ Card text fits in the lower half ('+(top-CARD_MIDLINE)+'px to spare).';
 face.querySelector('.editor-midline')?.remove();if(over){const line=el('div','editor-midline');line.style.cssText='position:absolute;left:0;right:0;top:'+CARD_MIDLINE+'px;border-top:2px dashed #ff6b72;z-index:200;pointer-events:none';face.append(line);}
}
let searchIndex=null;
function renderLibrary(){
 const search=$('search').value.trim().toLowerCase(),type=$('type-filter').value,list=$('card-list'),scroll=list.scrollTop;
 searchIndex??=libraryIndex(db.cards);const fragment=document.createDocumentFragment();let count=0;
 for(const kind of types){
  if(type&&kind!==type)continue;
  const matches=searchIndex.filter(entry=>entry.card.game.type===kind&&entry.search.includes(search));
  if(!matches.length)continue;
  fragment.append(el('h2','editor-library-group',title(kind)+' · '+matches.length));
  for(const {id,card:c,subtitle}of matches){
   count++;const b=button('',()=>chooseCard(id),'editor-library-card'),name=el('span','',c.name);
   name.append(el('small','',subtitle));b.setAttribute('aria-current',String(id===active));
   const thumb=c.art||c.game.artFallback;
   if(thumb){const image=el('img','editor-library-thumb');image.loading='lazy';image.decoding='async';image.width=30;image.height=42;image.src=thumb;image.alt='';b.append(image);}
   b.append(name,el('em','',c.rarity));fragment.append(b);
  }
 }
 if(!count)fragment.append(el('p','editor-note','No cards match. Try a name, affinity or effect.'));
 list.replaceChildren(fragment);list.scrollTop=scroll;
 $('search').placeholder='Search '+searchIndex.length+' cards or effects…';
}

function chooseCard(id){flushEditing();active=id;paragraph=0;$('library-panel').classList.remove('is-open');const url=new URL(location.href);url.searchParams.set('id',id);window.history.replaceState(null,'',url);renderAll();}
function renderParagraphTools(){const c=card(),host=$('paragraph-tools');host.replaceChildren();const rendered=normalizeCard(c,db).print.additional,opts=c.additional.map((p,i)=>[String(i),(i+1)+'. '+(strip(rendered[i]?.text||p.text).slice(0,75)||'Empty Paragraph')]);const outline=el('div','editor-paragraph-outline');outline.setAttribute('aria-label','Card sections');c.additional.forEach((p,i)=>{const b=button('',()=>{flushEditing();paragraph=i;renderPreview();renderParagraphTools();renderParagraphInspector();},'editor-section-tab');b.setAttribute('aria-pressed',String(i===paragraph));b.append(el('span','',String(i+1).padStart(2,'0')),el('strong','',strip(rendered[i]?.text||p.text).slice(0,48)||'New section'),el('small','',(links(p).length+(p.cardFields?.length||0))?links(p).length+(p.cardFields?.length||0)+' linked':'text only'));const chips=el('span','editor-section-chips');for(const id of links(p)){const a=c.game.abilities.find(x=>x.id===id);if(a)chips.append(targetChip(a.target||'self',{trigger:a.trigger}));}if(chips.childNodes.length)b.append(chips);outline.append(b);});host.append(outline);host.append(select(opts,String(paragraph),'Selected Paragraph',value=>{flushEditing();paragraph=Number(value);renderPreview();renderParagraphInspector();}));const tools=el('div','editor-row-actions');tools.append(button('+ Paragraph',()=>{flushEditing();const splash=c.additional.findIndex(p=>/class=["']flavor/.test(p.text||''));paragraph=splash<0?c.additional.length:splash;c.additional.splice(paragraph,0,{text:'',style:{paddingTop:5}});commit(true);renderPreview();}),button('+ Splash Text',()=>{flushEditing();c.additional.push({text:'<span class="flavor">Your character’s words.</span>',style:{paddingTop:5}});paragraph=c.additional.length-1;commit(true);renderPreview();}),button('↑',()=>moveParagraph(-1)),button('↓',()=>moveParagraph(1)),button('Duplicate',()=>{flushEditing();c.additional.splice(paragraph+1,0,structuredClone(row()));paragraph++;commit(true);renderPreview();}),button('Remove',()=>{flushEditing();c.additional.splice(paragraph,1);if(!c.additional.length)c.additional.push({text:'',style:{paddingTop:5}});paragraph=Math.min(paragraph,c.additional.length-1);commit(true);renderPreview();}));const more=el('details','editor-inline-more');more.append(el('summary','','⋯'));for(const b of [...tools.querySelectorAll('button')])if(['Duplicate','Remove','↑','↓'].includes(b.textContent))more.append(b);tools.append(more);host.append(tools);}
function moveParagraph(step){flushEditing();const list=card().additional,to=paragraph+step;if(to<0||to>=list.length)return;[list[paragraph],list[to]]=[list[to],list[paragraph]];paragraph=to;commit(true);renderPreview();}
function labeled(host,label,control){const field=el('label','editor-field');field.append(el('span','',label),control);host.append(field);}
function renderManaSummary(){const n=$('editor-mana-identity');if(!n)return;const c=card(),elements=c.game.type==='skill'?skillIdentity(c.game):manaIdentity(c.game);n.replaceChildren();formatText(n,(c.game.type==='skill'?'Required character identity: ':'Element identity: ')+(elements.length?elements.map(e=>'['+e+']').join(' + '):'Colorless')+'.');}
function renderInspector(){const host=$('card-properties'),c=card(),propertiesOpen=host.querySelector('[data-card-properties]')?.open||false,rulesOpen=host.querySelector('[data-card-rules]')?.open||false;host.replaceChildren();const guide=el('ol','editor-steps-guide');for(const step of ['Pick a card','Card basics','Write each text section','Link its effects','Save'])guide.append(el('li','',step));host.append(guide);const name=input(c.name,'Card Name',v=>{c.name=v;commit(false,{typing:true});renderLibrary();});name.className='editor-card-name';host.append(name);const identity=el('p','editor-identity-summary');identity.id='editor-mana-identity';host.append(identity);renderManaSummary();
 const details=el('details','editor-properties');details.dataset.cardProperties='';details.open=propertiesOpen;details.append(el('summary','','Card basics · type, rarity, art, stats & mana cost'));host.append(details);const grid=el('div','editor-fields');details.append(grid);
 for(const [key,label]of Object.entries({card_number:'Card Number',rarity:'Rarity',art:'Artwork Path',role:'Role Icon Path'}))labeled(grid,label,key==='rarity'?select(['C','UN','R','SR','SSR','UR','LR'],c.rarity,label,v=>{c[key]=v;commit(false);}):input(c[key]||'',label,v=>{c[key]=v;commit(false,{typing:true});}));
 if(c.game.type==='character')identityFields(details,c,Object.values(db.cards),commit);
 grid.append(characterTagFields(c,()=>{commit(false);renderLibrary();}));
 labeled(grid,'Card Type',select(types,c.game.type,'Card Type',v=>{if(v!=='skill'&&c.game.spellMode){setSkillMode(c,'');delete c.game.bonus;c.additional=c.additional.filter(p=>!(p.generated&&p.ruleTag==='Attack'));}c.game.type=v;c.category=title(v);commit(true);}));labeled(grid,'Game ID',input(c.game.id,'Game ID',v=>{const old=c.game.id;c.game.id=v;for(const deck of db.decks||[]){if(deck.leader===old)deck.leader=v;if(deck.district===old)deck.district=v;deck.deck=deck.deck.map(id=>id===old?v:id);}commit(false,{typing:true});}));
 labeled(grid,'Affinity',select(elements,c.game.affinity,'Card Affinity',v=>{c.game.affinity=v;commit(false);}));labeled(grid,'Sample',input(c.sample,'Sample Card',v=>{c.sample=v;commit(false);},'checkbox'));
 if(c.game.type==='skill')labeled(grid,'Skill Mode',select([['','Attack · Attach to Character'],['mage','Mage · Cast Once'],['sage','Sage · Shared Field Spell']],c.game.spellMode||'','Skill Mode',value=>{setSkillMode(c,value);paragraph=Math.min(paragraph,c.additional.length-1);commit(true);}));
 if(c.game.type==='equipment')labeled(grid,'Equipment Type',select(['weapon','artifact'],c.game.subtype||'weapon','Equipment Type',v=>{c.game.subtype=v;commit(false);}));
 labeled(grid,'Full-art rules (text only)',input(!!c.design?.full_art_rules,'Full-art rules (text only)',v=>{c.design??={};c.design.full_art_rules=v;commit(false);},'checkbox'));
 labeled(grid,'Artwork Position',input(c.design?.art_position||'center','Artwork Position',v=>{c.design??={};c.design.art_position=v;commit(false);}));
 const art=el('datalist');art.id='card-art-options';for(const path of new Set(Object.values(db.cards).map(c=>c.art).filter(Boolean))){const o=el('option');o.value=path;art.append(o);}host.append(art);grid.querySelector('[aria-label="Artwork Path"]').setAttribute('list',art.id);
 for(const [label,obj,kind]of [['Printed Stats',c.stats,'printedStats'],[(['character','skill'].includes(c.game.type)?'Mana Cost & Element Identity':'Mana Cost'),c.game.cost||{},'cost']]){const f=el('fieldset','editor-group');f.append(el('legend','',label));details.append(f);recordForm(f,obj,structural=>{if(kind==='cost')c.game.cost=obj;commit(structural);},{kind});}
 const rules=el('details','editor-properties');rules.dataset.cardRules='';rules.open=rulesOpen;rules.append(el('summary','','Card-wide rules · production, auras, equipment bonuses'));host.append(rules);recordForm(rules,c.game,commit,{kind:'card',exclude:['id','type','affinity','cost','subtype','abilities','attacks','useAuthoredRules','artFallback','spellMode','identity',...(c.game.type==='skill'&&!c.game.spellMode?attackKeys:[])]});renderParagraphInspector();
}
function paragraphMoveControl(id){
 const control=el('details','editor-paragraph-move'),sourceIndex=paragraph;
 control.append(el('summary','','Move to paragraph…'));
 const choices=card().additional.flatMap((p,index)=>index===sourceIndex?[]:[[String(index),'Paragraph '+(index+1)+' · '+(strip(p.text).trim().slice(0,65)||'Empty paragraph')]]);
 choices.push(['new','+ New paragraph']);
 const destination=select(choices,choices[0][0],'Destination paragraph',()=>{});
 const label=el('label','editor-field');label.append(el('span','','Move effect to'),destination);control.append(label);
 control.append(el('p','editor-note','Moves the linked effect. Custom paragraph wording stays unchanged; use Rules Text to regenerate it.'),button('Move',()=>{
  flushEditing();const c=card();
  try{paragraph=moveParagraphEffect(c,sourceIndex,destination.value==='new'?'new':Number(destination.value),id);effectDisclosure.set(active+':'+paragraph+':'+id,true);if(id.startsWith('reaction:'))focusReaction(c,id.slice(9));commit(true);renderPreview();status('Effect moved to paragraph '+(paragraph+1)+'.');}
  catch(error){status(error.message,true);}
 },'editor-primary'));
 return control;
}
function renderParagraphInspector(){const host=$('paragraph-editor'),c=card(),p=row();host.replaceChildren();if(!p)return;host.append(el('span','editor-step','SECTION '+(paragraph+1)+' / '+c.additional.length),el('h2','','Wording & effects'),el('p','editor-note','Each section is one paragraph on the card. Write it yourself, or link an effect below and choose “Use Rules Text” so the wording always matches the mechanics.'));
 const wording=el('details','editor-wording');wording.open=!p.generated;wording.append(el('summary','',p.generated?'Auto-written from effects':'Custom paragraph wording'));const copy=el('div','editor-paragraph-copy');rich(copy,normalizeCard(c,db).print.additional[paragraph]?.text||p.text);bindEditable(copy,paragraph);wording.append(copy);host.append(wording);
 const quick=el('details','editor-recipe-picker');quick.append(el('summary','','+ Start from an effect recipe'));const recipeGroups=el('div','editor-recipe-groups');for(const group of [...new Set(recipes.map(r=>r.group))]){const section=el('section');section.append(el('h4','',group));for(const recipe of recipes.filter(r=>r.group===group))section.append(button(recipe.name,()=>{flushEditing();addRecipe(c,p,recipe.id);commit(true);renderPreview();}));recipeGroups.append(section);}quick.append(recipeGroups);host.append(quick);
 // One “+ Effect” control: a new ability, a new reaction, a printed attack, or something existing.
 const reactionCards=['character','skill','equipment','location','district'].includes(c.game.type),reactions=c.game.abilities.filter(a=>a.elementReaction);
 // An attack Skill keeps its attack on the card itself; it shows as one Attack panel.
 const skillAttack=c.game.type==='skill'&&!c.game.spellMode&&!c.game.noAttack,showsAttack=row=>skillAttack&&(row.ruleTag==='Attack'||!!row.ruleTags?.includes('Attack')||(row.cardFields||[]).some(k=>attackKeys.includes(k)&&ruleTagFor(c,k)==='Attack'));
 const linkChoices=[['new-ability','Regular effect (ability)','Add new'],...(reactionCards?[['new-reaction:custom','Reaction · Custom','Add new'],...Object.entries(reactionElements).map(([kind,name])=>['new-reaction:'+kind,'Reaction · '+name,'Add new'])]:[]),...(c.game.type==='character'||c.game.type==='location'||c.game.type==='equipment'||c.game.type==='skill'&&!c.game.spellMode?[['new-attack',c.game.type==='character'?'Attack':c.game.type==='location'?'Attack (location: fixed damage, costs mana)':'Attack (uses the equipped character’s stats)','Add new']]:[]),...(skillAttack&&!c.additional.some(showsAttack)?[['@skill-attack','Attack · '+c.name,'Link existing']]:[]),...(c.game.type==='skill'&&!c.game.spellMode&&c.game.noAttack?[['@skill-attack-new','This Skill’s own attack','Add new']]:[]),...c.game.abilities.filter(a=>!a.elementReaction&&!links(p).includes(a.id)).map(a=>[a.id,(a.name||triggerLabel(a.trigger))+' · '+a.effects.map(e=>title(e.type)).join(' + '),'Link existing']),...(c.game.attacks||[]).filter(a=>!links(p).includes('@printed-'+a.id)).map(a=>['@printed-'+a.id,'Attack · '+a.name,'Link existing']),...reactions.filter(a=>!reactionRefs(p).includes(a.id)).map(a=>['reaction:'+a.id,'Reaction · '+reactionName(a.elementReaction),'Link existing']),...Object.keys(cardRuleTags).filter(key=>Object.hasOwn(c.game,key)&&!(p.cardFields||[]).includes(key)&&!(skillAttack&&attackKeys.includes(key))).map(key=>['@field:'+key,'Card rule · '+title(key),'Link existing'])];
 const add=el('div','editor-add-mechanic'),chooser=select(linkChoices,'new-ability','Add to this section',()=>{});add.append(chooser,button('+ Effect',()=>{
  flushEditing();let id=chooser.value;if(!id)return;
  if(id.startsWith('new-reaction:')||id.startsWith('reaction:')){
   let a;if(id.startsWith('new-reaction:')){a=reactionAbility(id.slice(13));a.id+='-'+Date.now().toString(36);c.game.abilities.push(a);}else{a=c.game.abilities.find(x=>x.id===id.slice(9));unplaceReaction(c,a.id);}
   placeReaction(p,a.id);focusReaction(c,a.id);
   if(!strip(p.text||'').trim()&&!links(p).length&&!p.cardFields?.length)p.generated=false;
   commit(true);renderPreview();return;
  }
  if(id==='@skill-attack-new'){delete c.game.noAttack;c.game.bonus??=0;c.game.pattern??='single';id='@skill-attack';}
  if(id==='@skill-attack'){if(!p.ruleTag&&!links(p).length&&!p.cardFields?.length)p.ruleTag='Attack';else p.ruleTags=[...new Set([...(p.ruleTags||[]),'Attack'])];p.cardFields=[...new Set([...(p.cardFields||[]),'bonus'])];if(!strip(p.text).trim())p.generated=true;effectDisclosure.set(active+':'+paragraph+':@skill-attack',true);commit(true);renderPreview();return;}
  if(id.startsWith('@field:')){const key=id.slice(7);p.cardFields=[...new Set([...(p.cardFields||[]),key])];p.ruleTags=[...new Set([...(p.ruleTags||[]),ruleTagFor(c,key)])];if(!strip(p.text).trim())p.generated=true;commit(true);renderPreview();return;}
  if(id==='new-ability'){id='ability-'+Date.now().toString(36);c.game.abilities.push({id,trigger:'activated',target:'self',limit:'turn',effects:[effectTemplate('heal')]});effectDisclosure.set(active+':'+paragraph+':'+id,true);}
  if(id==='new-attack'){const attack=c.game.type==='location'?{id:'attack-'+Date.now().toString(36),name:'New Strike',affinity:c.game.affinity,fixedDamage:true,bonus:2,targeted:true,attackCost:{colorless:1}}:{id:'attack-'+Date.now().toString(36),name:'New Attack',affinity:c.game.affinity,bonus:1,maxTargets:1};c.game.attacks??=[];c.game.attacks.push(attack);id='@printed-'+attack.id;}
  setLinks(p,[...new Set([...links(p),id])]);if(!strip(p.text).trim())p.generated=true;commit(true);renderPreview();
 },'editor-primary'));
 const tools=el('div','editor-row-actions');tools.append(button('Use Rules Text',()=>{flushEditing();if(!links(p).length&&!p.cardFields?.length){status('Add an effect to this section first.');return;}p.generated=true;commit(true);renderPreview();}),button('Unlink Mechanics',()=>{flushEditing();setLinks(p,[]);delete p.cardFields;delete p.ruleTags;p.generated=false;commit(true);renderPreview();}));const wordingMode=el('span','editor-wording-mode',p.generated?'Synced With Mechanics':'Custom Wording');wordingMode.id='wording-mode';tools.append(wordingMode);if(links(p).length||p.cardFields?.length){const manage=el('details','editor-manage-links');manage.append(el('summary','','Wording tools'),tools);host.append(manage);}else host.append(tools);
 for(const id of links(p)){
  const attack=id.startsWith('@printed-'),item=attack?(c.game.attacks||[]).find(a=>'@printed-'+a.id===id):c.game.abilities.find(a=>a.id===id);if(!item)continue;
  const {panel:section,heading}=effectPanel(active+':'+paragraph+':'+id,attack?(item.name||'Attack'):(item.name||triggerLabel(item.trigger)),links(p).indexOf(id));const more=el('details','editor-inline-more');more.append(el('summary','','⋯'));section.append(more);more.append(paragraphMoveControl(id),button('Unlink',()=>{setLinks(p,links(p).filter(value=>value!==id));commit(true);}));host.append(section);
  const interpretation=el('p','editor-rule-preview tcg-inspect-actions'),interaction=el('p','editor-effect-interaction'),explanation=el('div','editor-effect-summary'),chips=el('div','editor-panel-chips');heading.append(chips,interpretation);const paintChips=()=>{chips.replaceChildren(...(attack?attackChips(item,c.game.affinity):[triggerChip(item),targetChip(item.target||'self',{trigger:item.trigger})]));};paintChips();explanation.append(interaction);section.append(explanation);const explain=()=>{const summary=effectSummary(item,{attack});interpretation.replaceChildren();formatText(interpretation,attack?summary.text:triggerSentence(item)+': '+abilitySequenceText({...item,text:''}));interaction.textContent=summary.interaction.replace(' Resolve steps from top to bottom; an effect target override applies only to that step.','');};explain();let initial=item.id;recordForm(section,item,structural=>{paintChips();if(!structural){explain();heading.querySelector('h3').textContent=attack?(item.name||'Attack'):(item.name||triggerLabel(item.trigger));}if(item.id!==initial){for(const paragraph of c.additional)setLinks(paragraph,links(paragraph).map(link=>link===(attack?'@printed-'+initial:initial)?(attack?'@printed-'+item.id:item.id):link));initial=item.id;}commit(structural);},{kind:attack?'attack':'ability'});
 }
 if(showsAttack(p)){const key=active+':'+paragraph+':@skill-attack';const {panel:section,heading}=effectPanel(key,'Attack',links(p).length);const chips=el('div','editor-panel-chips');chips.append(...attackChips(c.game,c.game.affinity));heading.append(chips);const more=el('details','editor-inline-more');more.append(el('summary','','⋯'));more.append(button('Remove attack',()=>{if(!confirm('Remove '+c.name+'’s own attack? Its other effects stay.'))return;for(const key of attackKeys)delete c.game[key];c.game.noAttack=true;for(const row of c.additional){if(row.ruleTag==='Attack')delete row.ruleTag;if(row.ruleTags){row.ruleTags=row.ruleTags.filter(t=>t!=='Attack');if(!row.ruleTags.length)delete row.ruleTags;}if(row.cardFields){row.cardFields=row.cardFields.filter(k=>!attackKeys.includes(k));if(!row.cardFields.length)delete row.cardFields;}}commit(true);}));more.append(button('Unlink',()=>{if(p.ruleTag==='Attack')delete p.ruleTag;if(p.ruleTags){p.ruleTags=p.ruleTags.filter(t=>t!=='Attack');if(!p.ruleTags.length)delete p.ruleTags;}if(p.cardFields){p.cardFields=p.cardFields.filter(k=>!(attackKeys.includes(k)&&ruleTagFor(c,k)==='Attack'));if(!p.cardFields.length)delete p.cardFields;}commit(true);}));section.append(more);recordForm(section,c.game,structural=>{chips.replaceChildren(...attackChips(c.game,c.game.affinity));commit(structural);},{kind:'skill-attack'});host.append(section);}
 for(const key of p.cardFields||[]){if(!Object.hasOwn(c.game,key))continue;if(showsAttack(p)&&attackKeys.includes(key))continue;const {panel:section,heading}=effectPanel(active+':'+paragraph+':'+key,title(key),links(p).length+p.cardFields.indexOf(key));const more=el('details','editor-inline-more');more.append(el('summary','','⋯'));section.append(more);more.append(button('Unlink Rule',()=>{p.cardFields=p.cardFields.filter(k=>k!==key);p.ruleTags=(p.ruleTags||[]).filter(tag=>p.cardFields.some(k=>ruleTagFor(c,k)===tag));commit(true);}));const proxy={[key]:c.game[key]};recordForm(section,proxy,structural=>{if(Object.hasOwn(proxy,key))c.game[key]=proxy[key];else{delete c.game[key];p.cardFields=p.cardFields.filter(k=>k!==key);}commit(structural);});host.append(section);}
 for(const id of reactionRefs(p)){
  const a=c.game.abilities.find(x=>x.id===id&&x.elementReaction);
  if(a)host.append(reactionPanel(c,a,commit,{canRemove:()=>canRemoveReaction(id),moveControl:paragraphMoveControl('reaction:'+id),onUnplace:()=>{unplaceReaction(c,a.id);commit(true);}}));
  const link=c.game.reactionLinks?.find(item=>item.id===id),source=link&&reactionSource(db.cards,link);
  if(source){
   const section=el('section','editor-link'),actions=el('div','editor-row-actions');
   section.append(el('h3','','['+reactionName(source.elementReaction)+']'),el('p','editor-note','Shared with '+db.cards[link.cardId].name+'. Changes to that reaction apply here.'));
   actions.append(button('View shared reaction',()=>showEffectManager(reactionName(source.elementReaction))),paragraphMoveControl('reaction:'+id),button('Remove link',()=>removeSharedReaction(c,id)));
   section.append(actions);host.append(section);
  }
 }
 host.append(add);
 const unplaced=c.game.abilities.filter(a=>a.elementReaction&&!c.additional.some(row=>reactionRefs(row).includes(a.id)));
 if(unplaced.length){const box=el('details','editor-properties');box.append(el('summary','','Reactions not shown in any section · '+unplaced.length));for(const a of unplaced)box.append(button('Show ['+reactionName(a.elementReaction)+'] in this section',()=>{placeReaction(p,a.id);focusReaction(c,a.id);commit(true);}),button('Delete ['+reactionName(a.elementReaction)+']',()=>{if(!canRemoveReaction(a.id))return;c.game.abilities=c.game.abilities.filter(x=>x!==a);commit(true);}));host.append(box);}
 for(const link of c.game.reactionLinks||[]){
  if(c.additional.some(row=>reactionRefs(row).includes(link.id)))continue;
  const source=reactionSource(db.cards,link);if(!source)continue;
  const label='['+reactionName(source.elementReaction)+']',actions=el('div','editor-row-actions');
  actions.append(button('Show '+label+' here',()=>{placeReaction(p,link.id);commit(true);}),button('Remove '+label+' link',()=>removeSharedReaction(c,link.id)));host.append(actions);
 }
 const unlinked=[...c.game.abilities.filter(a=>!a.elementReaction).map(a=>[a.id,a.name||triggerLabel(a.trigger)+' · '+a.effects.map(e=>title(e.type)).join(' + ')]),...(c.game.attacks||[]).map(a=>['@printed-'+a.id,a.name])].filter(([id])=>!c.additional.some(p=>links(p).includes(id)));
 if(unlinked.length){const orphan=el('details','editor-properties');orphan.append(el('summary','','Unlinked Mechanics · '+unlinked.length));for(const [id,name]of unlinked)orphan.append(button('Link '+name,()=>{setLinks(p,[...links(p),id]);commit(true);}),button('Delete '+name,()=>{if(id.startsWith('@printed-'))c.game.attacks=c.game.attacks.filter(a=>'@printed-'+a.id!==id);else c.game.abilities=c.game.abilities.filter(a=>a.id!==id);commit(true);}));host.append(orphan);}
}
function renderAll(){applyEffectLibrary();searchIndex=null;renderLibrary();renderPreview();renderParagraphTools();renderInspector();controls();document.title=card().name+' · Card Editor';}
function newCardDialog(){flushEditing();const dialog=el('dialog','editor-modal');dialog.append(el('h2','','New Card'));const type=select(types,'character','New Card Type',()=>updateTemplates()),template=select([],null,'Card Template',()=>{});labeled(dialog,'Card Type',type);labeled(dialog,'Template',template);function updateTemplates(){template.replaceChildren();for(const [id,c]of Object.entries(db.cards))if(c.game.type===type.value){const o=el('option','',id+' · '+c.name);o.value=id;template.append(o);}}updateTemplates();const actions=el('div','editor-row-actions');actions.append(button('Create Card',()=>{active=newCard(db,type.value,template.value);paragraph=0;commit(true);renderAll();dialog.close();}),button('Cancel',()=>dialog.close()));dialog.append(actions);dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();}
function reviewSave(){
 flushEditing();if(saving)return;if(saveReview){saveReview.querySelector('#cancel-save')?.focus();return;}if(!dirty()){status('There are no changes to save.');return;}
 try{
  validateDatabase(db);for(const c of Object.values(db.cards))synchronize(c);
  const text=compactDatabase(db),proposed=JSON.parse(text),previous=JSON.parse(baseline),expected=structuredClone(disk);
  const dialog=el('dialog','editor-modal editor-save-review');saveReview=dialog;dialog.setAttribute('aria-labelledby','save-review-title');const heading=el('h2','','Save These Changes?');heading.id='save-review-title';dialog.append(heading,el('p','editor-note','Only Confirm Save writes the file. Keep Editing leaves your website files unchanged.'),el('p','editor-save-path','Mystical-Universe/'+CARD_FILE_PATH));
  const list=el('ul','editor-save-list');
  for(const id of new Set([...Object.keys(previous.cards),...Object.keys(proposed.cards)])){
   const before=previous.cards[id],after=proposed.cards[id];if(JSON.stringify(before)===JSON.stringify(after))continue;
   const entry=el('li'),name=el('span','',after?.name||before.name),change=el('small','',!before?'New Card':!after?'Removed':'Updated');entry.append(name,change);list.append(entry);
  }
  if(list.childNodes.length)dialog.append(list);
  if(JSON.stringify(previous.statusDefinitions)!==JSON.stringify(proposed.statusDefinitions)||JSON.stringify(previous.effectDescriptions)!==JSON.stringify(proposed.effectDescriptions))dialog.append(el('p','editor-note','Named effect definitions and shared explanations will also be updated.'));
  if(JSON.stringify(previous.decks)!==JSON.stringify(proposed.decks))dialog.append(el('p','editor-note','Preset team/deck references will also be updated.'));
  const actions=el('div','editor-row-actions'),cancel=button('Keep Editing',()=>dialog.close()),confirm=button('Confirm Save',async()=>{
   if(saving)return;
   if(compactDatabase(db)!==text){dialog.close();status('Your draft changed. Review the latest changes before saving.',true);return;}
   confirm.disabled=true;cancel.disabled=true;confirm.textContent='Saving…';
   const saved=await writeConfirmedSave(text,expected);if(saved)dialog.close();else{confirm.disabled=false;cancel.disabled=false;confirm.textContent='Confirm Save';}
  },'editor-primary');cancel.id='cancel-save';actions.append(cancel,confirm);dialog.append(actions);
  dialog.addEventListener('cancel',e=>{if(saving)e.preventDefault();});dialog.addEventListener('close',()=>{dialog.remove();if(saveReview===dialog)saveReview=null;},{once:true});document.body.append(dialog);dialog.showModal();cancel.focus();
 }catch(e){status(e.message,true);}
}
async function writeConfirmedSave(text,expected){
 saving=true;controls();try{if(!await editorAccess({refresh:true}))throw Error('Card editing is available only to Avery and offline mode.');await storage.save(text,expected);disk=JSON.parse(text);baseline=text;clearTimeout(saveTimer);if(dirty())draft();else localStorage.removeItem(DRAFT);status('Saved Mystical-Universe/webpages/apps/tcg/tcg-cards.json. Reload the game to load changes.');return true;}
 catch(e){status(e.name==='AbortError'?'Save canceled. Your edits are still here.':e.message,true);return false;}
 finally{saving=false;controls();}
}
function importDatabase(source){validateDatabase(prepareDatabase(source));db=prepareDatabase(source);disk=structuredClone(source);baseline=compactDatabase(db);active=db.cards[active]?active:db.default_card||Object.keys(db.cards)[0];paragraph=0;revisions=[JSON.stringify(db)];position=0;editing=null;renderAll();status('Imported card library. Further edits can be saved to the connected Mystical-Universe folder.');}
function showEffectManager(initial=''){flushEditing();openEffectManager({initial,database:()=>db,changed:()=>{commit(true);renderAll();},openAbility:(cardId,abilityId,type)=>{
 $('library-panel').classList.remove('is-open');
 if(cardId)active=cardId;
 if(type==='view-card'){paragraph=0;renderAll();return;}
 if(type?.reaction){
  const ref=type.reaction,c=card();
  if(ref.cardId===active){status('This card already defines that reaction.');return;}
  if(!reactionSource(db.cards,ref)){status('The shared reaction is unavailable.',true);return;}
  c.game.reactionLinks??=[];
  let link=c.game.reactionLinks.find(link=>link.cardId===ref.cardId&&link.abilityId===ref.abilityId);
  if(!link){link={id:'shared-reaction-'+Date.now().toString(36),...ref};c.game.reactionLinks.push(link);}
  paragraph=c.additional.findIndex(row=>reactionRefs(row).includes(link.id));
  if(paragraph<0){
   const flavor=c.additional.findIndex(row=>/class=["']flavor/.test(row.text||''));
   paragraph=flavor<0?c.additional.length:flavor;
   c.additional.splice(paragraph,0,{text:'',reactionIds:[link.id]});
  }
  commit(true);renderAll();$('paragraph-editor').scrollIntoView({block:'start',behavior:'smooth'});return;
 }
 if(abilityId&&card().game.reactionLinks?.some(link=>link.id===abilityId)){
  paragraph=Math.max(0,card().additional.findIndex(row=>reactionRefs(row).includes(abilityId)));renderAll();
  $('paragraph-editor').scrollIntoView({block:'start',behavior:'smooth'});return;
 }
 if(abilityId&&card().game.abilities.find(a=>a.id===abilityId)?.elementReaction){let index=card().additional.findIndex(row=>reactionRefs(row).includes(abilityId));if(index<0){placeReaction(row(),abilityId);index=paragraph;}paragraph=index;focusReaction(card(),abilityId);commit(true);renderAll();$('paragraph-editor').scrollIntoView({block:'start',behavior:'smooth'});return;}
 if(!abilityId){const ability={id:'effect-'+Date.now().toString(36),trigger:'activated',target:'self',limit:'turn',effects:[type&&typeof type==='object'?structuredClone(type):effectTemplate(type||'heal')]};card().game.abilities.push(ability);abilityId=ability.id;card().additional.push({text:'',generated:true,abilityId});}
 paragraph=card().additional.findIndex(row=>links(row).includes(abilityId));if(paragraph<0){card().additional.push({text:'',generated:true,abilityId});paragraph=card().additional.length-1;}
 effectDisclosure.set(active+':'+paragraph+':'+abilityId,true);commit(true);renderAll();$('paragraph-editor').scrollIntoView({block:'start',behavior:'smooth'});
 }});}
$('effect-manager').onclick=()=>showEffectManager();
document.addEventListener('editor-open-effect',e=>showEffectManager(e.detail));
$('search').oninput=renderLibrary;$('type-filter').onchange=renderLibrary;$('new-card').onclick=newCardDialog;$('save').onclick=reviewSave;$('undo').onclick=()=>undo(-1);$('redo').onclick=()=>undo(1);$('library-toggle').onclick=()=>$('library-panel').classList.toggle('is-open');
$('connect').onclick=async()=>{try{await storage.connect();status('Mystical-Universe connected. Use Save Changes → Confirm Save to update the card file.');}catch(e){status(e.name==='AbortError'?'Folder selection canceled.':e.message,true);}};
$('download').onclick=()=>{flushEditing();try{validateDatabase(db);download(compactDatabase(db));status('Downloaded the complete card library.');}catch(e){status(e.message,true);}};
$('import').onclick=()=>{if(dirty()&&!confirm('Importing replaces your current editor draft. Download or save it first if you want to keep it.'))return;$('import-file').click();};
$('import-file').onchange=async e=>{try{if(e.target.files[0])importDatabase(JSON.parse(await e.target.files[0].text()));}catch(e){status('Import failed: '+e.message,true);}e.target.value='';};
// Dark tag box (like “Attack” or “On Summon”) around highlighted words; inside a box, removes it.
$('tag-box').onmousedown=e=>e.preventDefault();
$('quick-playtest').onclick=quickPlaytest;
let playtestWorker=null;
// Plays 4–10 AI-vs-AI games in a worker with the draft library (unsaved edits included).
function quickPlaytest(){
 flushEditing();if(document.querySelector('.editor-playtest[open]'))return;
 const focus=card()?.game?.id&&!['district'].includes(card().game.type)?card():null;
 const dialog=el('dialog','editor-modal editor-playtest');dialog.setAttribute('aria-labelledby','playtest-title');const heading=el('h2','','Quick Playtest');heading.id='playtest-title';
 const count=el('input');count.type='number';count.min='4';count.max='10';count.step='2';count.value='4';count.id='playtest-games';
 const level=select([['practice','Practice AI'],['standard','Standard AI'],['tactician','Tactician AI']],'standard','Opponent skill');
 const deckChoices=(db.decks||[]).map(d=>[d.id,d.name]),deckA=select(deckChoices,deckChoices[0]?.[0]||'','First deck'),deckB=select(deckChoices,deckChoices[1]?.[0]||deckChoices[0]?.[0]||'','Second deck');
 const form=el('div','editor-playtest-form'),countLabel=el('label','','Games ');countLabel.append(count);const levelLabel=el('label','','Opponent skill ');levelLabel.append(level);const aLabel=el('label','','Deck ');aLabel.append(deckA);const bLabel=el('label','','vs ');bLabel.append(deckB);form.append(aLabel,bLabel,countLabel,levelLabel);
 const progress=el('p','editor-note','Pick two preset decks. The games use your current cards, including unsaved changes, and each deck goes first in half the games.'+(focus?' Test '+focus.name+' puts two copies of it in both opening hands and on top of both decks, then reports whether every effect worked.':'')),results=el('div','editor-playtest-results');
 const start=button('Run Games',()=>run([]),'editor-primary'),close=button('Close',()=>dialog.close());
 // Test this card: the same games with two copies of the card you are editing in both opening hands
 // and on top of both decks, then a check of every time it was played, used or triggered.
 const check=focus?button('Test '+focus.name,()=>run([focus.game.id]),'editor-primary'):null;
 const actions=el('div','editor-row-actions');actions.append(close,...(check?[check]:[]),start);dialog.append(heading,form,progress,results,actions);document.body.append(dialog);
 dialog.addEventListener('close',()=>{playtestWorker?.terminate();playtestWorker=null;dialog.remove();});dialog.showModal();
 function run(inject){
  let database;try{validateDatabase(db);for(const c of Object.values(db.cards))synchronize(c);database=JSON.parse(compactDatabase(db));}catch(e){progress.textContent=e.message;progress.classList.add('is-error');return;}
  const games=Math.max(4,Math.min(10,Math.round(Number(count.value)||4)));count.value=String(games);
  playtestWorker?.terminate();start.disabled=true;if(check)check.disabled=true;results.replaceChildren();progress.classList.remove('is-error');progress.textContent='Playing game 1 of '+games+'…';
  const worker=playtestWorker=new Worker(new URL('../game/balance-worker.js',import.meta.url),{type:'module'});
  worker.onmessage=({data})=>{
   if(data.kind==='progress'){progress.textContent=data.done<data.total?'Playing game '+(data.done+1)+' of '+data.total+'…':'Summarizing…';return;}
   start.disabled=false;if(check)check.disabled=false;worker.terminate();if(playtestWorker===worker)playtestWorker=null;
   if(data.kind==='error'){progress.textContent='The games stopped: '+data.message;progress.classList.add('is-error');return;}
   showReport(data.report,inject.length?focus:null);
  };
  worker.onerror=e=>{start.disabled=false;if(check)check.disabled=false;progress.textContent='The games could not start: '+(e.message||'worker error');progress.classList.add('is-error');};
  worker.postMessage({database,games,difficulty:level.value,deckIds:[deckA.value,deckB.value],inject});
 }
 function showReport(report,tested=null){
  progress.textContent=report.games+' games · average '+report.meanTurns.toFixed(1)+' turns'+(report.unfinished?' · '+report.unfinished+' hit the turn limit':'')+(report.failures.length?' · '+report.failures.length+' stopped on an error: '+report.failures[0]:'');
  const top=(list,n)=>list.length?list.slice(0,n).map(x=>x.name+' ×'+x.count).join(' · '):'None';
  if(tested){
   // Card check: did the card get used, and did all of its effects work?
   // Plays and triggers are named after the card; attacks and abilities read "Card · Name".
   const attackNames=(tested.game.attacks||[]).map(a=>a.name).filter(Boolean),abilityNames=(tested.game.abilities||[]).map(a=>a.name).filter(Boolean);
   const mine=(key,name)=>name===tested.name||name.startsWith(tested.name+' · ')||(key==='attacks'&&attackNames.some(n=>name.endsWith(' · '+n)))||(key==='abilities'&&abilityNames.some(n=>name.endsWith(' · '+n)));
   const count=key=>report.decks.reduce((n,d)=>n+d[key].filter(x=>mine(key,x.name)).reduce((t,x)=>t+x.count,0),0);
   const ok=!report.problems.length&&!report.failures.length,box=el('section','editor-playtest-deck editor-card-check '+(ok?'is-ok':'is-error'));
   box.append(el('h3','',(ok?'✓ ':'⚠ ')+tested.name+(ok?' worked in every game':' needs a look')));
   for(const [label,value]of [['Played',count('played')+' times'],['Attacks used',count('attacks')+' times'],['Abilities used',count('abilities')+' times'],['Triggered by itself',count('triggered')+' times']]){const row=el('p','editor-playtest-row');row.append(el('strong','',label+': '),el('span','',value));box.append(row);}
   for(const p of report.problems){const row=el('p','editor-playtest-row is-error');row.append(el('strong','','Effect failed ×'+p.count+': '),el('span','',p.name));box.append(row);}
   for(const f of [...new Set(report.failures)]){const row=el('p','editor-playtest-row is-error');row.append(el('strong','','Game stopped: '),el('span','',f));box.append(row);}
   if(ok&&!count('played'))box.append(el('p','editor-note','The computer never chose to play it. That is not an error, but check its cost and what it does.'));
   results.append(box);
  }else if(report.problems.length){const box=el('section','editor-playtest-deck editor-card-check is-error');box.append(el('h3','','⚠ Effects that failed'));for(const p of report.problems.slice(0,8))box.append(el('p','editor-playtest-row is-error',p.name+' ×'+p.count));results.append(box);}
  for(const deck of report.decks){
   const box=el('section','editor-playtest-deck');box.append(el('h3','',deck.deck+' — '+deck.wins+' win'+(deck.wins===1?'':'s')+' of '+report.games));
   for(const [label,value]of [['Won by',top(deck.winReasons,3)],['Lost by',top(deck.lossReasons,3)],['Finishing moves',top(deck.finishers,3)],['Cards played',top(deck.played,8)],['Attacks used',top(deck.attacks,6)],['Abilities used',top(deck.abilities,6)],['Reactions chosen',top(deck.reactions,5)],['Auto-triggered',top(deck.triggered,6)]]){const row=el('p','editor-playtest-row');row.append(el('strong','',label+': '),el('span','',value));box.append(row);}
   results.append(box);
  }
  const games=el('details','editor-playtest-games');games.append(el('summary','','Each game'));const list=el('ol');for(const r of report.records)list.append(el('li','',(r.winner===null?'No winner':report.decks[r.winner].deck+' won')+' on turn '+r.turn+' · '+r.reason+(r.finish?.by?' · last hit: '+r.finish.by:'')+' · '+report.decks[r.startingPlayer].deck+' went first'));games.append(list);results.append(games);
 }
}
$('tag-box').onclick=()=>{
 const selection=getSelection();if(!editing||!selection.rangeCount||!editing.contains(selection.anchorNode)){status('Highlight words in a card paragraph first.');return;}
 const range=selection.getRangeAt(0),node=selection.anchorNode.nodeType===1?selection.anchorNode:selection.anchorNode.parentElement,existing=node?.closest('.box1,.box2,.box3');
 if(existing&&editing.contains(existing))existing.replaceWith(...existing.childNodes);
 else{if(range.collapsed){status('Highlight the words to put in a tag box.');return;}const box=document.createElement('b');box.className='box box1';box.append(range.extractContents());for(const inner of box.querySelectorAll('.box1,.box2,.box3'))inner.replaceWith(...inner.childNodes);range.insertNode(box);selection.removeAllRanges();}
 editing.dispatchEvent(new Event('input',{bubbles:true}));
};
for(const [id,command]of [['bold','bold'],['italic','italic'],['clear-format','removeFormat']]){$(id).onmousedown=e=>e.preventDefault();$(id).onclick=()=>{if(!editing){status('Select text on the card first.');return;}document.execCommand(command);editing.dispatchEvent(new Event('input',{bubbles:true}));};}
addEventListener('keydown',e=>{const mod=e.metaKey||e.ctrlKey;if(mod&&e.key.toLowerCase()==='s'){e.preventDefault();reviewSave();}else if(!saveReview&&mod&&(e.key.toLowerCase()==='z'||e.key.toLowerCase()==='y')){e.preventDefault();undo(e.shiftKey||e.key.toLowerCase()==='y'?1:-1);}});
addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue='';}});
addEventListener('storage',e=>{if(e.key===DRAFT&&e.newValue)status('Another editor tab updated the local draft. Save or download this tab before switching tabs.');});
storage.restore().then(()=>{if(storage.directory&&!dirty()&&!$('status').textContent)status('Mystical-Universe folder remembered. Files change only when you confirm a save.');});
try{const draft=JSON.parse(localStorage.getItem(DRAFT));if(draft?.data){$('restore-draft').hidden=false;$('restore-draft').onclick=()=>{db=prepareDatabase(draft.data);active=db.cards[draft.active]?draft.active:db.default_card;paragraph=0;revisions=[JSON.stringify(db)];position=0;renderAll();status('Restored your local draft.');};status('A local draft is available under File → Restore Local Draft.');}}catch{}
renderAll();
