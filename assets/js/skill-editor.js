import {submitSkillSave,completeSkillSave} from './skill-editor-save.js';
import {normalizeEditorFormatting,clearEditorSelection} from './skill-editor-formatting.js';
import {normalizeValueDocument,dynamicValue,dynamicDefinition,fixedSkillValues} from './dynamic-values.js';
import {equipmentEditors,validateEquipment,serializeEquipment,newEquipment,editEquipmentParagraphs} from './equipment-editor-model.js';
import {validateEffects,serializeEffects,effectImage,newEffect,editEffectDescriptions} from './effect-editor-model.js';
import {skillSourceIds,skillSourcePath,mergeSkillSources,parseSkillReference} from './character-skill-sources.js';
import {characterSkillDefinitions} from './site-enhancements/character-build-model.js';
import {historyShortcut} from './skill-editor-shortcuts.js';
import {dynamicValueParts} from './skill-editor-values.js';
import {tokenizeCharacterText,editableTokenPattern,tokenDisplayText,repairPronounTokens} from './skill-editor-tokens.js';
import {starGroupValueKeys, clone, isObject, parseDocument, serializeDocument, validateDocument, skillWarnings, groupSkillParagraphs, splitSkillParagraph, indentSkillParagraph} from './skill-editor-model.js';

import {createBracketColorizer, colorSkillDocument, bracketClassMap, resolveBracketClass} from './skill-editor-colors.js';
let colorHTML = html => html;
let bracketNames = new Map();

import {folderStore, ensureFolderPermission, writeCharacterFile} from './skill-editor-files.js';

const local=['localhost','127.0.0.1','::1','[::1]'].includes(location.hostname);
const $ = id => document.getElementById(id);
const el = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const documents = new Map(),sourceHashes=new Map(),advancedEffectDrafts=new Map();
let sharedSkills={},effectsSource='',effectsDirectory=null;
let roster = {}, effects = {}, currentId = '', sourceId = '', selectedSkill = '', view = 'visual';
let saving = false,canPublish=false;
let previewFocus={skill:'',star:null},pendingPreviewAnchor=null;
let directory = null, loadVersion = 0, previewReady = false, previewURL = '', previewTimer;
let activeEditor = null, savedRange = null, skillAction = 'new', sourceDirty = false, storageFailed = false;
const current = () => documents.get(sourceId);
const effectsMode=()=>sourceId==='effects';
const equipmentMode=()=>Object.hasOwn(equipmentEditors,sourceId);
const catalogMode=()=>effectsMode()||equipmentMode();
const catalogFile=()=>effectsMode()?'data-effects.json':equipmentEditors[sourceId].file;
const catalogSources={},equipmentTemplates={};
const serializeCurrent=input=>{const data=normalizeValueDocument(clone(input),{catalog:catalogMode()});return equipmentMode()?serializeEquipment(data,sourceId,catalogSources[sourceId]):effectsMode()?serializeEffects(data,effectsSource):serializeDocument(data);};
const parseCurrent=text=>equipmentMode()?validateEquipment(JSON.parse(text),sourceId):effectsMode()?validateEffects(JSON.parse(text)):parseDocument(text);
const skill = () => current()?.data[selectedSkill];
const storageKey = id => 'ml-skill-editor-draft-v1:' + id;

function status(text, error = false) {
  $('status').textContent = text;
  $('status').classList.toggle('error', error);
}
async function skillSourceResponse(path){
 if(canPublish){
  const response=await fetch('/api/skill-edits?'+new URLSearchParams({path}),{cache:'no-store',signal:AbortSignal.timeout(15000)});
  const result=await response.json().catch(()=>null);
  if(!response.ok||!result?.source)throw Error(result?.error||'Could not load the latest skill file. Try again.');
  sourceHashes.set(path,result.baseHash);
  return new Response(result.source,{headers:{'Content-Type':'application/json'}});
 }
 return fetch(path,{cache:'no-cache'});
}
async function json(path) {
  const response = await fetch(path);
  if (!response.ok) throw Error(`Could not load ${path} (${response.status}).`);
  return response.json();
}
let draftTimer,pendingDraft,refreshFrame=0;
function persistDraft(id,entry){
 if(!entry)return;
 try{
  if(JSON.stringify(entry.data)===entry.saved)localStorage.removeItem(storageKey(id));
  else localStorage.setItem(storageKey(id),JSON.stringify(entry.data));
  storageFailed=false;
 }catch{storageFailed=true;status('This browser cannot keep a local draft. Copy, download, or save your JSON before leaving.',true);}
}
function flushDraft(){
 clearTimeout(draftTimer);
 const pending=pendingDraft;pendingDraft=null;
 if(pending)persistDraft(pending.id,pending.entry);
}
function remember(){persistDraft(sourceId,current());}
function scheduleDraft(){
 clearTimeout(draftTimer);pendingDraft={id:sourceId,entry:current()};draftTimer=setTimeout(flushDraft,180);
}
function scheduleRefresh(){
 if(refreshFrame)return;
 refreshFrame=requestAnimationFrame(()=>{refreshFrame=0;refreshState();});
}
function updateSaveButton() {
  const entry = current();
  let changed = entry && (JSON.stringify(entry.data) !== entry.saved || (effectsMode()&&advancedEffectDrafts.size>0));
  if (entry && sourceDirty) {
    try {
      const source = catalogMode()?parseCurrent($('source').value):colorSkillDocument(parseCurrent($('source').value),colorHTML);
      changed = JSON.stringify(source) !== entry.saved;
    } catch {
      changed = true;
    }
  }
  $('save-file').textContent=saving?'Saving…':'Save';
  $('save-file').setAttribute('aria-busy',String(saving));
  $('save-file').disabled = (!local&&!canPublish) || !entry || saving || !changed;
}
function refreshState() {
  const entry = current();
  if (!entry) return;
  const changed = JSON.stringify(entry.data) !== entry.saved || (effectsMode()&&advancedEffectDrafts.size>0);
  for(const section of $('skill-fields').querySelectorAll('[data-skill-id]'))section.toggleAttribute('data-editor-active',section.dataset.skillId===selectedSkill);
  $('preview-level').max=Math.max(10,...Object.values(entry.data).map(item=>item.max_level||1));
  $('preview-level-label').textContent='Level';
  $('change-state').textContent = changed ? 'Unsaved changes' : 'Loaded JSON';
  const selectedOption = $('skill-select').selectedOptions[0];
  if (selectedOption && skill()) selectedOption.textContent = selectedSkill + (skill().name ? ' · ' + skill().name : '');
  $('undo').disabled = !entry.undo.length;
  $('redo').disabled = !entry.redo.length;
  updateSaveButton();
  $('open-folder').textContent=catalogMode()?(effectsDirectory?'Change Folder':'Open Equipment / Effects Folder'):(directory?'Change Folder':'Open Characters Folder');
  $('new-skill').textContent=catalogMode()?'Add '+(effectsMode()?'Effect':equipmentEditors[sourceId].singular):'Add Skill';
  $('jump-label').textContent=catalogMode()?'Jump to '+(effectsMode()?'Effect':equipmentEditors[sourceId].singular):'Jump to Skill';
  $('open-character').textContent=catalogMode()?'View codex ↗':'View character ↗';
  $('copy-skill').textContent=catalogMode()?'Copy item JSON':'Copy skill JSON';
  $('copy-character').textContent=catalogMode()?'Copy entire JSON':'Copy character JSON';
  $('duplicate-skill').textContent=catalogMode()?'Duplicate Item':'Duplicate Skill';
  $('rename-skill').textContent=catalogMode()?'Change Item ID':'Change Skill ID';
  $('delete-skill').textContent=catalogMode()?'Remove Item':'Remove Skill';

  for(const input of [$('preview-level'),$('preview-stars'),$('preview-max')])input.disabled=catalogMode();
  const warnings = skillWarnings(entry.data, effects);
  $('warnings').replaceChildren(...warnings.map(text => el('li', text)));
  if(effectsMode()){effects=entry.data;}
  refreshStarValuePanels();
  updatePreview();
}
function change(mutate, render = false) {
  const entry = current();
  const previous = clone(entry.data);
  mutate(entry.data);
  normalizeValueDocument(entry.data,{catalog:catalogMode()});
  if (JSON.stringify(previous) === JSON.stringify(entry.data)) return;
  entry.undo.push(previous);
  if (entry.undo.length > 100) entry.undo.shift();
  entry.redo = [];
  scheduleDraft();
  updateSaveButton();
  if (render) renderEditor();
  else scheduleRefresh();
}
function history(direction) {
  const focused=document.activeElement,section=focused?.closest('[data-skill-id]');
  const focusIndex=section?[...section.querySelectorAll('[contenteditable],input,textarea')].indexOf(focused):-1;
  let caret=null;
  const selection=window.getSelection();
  if(focused?.isContentEditable&&selection?.rangeCount&&focused.contains(selection.anchorNode)){
    const range=selection.getRangeAt(0).cloneRange();range.selectNodeContents(focused);range.setEnd(selection.anchorNode,selection.anchorOffset);caret=range.toString().length;
  }
  const focusSkill=section?.dataset.skillId;
  if (!applySource()) return;
  const entry = current();
  const from = entry[direction], to = entry[direction === 'undo' ? 'redo' : 'undo'];
  if (!from.length) return;
  to.push(clone(entry.data));
  entry.data = from.pop();
  remember();
  renderEditor();
  if(focusSkill&&focusIndex>=0){
    const target=$('skill-fields').querySelector('[data-skill-id="'+CSS.escape(focusSkill)+'"]')?.querySelectorAll('[contenteditable],input,textarea')[focusIndex];
    target?.focus({preventScroll:true});
    if(target?.isContentEditable&&caret!==null){
      const walker=document.createTreeWalker(target,NodeFilter.SHOW_TEXT);let text=walker.nextNode(),remaining=caret;
      while(text&&remaining>text.length){remaining-=text.length;text=walker.nextNode();}
      const range=document.createRange();if(text)range.setStart(text,Math.min(remaining,text.length));else{range.selectNodeContents(target);range.collapse(false);}range.collapse(true);
      const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
    }
  }
}
function applyAdvancedEffects(){
  if(!effectsMode()||!advancedEffectDrafts.size)return true;
  try{
    const changes=Object.fromEntries([...advancedEffectDrafts].map(([id,draft])=>{
      if(!current().data[id]||JSON.stringify(current().data[id])!==draft.base)throw Error(id+' was also edited in the visual editor. Reset its Advanced JSON or copy your changes and reapply them before saving.');
      return [id,validateEffects({[id]:JSON.parse(draft.text)})[id]];
    }));
    advancedEffectDrafts.clear();
    change(data=>Object.assign(data,changes),true);
    return true;
  }catch(error){status(error.message,true);return false;}
}
function applySource() {
  if(!applyAdvancedEffects())return false;
  flushDraft();
  if (!sourceDirty) return true;
  try {
    const data = catalogMode()?parseCurrent($('source').value):colorSkillDocument(parseCurrent($('source').value),colorHTML);
    change(() => { current().data = data; });
    sourceDirty = false;
    renderEditor();
    status('JSON applied.');
    return true;
  } catch (error) {
    status(error.message, true);
    return false;
  }
}
function renderCharacters() {
  const query = $('character-search').value.trim().toLowerCase();
  $('character-list').replaceChildren();
  for (const [id, character] of Object.entries(roster)) {
    if (!/^c\d+[a-z]?$/i.test(id) || ![id, character.name].join(' ').toLowerCase().includes(query)) continue;
    const button = el('button');
    button.type = 'button';
    button.setAttribute('aria-current', String(id === currentId));
    if (character.profile_image) {
      const image = el('img');
      image.src = character.profile_image;
      image.alt = '';
      image.loading = 'lazy';
      button.append(image);
    }
    const label = el('span', character.name || id);
    label.append(el('small', id.toUpperCase()));
    button.append(label);
    button.addEventListener('click', () => selectCharacter(id));
    $('character-list').append(button);
  }
  const effectsButton=button('Effects',()=>selectCharacter('effects'));effectsButton.className='effects-navigation';effectsButton.setAttribute('aria-current',String(currentId==='effects'));$('character-list').append(effectsButton);
  for(const [id,config]of Object.entries(equipmentEditors)){const item=button(config.name,()=>selectCharacter(id));item.setAttribute('aria-current',String(currentId===id));$('character-list').append(item);}
}
async function selectEffects(){
 if(!applySource())return;
 ++loadVersion;currentId=sourceId='effects';sharedSkills={};
 if(!documents.has('effects')){
  let data=clone(effects);const saved=JSON.stringify(data);
  try{const draft=localStorage.getItem(storageKey('effects'));if(draft)data=validateEffects(JSON.parse(draft));}catch{}
  documents.set('effects',{data,saved,baseSaved:saved,baseHash:sourceHashes.get('/images/mlg-assets/data-effects.json'),undo:[],redo:[]});
 }
 selectedSkill=Object.keys(current().data)[0]||'';view='visual';sourceDirty=false;
 $('character-title').textContent='Effects';$('file-path').textContent='images/mlg-assets/data-effects.json';$('open-character').href='/webpages/game-codex.html';$('open-character').hidden=false;$('workspace').hidden=false;$('variant-control').hidden=true;
 for(const key of ['copy-character','download','import'])$(key).disabled=false;
 renderCharacters();renderEditor();status('Edit effects here. Icons use the effect’s class name; empty frames remain when an image is unavailable.');
}

async function selectEquipment(kind){
 if(!applySource())return;
 const version=++loadVersion;currentId=sourceId=kind;sharedSkills={};
 $('workspace').hidden=true;renderCharacters();updateSaveButton();status('Loading '+equipmentEditors[kind].name+'…');
 try{
  if(!documents.has(kind)){
   const response=await skillSourceResponse('/images/mlg-assets/'+equipmentEditors[kind].file);if(!response.ok)throw Error('Could not load equipment.');
   const original=await response.text();catalogSources[kind]=original;equipmentTemplates[kind]=Object.values(JSON.parse(original))[0];let data=validateEquipment(JSON.parse(original),kind);const saved=JSON.stringify(data);
   try{const draft=localStorage.getItem(storageKey(kind));if(draft)data=validateEquipment(JSON.parse(draft),kind);}catch{}
   documents.set(kind,{data,saved,baseSaved:saved,baseHash:sourceHashes.get('/images/mlg-assets/'+equipmentEditors[kind].file),undo:[],redo:[]});
  }
  if(version!==loadVersion)return;
  selectedSkill=Object.keys(current().data)[0]||'';view='visual';sourceDirty=false;
  $('character-title').textContent=equipmentEditors[kind].name;$('file-path').textContent='images/mlg-assets/'+catalogFile();$('open-character').href='/webpages/game-codex.html?category='+kind;$('open-character').hidden=false;$('workspace').hidden=false;$('variant-control').hidden=true;
  for(const key of ['copy-character','download','import'])$(key).disabled=false;
  renderEditor();status('Edit descriptions, stats, pieces and bonuses. Original JSON fields are preserved.');
 }catch(error){if(version===loadVersion)status(error.message,true);}
}
function renderEquipment(host,id){
 host.classList.add('equipment-document-section');
 const item=()=>current().data[id];
 const label=key=>String(typeof key==='number'?'Entry '+(key+1):key).replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
 const at=path=>path.reduce((value,key)=>value[key],item());
 const assign=(path,value)=>{const parent=at(path.slice(0,-1));parent[path.at(-1)]=value;};
 const arrayDefault=key=>key==='reference_sections'?{title:'Passives',paragraphs:[]}:key==='set_bonuses'?{pieces:2,description:[]}:key==='reference_stats'?{name:'Attack',level_1:0,level_100:0,unit:''}:'';
 function fields(parent,path,value){
  if(Array.isArray(value)){
   const group=el('div',undefined,'equipment-editor-list');group.dataset.field=path.at(-1);group.append(el('h3',label(path.at(-1))));
   value.forEach((entry,index)=>{
    const entryPath=[...path,index],paragraph=['paragraphs','description'].includes(path.at(-1)),owner=()=>at(path.slice(0,-1)),key=path.at(-1);
    const actions={connected:true,first:index===0,last:index===value.length-1,
     move:delta=>change(()=>{if(paragraph){editEquipmentParagraphs(owner(),key,index,delta);return;}const list=at(path);[list[index],list[index+delta]]=[list[index+delta],list[index]];},true),
     duplicate:()=>change(()=>{if(paragraph)editEquipmentParagraphs(owner(),key,index,'duplicate');else at(path).splice(index+1,0,clone(at(entryPath)));},true),
     remove:()=>change(()=>{if(paragraph)editEquipmentParagraphs(owner(),key,index,'remove');else at(path).splice(index,1);},true)};
    if(typeof entry==='string'&&['paragraphs','description'].includes(path.at(-1)))renderBlock(group,'Paragraph '+(index+1),()=>({text:at(entryPath),style:owner()[key+'_styles']?.[index]||{}}),next=>{assign(entryPath,next.text);if(Object.keys(next.style||{}).length||owner()[key+'_styles']){const styles=owner()[key+'_styles']||Array.from(at(path),()=>({}));styles[index]=next.style||{};owner()[key+'_styles']=styles;}},actions);
    else{const row=el('div',undefined,'equipment-editor-entry');fields(row,entryPath,entry);const menu=el('details',undefined,'action-menu equipment-entry-options'),summary=el('summary','⋯'),tools=el('div',undefined,'action-menu-panel');summary.setAttribute('aria-label',label(path.at(-1))+' entry '+(index+1)+' options');for(const [delta,text]of [[-1,'Move up'],[1,'Move down']]){const b=button(text,()=>actions.move(delta));b.disabled=delta<0?actions.first:actions.last;tools.append(b);}tools.append(button('Duplicate',actions.duplicate),button('Remove',actions.remove));menu.append(summary,tools);row.append(menu);group.append(row);}
   });
   group.append(button('Add '+(['paragraphs','description'].includes(path.at(-1))?'Paragraph':'Entry'),()=>change(()=>{if(['paragraphs','description'].includes(path.at(-1)))editEquipmentParagraphs(at(path.slice(0,-1)),path.at(-1),0,'add');else at(path).push(clone(arrayDefault(path.at(-1))));},true)));parent.append(group);
  }else if(value!==null&&typeof value==='object'){
   if(['reference_sections','set_bonuses'].includes(path[0])){for(const [key,child]of Object.entries(value))if(!key.endsWith('_styles'))fields(parent,[...path,key],child);return;}
   const group=el('section',undefined,'equipment-object-group');
   group.append(el('h4',typeof path.at(-1)==='number'?'Entry '+(path.at(-1)+1):label(path.at(-1))));
   if(path.at(-1)==='stat_change_by_level'){
    const used=new Set();
    const scalingRow=keys=>{const line=el('div',undefined,'equipment-field-row');for(const key of keys){used.add(key);fields(line,[...path,key],value[key]);}if(keys.length)group.append(line);};
    scalingRow(Object.keys(value).filter(key=>/formula|weight/.test(key)));
    for(const key of Object.keys(value).filter(key=>/^main_\d+$/.test(key)))scalingRow([key,key+'_value'].filter(key=>Object.hasOwn(value,key)));
    scalingRow(Object.keys(value).filter(key=>!used.has(key)));
   }else{
    const row=el('div',undefined,'equipment-field-row');
    for(const [key,child]of Object.entries(value))fields(row,[...path,key],child);
    group.append(row);
   }
   parent.append(group);
  }else if(typeof value==='boolean'){
   const wrap=el('label',label(path.at(-1))),input=el('input');input.type='checkbox';input.checked=value;input.onchange=()=>change(()=>assign(path,input.checked));wrap.append(input);parent.append(wrap);
  }else if(value===null){const wrap=el('p',label(path.at(-1))+': null (editable in JSON source)');parent.append(wrap);}
  else{const field=inputField(label(path.at(-1)),value,next=>change(()=>assign(path,next)),typeof value==='number'?'number':'text');if(path.at(-1)==='title'&&path[0]==='reference_sections')field.classList.add('equipment-section-title');parent.append(field);}
 }
 const basics=el('div',undefined,'field-row');for(const key of ['name','rarity',sourceId==='artifacts'?'artifact_img':sourceId==='weapons'?'weapon_img':'accessory_img'])if(Object.hasOwn(item(),key))fields(basics,[key],item()[key]);host.append(basics);
 for(const key of ['reference_sections','set_bonuses'])if(Object.hasOwn(item(),key))fields(host,[key],item()[key]);
 const details=el('details',undefined,'skill-settings');details.append(el('summary','Stats, Pieces & Other Fields'));const body=el('div',undefined,'equipment-editor-fields');
 const handled=new Set(['name','rarity','artifact_img','weapon_img','accessory_img','reference_sections','set_bonuses','base_damage','dynamic_values']);
 function row(title,keys){
  keys=keys.filter(key=>Object.hasOwn(item(),key)&&!handled.has(key));if(!keys.length)return;
  const group=el('section',undefined,'equipment-field-group');group.append(el('h3',title));const line=el('div',undefined,'equipment-field-row');
  for(const key of keys){handled.add(key);fields(line,[key],item()[key]);}group.append(line);body.append(group);
 }
 row('Item Details',['id','artifact_id','type','weapon_type','quantity','restriction','seal_ring_name']);
 row('Levels',['level','xp_level','star_level']);
 row('Available Rarities',['rarities']);
 row('Equipment Stats',['reference_stats']);
 row('Level Scaling',['stat_change_by_level']);
 for(let number=1;number<=4;number++)row(['Headgear','Chestplate','Leggings','Boots'][number-1],['piece_num_'+number+'_name','piece_num_'+number+'_img']);
 row('Source',['source','reference_notes']);
 row('Additional Fields',Object.keys(item()).filter(key=>!handled.has(key)));
 details.append(body);host.append(details);
}

async function selectCharacter(id) {
  if(equipmentEditors[id])return selectEquipment(id);
  if(id==='effects')return selectEffects();
  if (!applySource()) return;
  const version = ++loadVersion;
  currentId = id;
  sourceId = roster[id]?.skill_file?id:roster[id]?.base_character||id;
  const fileId = sourceId;
  $('workspace').hidden = true;
  $('character-title').textContent = roster[id]?.name || id;
  $('file-path').textContent = skillSourcePath(roster,fileId).replace(/^\//,'');
  $('open-character').href = '/webpages/game-c.html?char=' + id;
  $('open-character').hidden = false;
  renderCharacters();
  status('Loading skills…');updateSaveButton();
  try {
    if (!documents.has(fileId)) {
      let data, missing = false;
      const path = skillSourcePath(roster,fileId);
      const response = await skillSourceResponse(path);
      if (response.status === 404) { data = {}; missing = true; }
      else {
        if (!response.ok) throw Error(`Could not load ${path} (${response.status}).`);
        data = validateDocument(await response.json());
      }
      const saved = JSON.stringify(data);
      let restored = false;
      try {
        const draft = localStorage.getItem(storageKey(fileId));
        if (draft) { data = parseDocument(draft); restored = true; }
      } catch { /* The source file remains available if browser storage is unavailable. */ }
      const colored = colorSkillDocument(data, colorHTML);
      documents.set(fileId, {data: colored, saved, baseSaved:saved, baseHash:sourceHashes.get(path), undo: JSON.stringify(colored) === JSON.stringify(data) ? [] : [clone(data)], redo: [], missing, restored});
    }
    if (version !== loadVersion) return;
    const inherited=skillSourceIds(roster,id).filter(key=>key!==fileId);
    const shared=await Promise.all(inherited.map(async key=>documents.get(key)?.data||skillSourceResponse(skillSourcePath(roster,key)).then(response=>{if(!response.ok)throw Error('Could not load inherited skills.');return response.json();})));
    if(version!==loadVersion)return;
    sharedSkills=mergeSkillSources(roster,{...Object.fromEntries(inherited.map((key,index)=>[key,shared[index]])),[fileId]:documents.get(fileId)?.data||{}},id);
    const entry = current();
    selectedSkill = Object.keys(entry.data)[0] || '';
    sourceDirty = false;
    $('variant-select').replaceChildren();
    const variants = roster[id]?.skill_variants || [];
    variants.forEach((variant, index) => {
      const option = el('option', variant.name || variant.nickname || `Variant ${index + 1}`);
      option.value = index;
      $('variant-select').append(option);
    });
    $('variant-control').hidden = !variants.length;
    $('workspace').hidden = false;
    for (const key of ['copy-character', 'download', 'import']) $(key).disabled = false;
    remember();
    renderEditor();
    const inheritedMessage = roster[id]?.skill_file&&roster[id]?.base_character?'Shared skills are referenced from '+roster[id].base_character.toUpperCase()+'. ':fileId !== id ? `This form shares ${fileId.toUpperCase()}'s skill file. ` : '';
    status(inheritedMessage + (entry.restored ? 'Local draft restored.' : entry.missing ? 'No skill file exists yet. Add a skill or import JSON.' : 'Ready to edit. Local drafts save automatically.'));
  } catch (error) {
    if (version === loadVersion) status(error.message, true);
  }
}
function updatePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(sendPreview, 180);
}
function sendPreview() {
  const data = skill();
  if (!data) {
    $('preview').hidden = true;
    $('preview-status').textContent = 'Add or select a skill to preview.';
    return;
  }
  $('preview-level-label').textContent='Level';
  $('preview-level').max=Math.max(10,...Object.values(current().data).map(item=>item.max_level||1));
  const params = new URLSearchParams({editor:'1',char:catalogMode()?'c1':sourceId,form:catalogMode()?'c1':currentId, variant: $('variant-select').value || '0'});
  const url = '/webpages/apps/skill.html?' + params;
  $('preview').hidden = false;
  if (url !== previewURL) {
    previewURL = url;
    previewReady = false;
    $('preview-status').textContent = 'Loading skill renderer…';
    $('preview').src = url;
  }
  if (previewReady) {
    $('preview-status').textContent = 'Updating preview…';
    $('preview').contentWindow.postMessage({catalogEffects:effects,equipmentDocument:equipmentMode()?current().data:null,equipmentCategory:sourceId,effectsDocument:effectsMode()?current().data:null,type: 'ml-skill-preview', skills: catalogMode()?{}:characterSkillDefinitions({...sharedSkills,...current().data},roster[currentId]), skill: selectedSkill, focus:matchMedia('(min-width:701px)').matches?{skill:selectedSkill,star:previewFocus.skill===selectedSkill?previewFocus.star:null}:null, all:true, starLevel:Number($('preview-stars').value), level: Number($('preview-level').value)}, location.origin);
  }
}
window.addEventListener('message', event => {
  if (event.origin !== location.origin || event.source !== $('preview').contentWindow) return;
  if(event.data?.type==='ml-skill-preview-active'&&current()?.data[event.data.skill])previewFocus={skill:event.data.skill,star:event.data.star??null};
  if (event.data?.type === 'ml-skill-preview-ready') { previewReady = true; sendPreview(); }
  if (event.data?.type === 'ml-skill-preview-rendered'){
    $('preview-status').textContent=catalogMode()?'Codex Preview':'Full Character Preview';
    if(pendingPreviewAnchor&&document.body.dataset.mobileView==='preview'){
      settlePreviewAnchor();
    }
  }
  if(event.data?.type==='ml-skill-preview-height'&&Number.isFinite(event.data.height)){$('preview').style.setProperty('--preview-document-height',Math.max(100,Math.min(200000,event.data.height))+'px');if(pendingPreviewAnchor&&document.body.dataset.mobileView==='preview')settlePreviewAnchor();}
  if (event.data?.type === 'ml-skill-preview-error') $('preview-status').textContent = event.data.message;
});

// Keep existing HTML, token text, and scaling keys editable without changing the data schema.
function cleanHTML(html) {
  const template = el('template');
  template.innerHTML = normalizeEditorFormatting(html);
  const allowed = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'SPAN', 'BR', 'DIV', 'P', 'UL', 'OL', 'LI', 'SUB', 'SUP']);
  for (const node of [...template.content.querySelectorAll('*')]) {
    if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT'].includes(node.tagName)) { node.remove(); continue; }
    if (!allowed.has(node.tagName)) { node.replaceWith(...node.childNodes); continue; }
    for (const attribute of [...node.attributes]) {
      const key = attribute.name;
      if (['class', 'data-dmg'].includes(key)) continue;
      if (key === 'style') {
        const color = node.style.color;
        node.removeAttribute('style');
        if (color) node.style.color = color;
        continue;
      }
      node.removeAttribute(key);
    }
  }
  return template.innerHTML;
}
function tokenizePastedHTML(html){
  if(effectsMode())return cleanHTML(html);
  const holder=el('div');holder.innerHTML=repairPronounTokens(cleanHTML(html));
  const base=roster[currentId]||{},character={...base,...base.skill_variants?.[Number($('variant-select').value||0)]},walker=document.createTreeWalker(holder,NodeFilter.SHOW_TEXT),texts=[];
  while(walker.nextNode())texts.push(walker.currentNode);
  for(const text of texts)if(!text.parentElement.closest('.skill-static'))text.textContent=tokenizeCharacterText(text.textContent,character);
  return holder.innerHTML;
}
function dynamicSourceHTML(html){
  const holder=el('div');holder.innerHTML=html;
  const walker=document.createTreeWalker(holder,NodeFilter.SHOW_TEXT),texts=[];
  while(walker.nextNode())texts.push(walker.currentNode);
  for(const text of texts){
    if(text.parentElement.closest('[data-dmg],.skill-static'))continue;
    const parts=dynamicValueParts(text.textContent,skill()?.base_damage||{});
    if(!parts.some(part=>part.key))continue;
    const fragment=document.createDocumentFragment();
    for(const part of parts){if(part.key){const value=el('span');value.dataset.dmg=part.key;fragment.append(value);if(part.percent)fragment.append('%');}else fragment.append(document.createTextNode(part.text));}
    text.replaceWith(fragment);
  }
  return holder.innerHTML;
}
function visualHTML(html) {
  const holder = el('div');
  holder.innerHTML = repairPronounTokens(cleanHTML(html));
  holder.querySelectorAll('b[class],strong[class],span[class]').forEach(node => {
    const term = node.textContent.match(/^\[([^\[\]]+)\]$/);
    if (term && node.childNodes.length === 1 && !node.style.color && node.classList.contains(resolveBracketClass(term[1], bracketNames))) node.dataset.editorBracket = node.textContent;
  });
  holder.querySelectorAll('[data-dmg]').forEach(node => {
    const value=skill()?.base_damage?.[node.dataset.dmg];
    if(value!==undefined)node.textContent=String(value);
    if(!node.closest('b,strong')){const bold=el('b');node.replaceWith(bold);bold.append(node);}
  });
  const walker=document.createTreeWalker(holder,NodeFilter.SHOW_TEXT),texts=[];
  while(walker.nextNode())texts.push(walker.currentNode);
  for(const text of texts){
    if(text.parentElement.closest('.skill-static'))continue;
    const fragment=document.createDocumentFragment();let last=0;
    for(const match of text.textContent.matchAll(editableTokenPattern)){
      fragment.append(document.createTextNode(text.textContent.slice(last,match.index)));
      const field=el('span',tokenDisplayText(match[1],roster,currentId,$('variant-select').value||0));field.dataset.editorToken=match[1];field.dataset.editorDisplay=field.textContent;fragment.append(field);last=match.index+match[0].length;
    }
    if(last){fragment.append(document.createTextNode(text.textContent.slice(last)));text.replaceWith(fragment);}
  }
  return holder.innerHTML;
}
function sourceHTML(editor) {
  const holder = editor.cloneNode(true);
  holder.querySelectorAll('[data-editor-paste]').forEach(node=>node.replaceWith(...node.childNodes));
  holder.querySelectorAll('[data-editor-token]').forEach(node=>node.replaceWith(document.createTextNode(node.textContent===node.dataset.editorDisplay?'{{'+node.dataset.editorToken+'}}':node.textContent)));
  // Browsers may extend the last bold/color span as typing continues after ].
  // Recolor only its bracketed terms so the following sentence stays plain.
  holder.querySelectorAll('[data-editor-bracket]').forEach(node => {
    if (node.textContent !== node.dataset.editorBracket) node.replaceWith(...node.childNodes);
    else node.removeAttribute('data-editor-bracket');
  });
  return dynamicSourceHTML(tokenizePastedHTML(cleanHTML(holder.innerHTML)));
}
function rememberSelection() {
  const selection = window.getSelection();
  if (!selection.rangeCount) return;
  const node = selection.anchorNode?.parentElement?.closest('.rich-text');
  if (!node) return;
  activeEditor = node;
  savedRange = selection.getRangeAt(0).cloneRange();
}
document.addEventListener('selectionchange', rememberSelection);
function restoreSelection() {
  if (!activeEditor?.isConnected) { status('Click inside a paragraph first.', true); return false; }
  activeEditor.focus({preventScroll:true});
  const selection = window.getSelection();
  selection.removeAllRanges();
  if (savedRange && activeEditor.contains(savedRange.commonAncestorContainer)) selection.addRange(savedRange);
  else {
    const range = document.createRange();
    range.selectNodeContents(activeEditor);
    range.collapse(false);
    selection.addRange(range);
  }
  return true;
}
function insertHTML(html) {
  if (!restoreSelection()) return;
  document.execCommand('insertHTML', false, html);
  activeEditor.dispatchEvent(new Event('input', {bubbles: true}));
  rememberSelection();
}
function wrapSelection(className, color) {
  if (!restoreSelection()) return;
  const selection = window.getSelection();
  const range = selection.getRangeAt(0);
  if (range.collapsed) { status('Select text to apply its color or style.', true); return; }
  const wrapper = el('span');
  if (className) wrapper.className = className;
  if (color) wrapper.style.color = color;
  wrapper.append(range.extractContents());
  range.insertNode(wrapper);
  range.selectNodeContents(wrapper);
  selection.removeAllRanges();
  selection.addRange(range);
  activeEditor.dispatchEvent(new Event('input', {bubbles: true}));
  rememberSelection();
}
function inputField(label, value, callback, type = 'text') {
  const wrapper = el('label', label);
  const input = el('input');
  input.type = type;
  input.value = value ?? '';
  if (type === 'number') input.step = 'any';
  input.addEventListener('input', () => {
    if (type === 'number' && input.value !== '' && !input.validity.valid) return;
    callback(type === 'number' && input.value !== '' ? Number(input.value) : input.value);
  });
  wrapper.append(input);
  return wrapper;
}
function button(text, action, label) {
  const node = el('button', text);
  node.type = 'button';
  if (label) node.setAttribute('aria-label', label);
  node.addEventListener('click', action);
  return node;
}
const styleFields = ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft', 'fontSize', 'lineHeight', 'width', 'textAlign'];
function applyWritingStyle(editor,entry){
 const style={...(entry?.style||{}),...Object.fromEntries(styleFields.filter(key=>entry?.[key]!==undefined).map(key=>[key,entry[key]]))};
 editor.style.paddingLeft=Math.max(8,Math.min(128,8+(Number(style.paddingLeft)||0)))+'px';
 editor.style.marginTop=Math.max(0,Math.min(24,Number(style.paddingTop)||0))+'px';
 editor.style.textAlign=style.textAlign||'';
 editor.style.fontSize=style.fontSize?Math.max(12,Math.min(28,Number(style.fontSize)*2))+'px':'';
 editor.style.lineHeight=style.lineHeight?String(style.lineHeight):'';
}
function splitWritingLine(editor){
 const selection=window.getSelection();
 if(!selection.rangeCount)return null;
 const range=selection.getRangeAt(0);if(!editor.contains(range.commonAncestorContainer))return null;
 const before=range.cloneRange(),after=range.cloneRange();before.selectNodeContents(editor);before.setEnd(range.startContainer,range.startOffset);after.selectNodeContents(editor);after.setStart(range.endContainer,range.endOffset);
 const left=el('div'),right=el('div');left.append(before.cloneContents());right.append(after.cloneContents());
 return [sourceHTML(left),sourceHTML(right)];
}
function renderBlock(host, label, get, set, options = {}) {
  const box = el('section', undefined, options.connected?'writing-line':'block');
  const head = el('div', undefined, 'block-head');
  head.append(el('strong', label));
  const initial = get();
  let starOptions;
  if (options.stage) head.append(inputField('Name', initial.name, value => change(() => set({...get(), name: value}))));
  if (options.dupe) {
    const field = inputField(initial?.level!==undefined?'Star Level':'New star (optional)', initial?.level, value => {
      if (value !== '' && (!Number.isInteger(value) || value < 1 || value > 16)) return;
      change(() => {
        const entry = typeof get() === 'string' ? {text: get()} : {...get()};
        if (value === '') delete entry.level;
        else entry.level = value;
        set(entry);
      });
    }, 'number');
    field.querySelector('input').min = 1;
    field.querySelector('input').max = 16;
    if(initial?.level!==undefined)head.append(field);else{starOptions=el('details',undefined,'star-entry-options');starOptions.append(el('summary','Start a Star Level'),field);}
  }
  if (options.move) {
    for (const [delta, text] of [[-1, '↑'], [1, '↓']]) {
      const move = button(text, () => options.move(delta), `Move ${label} ${delta < 0 ? 'up' : 'down'}`);
      move.disabled = delta < 0 ? options.first : options.last;
      head.append(move);
    }
    if(options.connected)head.append(button('Duplicate',options.duplicate),button('Remove',options.remove));
    else{const actions=el('details',undefined,'action-menu block-actions');actions.append(el('summary','More'));
    const menu=el('div',undefined,'action-menu-panel');menu.append(button('Duplicate',options.duplicate),button('Remove',options.remove));actions.append(menu);head.append(actions);}
  }
  const editor = el('div', undefined, 'rich-text');
  editor.contentEditable = 'true';
  editor.setAttribute('role', 'textbox');
  editor.setAttribute('aria-multiline', 'true');
  editor.setAttribute('aria-label', label + ' text');
  const text = typeof initial === 'string' ? initial : initial.text ?? initial.description ?? '';
  editor.innerHTML = visualHTML(text);
  if(options.connected)applyWritingStyle(editor,initial);
  const htmlDetails = el('details');
  htmlDetails.append(el('summary', 'HTML / tokens'));
  const html = el('textarea', undefined, 'html-source');
  html.setAttribute('aria-label', label + ' HTML');
  html.value = text;
  html.spellcheck = false;
  const updateText = value => change(() => {
    value = colorHTML(dynamicSourceHTML(value));
    const entry = get();
    if (typeof entry === 'string') set(value);
    else set({...entry, [Object.hasOwn(entry, 'description') && !Object.hasOwn(entry, 'text') ? 'description' : 'text']: value});
  });
  if(options.newLine)editor.addEventListener('keydown',event=>{
    if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){const parts=splitWritingLine(editor);if(parts){event.preventDefault();options.newLine(parts);}}
    if(event.key==='Tab'&&!event.ctrlKey&&!event.metaKey&&!event.altKey){event.preventDefault();change(()=>set(indentSkillParagraph(get(),event.shiftKey?-15:15)));applyWritingStyle(editor,get());}
  });
  editor.addEventListener('focus', () => { activeEditor = editor; });
  editor.addEventListener('input', () => {
    const raw = sourceHTML(editor);
    html.value = colorHTML(raw);
    updateText(html.value);
    if (html.value !== raw) {
      const selection = window.getSelection();
      const range = selection.rangeCount ? selection.getRangeAt(0) : null;
      const before = range?.cloneRange();
      let offset = 0;
      if (before && editor.contains(range.startContainer)) {
        before.selectNodeContents(editor);
        before.setEnd(range.startContainer, range.startOffset);
        offset = before.toString().length;
      }
      editor.innerHTML = visualHTML(html.value);
      const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (offset <= node.length) {
          const caret = document.createRange();
          const coloredTerm = node.parentElement?.closest('b[class],span[class]');
          if (offset === node.length && node.textContent.endsWith(']') && coloredTerm) caret.setStartAfter(coloredTerm);
          else caret.setStart(node, offset);
          caret.collapse(true);
          selection.removeAllRanges();
          selection.addRange(caret);
          break;
        }
        offset -= node.length;
      }
      rememberSelection();
    }
  });
  editor.addEventListener('paste', event => {
    event.preventDefault();
    const markup = event.clipboardData.getData('text/html');
    const plain=el('div');plain.textContent=event.clipboardData.getData('text/plain');
    const incoming=markup||plain.innerHTML.replace(/\n/g,'<br>');
    const pasted=el('div');pasted.innerHTML=cleanHTML(normalizeEditorFormatting(incoming,{paste:true,classes:new Set([...bracketNames.values(),'undim'])}));
    pasted.querySelectorAll('[data-dmg]').forEach(node=>{if(node.textContent.trim())node.removeAttribute('data-dmg');});
    const body=el('span');body.dataset.editorPaste='true';body.innerHTML=visualHTML(tokenizePastedHTML(pasted.innerHTML));
    document.execCommand('insertHTML',false,body.outerHTML);
    editor.dispatchEvent(new Event('input', {bubbles: true}));
  });
  html.addEventListener('paste',event=>{event.preventDefault();const text=tokenizePastedHTML(event.clipboardData.getData('text/plain'));html.setRangeText(text,html.selectionStart,html.selectionEnd,'end');html.dispatchEvent(new Event('input',{bubbles:true}));});
  html.addEventListener('input', () => { updateText(html.value); editor.innerHTML = visualHTML(colorHTML(html.value)); });
  htmlDetails.append(html);
  const styles = el('details');
  styles.append(el('summary', 'Spacing and text size'));
  const grid = el('div', undefined, 'style-grid');
  for (const property of styleFields) {
    const value = initial?.[property] ?? initial?.style?.[property] ?? '';
    grid.append(inputField(property.replace(/([A-Z])/g,' $1').replace(/^./,letter=>letter.toUpperCase()), value, next => change(() => {
      const entry = typeof get() === 'string' ? {text: get()} : clone(get());
      const target = Object.hasOwn(entry, property) ? entry : (entry.style ||= {});
      if (next === '') delete target[property];
      else target[property] = /^-?\d+(\.\d+)?$/.test(next) ? Number(next) : next;
      set(entry);
      if(options.connected)applyWritingStyle(editor,entry);
    })));
  }
  styles.append(grid);
  const advanced=el('div',undefined,'block-advanced');advanced.append(htmlDetails,styles);if(starOptions)advanced.append(starOptions);
  if(options.connected){
    const menu=el('details',undefined,'action-menu writing-line-options'),summary=el('summary','⋯');summary.title=label+' options';summary.setAttribute('aria-label',label+' options');
    const panel=el('div',undefined,'action-menu-panel writing-options-panel');panel.append(head,advanced);menu.append(summary,panel);
    if(options.stage)box.append(el('span',initial.name||label,'writing-stage-name'));
    box.append(editor,menu);
  }else box.append(head,editor,advanced);
  if(options.index!==undefined){box.dataset.list=options.list;box.dataset.index=options.index;}
  host.append(box);
}
function renderList(host, key, heading) {
  const top = el('div', undefined, 'section-top');
  top.setAttribute('aria-label',heading+' Tools');
  const actions = el('div');
  const append = entry => change(() => { (skill()[key] ||= []).push(entry); }, true);
  actions.append(button(key==='stages'?'Add Stage':'Add Paragraph', () => append(key === 'stages' ? {name: 'Stage ' + ((skill().stages?.length || 0) + 1), text: '', style: {paddingLeft: 15, paddingTop: 7}} : {text: '', style: {paddingTop:/(?:^|-)Dupes$/i.test(selectedSkill)?5:7}})));
  if (key === 'additional') {
    actions.append(button('Add cooldown', () => append({text: 'Cooldown: 15 seconds', style: {paddingTop: 15, fontSize: 7}})));
    if (/(?:^|-)Dupes$/i.test(selectedSkill)) actions.append(button('Add Star Level', () => {
      const levels = (skill().additional || []).map(entry => Number(entry?.level) || 0);
      append({level: Math.min(16, Math.max(0, ...levels) + 1), text: '', style: {paddingTop: 5}});
    }));
  }
  top.append(actions);
  (host.querySelector('.skill-document-metadata')||host).append(top);
  const list=skill()[key]||[],starMode=key==='additional'&&/(?:^|-)Dupes$/i.test(selectedSkill);
  const groups=starMode?groupSkillParagraphs(list):[{level:null,entries:list.map((entry,index)=>({entry,index}))}];
  if(starMode&&!groups.some(group=>group.level===null))groups.unshift({level:null,entries:[]});
  for(const group of groups){
    let target=host;
    if(starMode){
      const section=el('details',undefined,'star-level-group');section.open=true;
      section.dataset.panel=selectedSkill+'-star-'+(group.level??'base');section.dataset.starLevel=group.level??'base';
      section.append(el('summary',group.level===null?'Base passive':'Star Level '+group.level));
      target=el('div',undefined,'star-level-body');section.append(target);host.append(section);
    }
    if(starMode&&group.level===null)renderBlock(target,'Description',()=>({text:skill().description||'',style:skill().description_style||{}}),value=>{skill().description=value.text;if(Object.keys(value.style||{}).length||Object.hasOwn(skill(),'description_style'))skill().description_style=value.style;},{connected:true});
    const surface=el('div',undefined,'writing-surface');target.append(surface);
    for(const {entry,index}of group.entries){
      renderBlock(surface,key==='stages'?`Stage ${index+1}`:`Paragraph ${index+1}`,()=>skill()[key][index],value=>{skill()[key][index]=value;},{
        connected:true,index,list:key,
        newLine:([before,after])=>{change(()=>{const items=skill()[key],entries=splitSkillParagraph(items[index],before,after,{paddingTop:starMode?5:7});if(key==='stages')entries[1].name='Stage '+(index+2);items.splice(index,1,...entries);if(key==='stages')items.forEach((item,position)=>{if(/^Stage \d+$/.test(item.name||''))item.name='Stage '+(position+1);});},true);const next=$('skill-fields').querySelector('[data-skill-id="'+CSS.escape(selectedSkill)+'"] [data-list="'+key+'"][data-index="'+(index+1)+'"] .rich-text');if(next){next.focus();const caret=document.createRange();caret.selectNodeContents(next);caret.collapse(true);const selection=window.getSelection();selection.removeAllRanges();selection.addRange(caret);}},
        stage:key==='stages',dupe:starMode,first:index===0,last:index===list.length-1,
        move:delta=>change(()=>{const items=skill()[key];[items[index],items[index+delta]]=[items[index+delta],items[index]];},true),
        duplicate:()=>change(()=>{skill()[key].splice(index+1,0,clone(skill()[key][index]));},true),
        remove:()=>change(()=>{skill()[key].splice(index,1);},true)
      });
    }
    if(starMode)target.append(button('Add paragraph',()=>change(()=>{
      skill()[key].splice(group.entries.length?group.entries.at(-1).index+1:0,0,{text:'',style:{paddingTop:5}});
    },true)));
    if(starMode){
      const settings=el('details',undefined,'skill-settings');settings.dataset.panel=selectedSkill+'-settings-'+(group.level??'base');settings.append(el('summary','Stat Values & Advanced Settings'));
      if(group.level!==null){const first=group.entries[0].index;settings.append(inputField('Star Level',group.level,next=>{if(Number.isInteger(next)&&next>=1&&next<=16)change(()=>{skill()[key][first].level=next;},true);},'number'));}
      const values=el('div',undefined,'star-value-settings');values.dataset.starValues=group.level??'base';values.dataset.ownerSkill=selectedSkill;settings.append(values);
      settings.append(el('p','Bold numbers in this section to add fixed values for game retrieval.','help'));
      if(group.level===null)renderTiers(settings);
      target.append(settings);
    }
  }
}
function refreshStarValuePanels(){
 for(const panel of document.querySelectorAll('[data-star-values]')){
  const record=current()?.data[panel.dataset.ownerSkill];if(!record)continue;
  const signature=JSON.stringify([record.base_damage,record.dynamic_values,starGroupValueKeys(record,panel.dataset.starValues==='base'?null:Number(panel.dataset.starValues))]);
  if(panel.dataset.valueSignature===signature)continue;panel.dataset.valueSignature=signature;
  panel.replaceChildren();appendValueRows(panel,record,starGroupValueKeys(record,panel.dataset.starValues==='base'?null:Number(panel.dataset.starValues)));
  if(!panel.childNodes.length)panel.append(el('p','No bold stat values in this section yet.','help'));
 }
 renderValueOutputs();
}
function appendValueRows(box,record,valueKeys=null){
 for(const [key,base]of Object.entries(record.base_damage||{})){
  if(valueKeys&&!valueKeys.includes(key))continue;
  const valueRow=el('div',undefined,'value-row'),definition=dynamicDefinition(record,key),output=el('output');output.dataset.valueKey=key;
  valueRow.append(el('code',key),el('span',String(base)+(definition?.unit||'')+' · '+(definition?.type||'value').replace(/_/g,' ')+(definition?.basis?.stat?' · based on '+[definition.basis.owner,definition.basis.measure==='unspecified'?'':definition.basis.measure,definition.basis.stat.replace(/_/g,' ')].filter(Boolean).join(' '):'')),output);box.append(valueRow);
 }
}
function renderScaling(host) {
  const box = el('section', undefined, 'block');
  const fixed=fixedSkillValues(selectedSkill,skill());
  box.append(el('h3',fixed?'Fixed Stat Values':'Level scaling'));
  const row = el('div', undefined, 'scaling-row');
  const number = (key, value) => {
    if (value === '') change(() => { delete skill()[key]; });
    else if (key !== 'max_level' || Number.isInteger(value) && value >= 1) change(() => { skill()[key] = value; });
    renderValueOutputs();
  };
  row.append(inputField('Maximum skill level', skill().max_level ?? '', value => number('max_level', value), 'number'), inputField('Multiplier per level (0.1 = 10%)', skill().level_multiplier ?? '', value => number('level_multiplier', value), 'number'));
  if(!fixed)box.append(row, el('p', 'Value = base × (1 + multiplier × (level − 1)). Blank multiplier uses 0.1.', 'help'));
  else box.append(el('p','Bold stat values to make them available for game retrieval. Technical Skill and Star Level values do not increase with level.','help'));
  appendValueRows(box,skill());
  box.append(el('p','Bold a number in the document to create a value automatically.','help'));
  host.append(box);
}
function renderValueOutputs() {
  for(const output of document.querySelectorAll('[data-value-key]')){
    const key=output.closest('[data-skill-id]')?.dataset.skillId||selectedSkill,data=current()?.data[key];
    if(!data)continue;
    const level=Math.min(Number($('preview-level').value)||1,data.max_level||10),value=dynamicValue(data,output.dataset.valueKey,level);
    output.textContent=typeof value==='number'?`${fixedSkillValues(key,data)?'Fixed':'Level '+level}: ${Number(value.toFixed(6))}`:'';
  }
}
function renderTiers(host) {
  if (!/(?:^|-)Dupes$/i.test(selectedSkill) && !skill().star_tiers) return;
  if (!skill().star_tiers) {
    host.append(button('Add named star tiers', () => change(() => { skill().star_tiers = []; }, true)));
    return;
  }
  const heading = el('div', undefined, 'section-top');
  heading.append(el('h3', 'Named star tiers'), button('Add tier', () => change(() => { skill().star_tiers.push({name: 'New tier', stars: []}); }, true)));
  host.append(heading);
  skill().star_tiers.forEach((tier, tierIndex) => {
    const box = el('section', undefined, 'block');
    box.append(inputField('Tier name', tier.name, value => change(() => { skill().star_tiers[tierIndex].name = value; })), button('Remove tier', () => change(() => { skill().star_tiers.splice(tierIndex, 1); }, true)));
    (tier.stars || []).forEach((star, index) => {
      box.append(inputField('Star label', star.label, value => change(() => { skill().star_tiers[tierIndex].stars[index].label = value; })));
      renderBlock(box, `Tier ${tierIndex + 1}, star ${index + 1}`, () => skill().star_tiers[tierIndex].stars[index], value => { skill().star_tiers[tierIndex].stars[index] = value; });
      box.append(button('Remove star', () => change(() => { skill().star_tiers[tierIndex].stars.splice(index, 1); }, true)));
    });
    box.append(button('Add tier star', () => change(() => { (skill().star_tiers[tierIndex].stars ||= []).push({label: 'Star', text: ''}); }, true)));
    host.append(box);
  });
}
function renderEditor() {
  const panelStates=new Map([...$('skill-fields').querySelectorAll('details[data-panel]')].map(node=>[node.dataset.panel,node.open]));
  const data = current().data;
  if (!Object.hasOwn(data, selectedSkill)) selectedSkill = Object.keys(data)[0] || '';
  $('skill-select').replaceChildren();
  for (const [id, entry] of Object.entries(data)) {
    const option = el('option', id + (entry.name ? ' · ' + entry.name : ''));
    option.value = id;
    $('skill-select').append(option);
  }
  $('skill-select').value = selectedSkill;
  $('skill-select').hidden=effectsMode();
  $('effect-search').hidden=!effectsMode();
  $('effect-search').value='';
  $('effect-search-options').replaceChildren(...Object.entries(effectsMode()?data:{}).map(([id,entry])=>{
    const option=el('option');option.value=id+(entry.name?' · '+entry.name:'');return option;
  }));
  $('preview-level').max = Math.max(10,...Object.values(data).map(item=>item.max_level||1));
  $('preview-level-label').textContent = 'Level';
  $('preview-level').value = Math.min(Number($('preview-level').max), Math.max(1, Math.trunc(Number($('preview-level').value)) || 1));
  for (const id of ['duplicate-skill', 'rename-skill', 'delete-skill', 'copy-skill']) $(id).disabled = !skill();
  $('visual-panel').hidden = view !== 'visual';
  $('source-panel').hidden = view !== 'source';
  $('visual-tab').setAttribute('aria-selected', String(view === 'visual'));
  $('source-tab').setAttribute('aria-selected', String(view === 'source'));
  $('source').value = serializeCurrent(data);
  sourceDirty = false;
  activeEditor = null;
  savedRange = null;
  const host = $('skill-fields');
  host.replaceChildren();
  const activeSkill=selectedSkill;
  const shared=Object.entries(characterSkillDefinitions(sharedSkills,roster[currentId])).filter(([key])=>!Object.hasOwn(data,key));
  if(shared.length){
    const references=el('details',undefined,'shared-skill-references');references.append(el('summary','Shared and inherited skills'));
    for(const [key,value] of shared){const source=value.skill_source,reference=parseSkillReference(key);const item=el('div');const link=el('a',value.name||key);link.href='/webpages/apps/skill_editor.html?'+new URLSearchParams({char:source?.character_id||roster[currentId].base_character||currentId,skill:source?.skill_id||reference?.skillId||key});item.append(link);if(source)item.append(el('small','From '+source.name,'skill-source-attribution'));references.append(item);}
    host.append(references);
  }
  for(const id of Object.keys(data)){
    selectedSkill=id;
    const section=el('section',undefined,'skill-document-section');section.dataset.skillId=id;section.id='document-skill-'+id;
    const title=el('h2',catalogMode()?(data[id].name||id):/(?:^|-)Dupes$/i.test(id)?'Star Levels':(data[id].type||id)+' · '+(data[id].name||id));
    title.className='skill-document-heading';
    if(!catalogMode()&&!/(?:^|-)Dupes$/i.test(id)){
      const name=el('span',data[id].name||id);name.contentEditable='true';name.setAttribute('role','textbox');name.setAttribute('aria-label','Skill name for '+id);name.className='skill-document-name';
      name.addEventListener('input',()=>change(()=>{data[id].name=name.textContent;}));
      title.replaceChildren(el('span',(data[id].type||id)+' · '),name);
    }
    section.append(title);
    const activate=event=>{
      const group=event.target.closest('[data-star-level]'),star=group?.dataset.starLevel??null;
      previewFocus={skill:id,star};
      if(matchMedia('(min-width:701px)').matches&&previewReady)$('preview').contentWindow.postMessage({type:'ml-skill-preview-focus',skill:id,star},location.origin);
      if(selectedSkill===id)return;selectedSkill=id;$('skill-select').value=id;refreshState();if(effectsMode()){clearTimeout(previewTimer);sendPreview();}
    };
    for(const event of ['focusin','pointerdown','click'])section.addEventListener(event,activate,true);
    if(equipmentMode()){renderEquipment(section,id);host.append(section);continue;}
    if(effectsMode()){
      const image=el('img');image.className='effect-editor-image';image.alt='';
      const showIcon=icon=>{
        const path=typeof icon==='string'?icon.trim():'';
        image.hidden=!path;
        if(path)image.src=path;
        else image.removeAttribute('src');
      };
      image.onerror=()=>{image.hidden=true;};
      showIcon(data[id].icon);
      const frame=el('span',undefined,'effect-editor-image-frame');frame.append(image);section.append(frame);
      const fields=el('div',undefined,'field-row');
      fields.append(inputField('Effect Name',data[id].name,value=>change(()=>{skill().name=value;})),inputField('Type',data[id].type,value=>change(()=>{skill().type=value;})),inputField('Class / Image Name',data[id].class,value=>{if(value&&!/^[a-z0-9][a-z0-9-]*$/.test(value))return;change(()=>{skill().class=value;skill().icon=effectImage(value);});showIcon(effectImage(value));}));section.append(fields);
      const descriptionKeys=Object.keys(data[id]).filter(key=>/^description\d*$/.test(key));
      for(const [index,key] of descriptionKeys.entries())renderBlock(section,key,()=>({text:skill()[key]||'',style:skill()[key+'_style']||{}}),value=>{skill()[key]=value.text;if(Object.keys(value.style||{}).length||Object.hasOwn(skill(),key+'_style'))skill()[key+'_style']=value.style;},{connected:true,first:index===0,last:index===descriptionKeys.length-1,
        move:delta=>change(()=>{current().data[id]=editEffectDescriptions(current().data[id],index,delta);},true),
        duplicate:()=>change(()=>{current().data[id]=editEffectDescriptions(current().data[id],index,'duplicate');},true),
        remove:()=>change(()=>{current().data[id]=editEffectDescriptions(current().data[id],index,'remove');},true)});
      section.append(button('Add Description',()=>change(()=>{const keys=Object.keys(skill()).filter(key=>/^description\d*$/.test(key));const n=Math.max(1,...keys.map(key=>Number(key.slice(11))||1))+1;const key=keys.length?'description'+n:'description';skill()[key]='';skill()[key+'_style']={paddingTop:7};},true)));
      const advanced=el('details',undefined,'skill-settings');advanced.append(el('summary','Effect JSON · Advanced Fields'));const source=el('textarea');source.value=advancedEffectDrafts.get(id)?.text??JSON.stringify(data[id],null,2);source.setAttribute('aria-label','Effect JSON '+id);source.oninput=()=>{const base=advancedEffectDrafts.get(id)?.base??JSON.stringify(current().data[id]);if(source.value===JSON.stringify(current().data[id],null,2))advancedEffectDrafts.delete(id);else advancedEffectDrafts.set(id,{base,text:source.value});$('change-state').textContent='JSON changes awaiting Apply';updateSaveButton();};const apply=button('Apply Effect JSON',()=>{applyAdvancedEffects();});advanced.append(source,apply,button('Reset Effect JSON',()=>{advancedEffectDrafts.delete(id);source.value=JSON.stringify(current().data[id],null,2);refreshState();}));section.append(advanced);host.append(section);continue;
    }
    const fields = el('div', undefined, 'field-row');
    fields.append(inputField('Skill name', skill().name, value => change(() => { skill().name = value; })), inputField('Skill type', skill().type, value => change(() => { skill().type = value; })));
    const metadata=el('details',undefined,'skill-document-metadata');metadata.append(el('summary','Skill Details'),fields);section.append(metadata);
    if(!/(?:^|-)Dupes$/i.test(id))renderBlock(section, 'Description', () => ({text: skill().description || '', style: skill().description_style || {}}), value => {
      skill().description = value.text;
      if (Object.keys(value.style || {}).length || Object.hasOwn(skill(), 'description_style')) skill().description_style = value.style;
    },{connected:true});
    if (!/(?:^|-)Dupes$/i.test(selectedSkill)) renderList(section, 'stages', 'Stages');
    renderList(section, 'additional', /(?:^|-)Dupes$/i.test(selectedSkill) ? 'Star Levels' : 'Additional content');
    if(!/(?:^|-)Dupes$/i.test(id)){
    const settings=el('details',undefined,'skill-settings');settings.dataset.panel='settings-'+id;settings.append(el('summary',fixedSkillValues(id,data[id])?'Stat Values & Advanced Settings':'Level scaling & advanced settings'));
    const settingsBody=el('div',undefined,'skill-settings-body');renderScaling(settingsBody);renderTiers(settingsBody);settings.append(settingsBody);section.append(settings);
    }

    host.append(section);
  }
  selectedSkill=activeSkill;
  if(!Object.keys(data).length)host.append(el('p','Add a skill or paste a character JSON document to begin.'));
  for(const node of host.querySelectorAll('details[data-panel]'))if(panelStates.has(node.dataset.panel))node.open=panelStates.get(node.dataset.panel);
  renderValueOutputs();
  refreshState();
}

function openSkillDialog(action) {
  if (!applySource()) return;
  skillAction = action;
  $('new-id').pattern=equipmentMode()?equipmentEditors[sourceId].prefix+'[1-9][0-9]*':effectsMode()?'[a-z0-9][a-z0-9-]*':'[A-Za-z][A-Za-z0-9_-]*';
  $('entry-id-label').textContent=catalogMode()?'Item ID':'Skill ID';
  $('skill-dialog-title').textContent = equipmentMode()?(action==='new'?'Add ':action==='rename'?'Change ID · ':'Duplicate ')+equipmentEditors[sourceId].singular:effectsMode()?(action==='new'?'Add Effect':action==='rename'?'Change Effect ID':'Duplicate Effect'):action === 'rename' ? 'Change skill ID' : action === 'duplicate' ? 'Duplicate skill' : 'Add skill';
  $('new-id').value = action === 'rename' ? selectedSkill : equipmentMode()?equipmentEditors[sourceId].prefix+(Math.max(0,...Object.keys(current().data).map(key=>Number(key.slice(1))))+1):'';
  $('skill-error').textContent = '';
  $('skill-dialog').showModal();
}
$('skill-form').addEventListener('submit', event => {
  event.preventDefault();
  const raw = $('new-id').value.trim();
  const id = catalogMode()?raw.toLowerCase():/^dupes$/i.test(raw) ? 'Dupes' : raw.toUpperCase();
  if (Object.hasOwn(current().data, id) && (skillAction !== 'rename' || id !== selectedSkill)) { $('skill-error').textContent = 'That skill ID already exists.'; return; }
  if(equipmentMode()&&!new RegExp('^'+equipmentEditors[sourceId].prefix+'[1-9]\\d*$').test(id)){$('skill-error').textContent='Use an ID such as '+equipmentEditors[sourceId].prefix+'1.';return;}
  const previous = selectedSkill;
  change(data => {
    if (skillAction === 'rename') {
      if(equipmentMode())data[previous][sourceId==='artifacts'?'artifact_id':'id']=Number(id.slice(1));
      current().data = Object.fromEntries(Object.entries(data).map(([key, value]) => [key === previous ? id : key, value]));
    } else data[id] = equipmentMode()?(skillAction==='duplicate'?{...clone(data[previous]),[sourceId==='artifacts'?'artifact_id':'id']:Number(id.slice(1))}:newEquipment(sourceId,id,Object.values(data)[0]||equipmentTemplates[sourceId])):effectsMode()?(skillAction==='duplicate'?clone(data[previous]):newEffect(id)):skillAction === 'duplicate' ? clone(data[previous]) : id === 'Dupes' ? {description: '',description_style:{paddingTop:5}, additional: []} : {name: '', type: /^B/.test(id) ? 'Basic Skill' : /^S/.test(id) ? 'Special Skill' : /^U/.test(id) ? 'Ultimate Skill' : 'Technical Skill', description: '', description_style: {paddingTop: 7}, additional: []};
    selectedSkill = id;
  }, true);
  $('skill-dialog').close();
});
$('skill-cancel').onclick = () => $('skill-dialog').close();
$('new-skill').onclick = () => openSkillDialog('new');
$('duplicate-skill').onclick = () => openSkillDialog('duplicate');
$('rename-skill').onclick = () => openSkillDialog('rename');
$('delete-skill').onclick = () => { if (applySource() && confirm(`Remove ${selectedSkill}? You can undo this change.`)) change(data => { delete data[selectedSkill]; }, true); };
function jumpToSelectedSkill(next=$('skill-select').value) {
  if (!applySource()) { $('skill-select').value = selectedSkill; return; }
  if (!current()?.data[next]) return;
  selectedSkill = next;
  previewFocus={skill:next,star:null};
  pendingPreviewAnchor=null;
  browsingUntil=0;
  if (/(?:^|-)Dupes$/i.test(next)) $('preview-level').value = 16;
  const variant = next.match(/-(\d+)$/);
  if (variant && roster[currentId]?.skill_variants?.[Number(variant[1]) - 1]) $('variant-select').value = Number(variant[1]) - 1;
  const preview=matchMedia('(max-width:700px)').matches&&document.body.dataset.mobileView==='preview';
  if(preview)pendingPreviewAnchor={skill:next,star:null,behavior:'smooth'};
  if(view==='visual')refreshState();else renderEditor();
  const anchor={skill:next,star:null};
  requestAnimationFrame(()=>{
    if(selectedSkill!==next)return;
    if(preview)settlePreviewAnchor();
    else if(view==='visual')scrollDocumentAnchor('editing',anchor,'smooth');
  });
}
$('skill-select').onchange=()=>jumpToSelectedSkill();
function jumpToEffectSearch(){
 if(!effectsMode()){jumpToSelectedSkill();return;}
 const query=$('effect-search').value.trim().toLowerCase();
 if(!query){jumpToSelectedSkill();return;}
 const entries=Object.entries(current()?.data||{});
 const exact=entries.find(([id,entry])=>[id,entry.name,id+(entry.name?' · '+entry.name:'')].some(value=>String(value||'').toLowerCase()===query));
 const matches=exact?[exact]:entries.filter(([id,entry])=>(id+' '+(entry.name||'')).toLowerCase().includes(query));
 if(matches.length!==1){status(matches.length?'Choose an effect from the suggestions or narrow your search.':'No matching effect found.',true);return;}
 $('skill-select').value=matches[0][0];
 $('effect-search').blur();
 jumpToSelectedSkill(matches[0][0]);
}
$('effect-search').onchange=()=>jumpToEffectSearch();
$('effect-search').onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();jumpToEffectSearch();}};
$('jump-selected').onclick=()=>jumpToEffectSearch();
$('visual-tab').onclick = () => { if (applySource()) { view = 'visual'; renderEditor(); } };
$('source-tab').onclick = () => { if (view === 'source') return; if (applySource()) { view = 'source'; renderEditor(); } };
$('source').oninput = () => { sourceDirty = true; $('change-state').textContent = 'JSON changes awaiting Apply'; updateSaveButton(); };
$('apply-source').onclick = applySource;
$('undo').onclick = () => history('undo');
$('redo').onclick = () => history('redo');
document.addEventListener('keydown',event=>{
 const direction=historyShortcut(event);
 if(!direction||!current()||document.querySelector('dialog[open]'))return;
 // Source text and dialog fields keep native text undo until applied.
 if(event.target.closest?.('#source-panel'))return;
 const target=event.target;
 if(!target.closest?.('#workspace'))return;
 event.preventDefault();
 history(direction);
});
$('character-search').oninput = renderCharacters;
$('preview-level').oninput = () => { updatePreview(); renderValueOutputs(); };
$('preview-max').onclick = () => { $('preview-level').value=$('preview-level').max; $('preview-stars').value=16; updatePreview(); renderValueOutputs(); };
$('preview-stars').oninput=updatePreview;
$('variant-select').onchange = ()=>{for(const field of $('skill-fields').querySelectorAll('[data-editor-token]')){if(field.textContent===field.dataset.editorDisplay){field.textContent=tokenDisplayText(field.dataset.editorToken,roster,currentId,$('variant-select').value||0);field.dataset.editorDisplay=field.textContent;}}updatePreview();};
for (const node of document.querySelectorAll('[data-command]')) {
  node.addEventListener('pointerdown', event => {rememberSelection();event.preventDefault();});
  node.addEventListener('mousedown', event => event.preventDefault());
  node.onclick = () => { node.closest('dialog')?.close(); if (restoreSelection()) { document.execCommand(node.dataset.command); activeEditor.dispatchEvent(new Event('input', {bubbles: true}));rememberSelection(); } };
}
$('clear-format').addEventListener('pointerdown',event=>{rememberSelection();event.preventDefault();});
$('clear-format').addEventListener('mousedown',event=>event.preventDefault());
$('clear-format').onclick=()=>{
 if(!restoreSelection())return;
 const selection=window.getSelection();
 if(!selection.rangeCount||selection.isCollapsed){status('Highlight text to reset it to the default body style.',true);return;}
 const range=selection.getRangeAt(0);
 if(!activeEditor.contains(range.commonAncestorContainer)){status('Select text within one paragraph.',true);return;}
 if(!clearEditorSelection(activeEditor,range))return;
 selection.removeAllRanges();selection.addRange(range);
 activeEditor.dispatchEvent(new Event('input',{bubbles:true}));rememberSelection();
};
for(const kind of ['effect','style']){
  $('open-'+kind+'-menu').onclick=()=>{rememberSelection();$(kind+'-menu').showModal();};
  $(kind+'-menu').addEventListener('click',event=>{if(event.target===$(kind+'-menu'))$(kind+'-menu').close();});
}
function closeInsertMenu(kind){$(kind+'-menu').close();}
$('text-class').onchange = () => { if ($('text-class').value) {closeInsertMenu('style');wrapSelection($('text-class').value);} $('text-class').value = ''; };
function setTextBehavior(dynamic){
 closeInsertMenu('style');
 if(!restoreSelection())return;
 const selection=window.getSelection();
 if(!selection.rangeCount||selection.isCollapsed){status('Highlight text to set its behavior.',true);return;}
 const wrapper=el('span');wrapper.className=dynamic?'skill-dynamic':'skill-static';
 // Freeze the displayed text, including any existing token/value fields.
 const text=selection.toString();
 const selectedRange=selection.getRangeAt(0),surrounding=selectedRange.cloneRange();
 surrounding.selectNodeContents(activeEditor);surrounding.setEnd(selectedRange.startContainer,selectedRange.startOffset);const before=surrounding.toString();
 surrounding.selectNodeContents(activeEditor);surrounding.setStart(selectedRange.endContainer,selectedRange.endOffset);const after=surrounding.toString();
 wrapper.textContent=dynamic&&!effectsMode()?tokenizeCharacterText(text,roster[currentId]||{},{pronouns:true,before,after}):text;
 if(dynamic&&effectsMode()){status('Effects keep their authored names and pronouns.',true);return;}
 document.execCommand('insertHTML',false,visualHTML(wrapper.outerHTML));
 activeEditor.dispatchEvent(new Event('input',{bubbles:true}));rememberSelection();
}
$('protect-text').onclick=()=>setTextBehavior(false);
$('dynamic-text').onclick=()=>setTextBehavior(true);
$('undim-text').onclick=()=>{closeInsertMenu('style');wrapSelection('undim');};
$('apply-color').onclick = () => {closeInsertMenu('style');wrapSelection('', $('text-color').value);};
$('effect-inline').onclick = () => {
  closeInsertMenu('effect');
  const id = $('effect-select').value, effect = effects[id];
  if (!effect) return;
  const bold = el('b', '[' + effect.name + ']');
  bold.className = effect.class || '';
  insertHTML(bold.outerHTML);
};
$('effect-block').onclick = () => {closeInsertMenu('effect');insertHTML('{{effect:' + $('effect-select').value + '}}');};


async function copyJSON(selected = false) {
  if (!applySource()) return;
  const text = serializeCurrent(selected ? {[selectedSkill]: skill()} : current().data);
  try { await navigator.clipboard.writeText(text); status(selected ? 'Skill JSON copied with its ID.' : 'Character JSON copied.'); }
  catch { view = 'source'; renderEditor(); $('source').focus(); $('source').select(); status('Clipboard unavailable. Copy the selected character JSON.'); }
}
$('copy-character').onclick = () => copyJSON();
$('copy-skill').onclick = () => copyJSON(true);
$('download').onclick = () => {
  if (!applySource()) return;
  const url = URL.createObjectURL(new Blob([serializeCurrent(current().data)], {type: 'application/json'}));
  const anchor = el('a');
  anchor.href = url;
  anchor.download = catalogMode()?catalogFile():sourceId+'.json';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  status('JSON downloaded.');
};
$('paste-json').onclick = () => {
  if (!applySource()) return;
  $('json-input').value = '';
  $('json-error').textContent = '';
  $('json-dialog').showModal();
};
$('json-confirm').onclick = () => {
  try {
    const parsed = JSON.parse($('json-input').value);
    const single = isObject(parsed) && ['description', 'name', 'type', 'additional', 'stages', 'base_damage'].some(key => Object.hasOwn(parsed, key));
    if (single && !selectedSkill) throw Error('Add or select a skill before pasting an unkeyed skill object.');
    const data=equipmentMode()?validateEquipment(single?{[selectedSkill]:parsed}:parsed,sourceId):effectsMode()?validateEffects(single?{[selectedSkill]:parsed}:parsed):colorSkillDocument(validateDocument(single?{[selectedSkill]:parsed}:parsed),colorHTML);
    change(document => { for (const [id, entry] of Object.entries(data)) Object.defineProperty(document, id, {value: entry, writable: true, enumerable: true, configurable: true}); }, true);
    $('json-dialog').close();
    status('Pasted skills applied. Matching skill IDs were replaced. Undo is available.');
  } catch (error) { $('json-error').textContent = error.message; }
};
$('import').onclick = () => { if (applySource()) $('import-file').click(); };
$('import-file').onchange = async event => {
  const file = event.target.files[0], targetId = sourceId;
  if (!file) return;
  try {
    const data=catalogMode()?parseCurrent(await file.text()):colorSkillDocument(parseCurrent(await file.text()),colorHTML);
    if (targetId !== sourceId) { status('Import cancelled because the selected character changed.'); return; }
    change(() => { current().data = data; }, true);
    status('Character JSON imported. Undo is available.');
  } catch (error) { status(error.message, true); }
  event.target.value = '';
};
$('open-folder').onclick = async () => {
  if (!window.showDirectoryPicker) { status('Folder saving is available in Chrome or Edge on localhost or HTTPS. Copy or download JSON in this browser.'); return; }
  try {
    const chosen = await window.showDirectoryPicker({mode: 'readwrite'});
    if(chosen.name==='Characters'){
      if(catalogMode())throw Error('Choose the mlg-assets folder or the Mystical-Universe repository folder to save equipment and effects.');
      await ensureFolderPermission(chosen);directory=chosen;
      updateSaveButton();
      try{await folderStore(directory);status('Characters folder connected. To save catalogs too, choose the repository folder.');}
      catch{status('Folder connected for this visit. Browser storage could not remember it for future visits.',true);}return;
    }
    let assetsFolder,charactersFolder;
    try{
      assetsFolder=chosen.name==='mlg-assets'?chosen:await(await chosen.getDirectoryHandle('images')).getDirectoryHandle('mlg-assets');
      charactersFolder=await assetsFolder.getDirectoryHandle('Characters');
    }catch{throw Error('Choose the Mystical-Universe repository folder or its mlg-assets folder.');}
    await ensureFolderPermission(assetsFolder);
    directory=charactersFolder;effectsDirectory=assetsFolder;
    updateSaveButton();$('open-folder').textContent='Change Folder';
    try{
      await Promise.all([folderStore(directory),folderStore(effectsDirectory,'effects-folder')]);
      status('Folder connected. Save updates character skills, effects, weapons, accessories and artifacts.');
    }catch{status('Folder connected for this visit. Browser storage could not remember it for future visits.',true);}
  } catch (error) { if (error.name !== 'AbortError') status(error.message, true); }
};
$('save-file').onclick = async () => {
  if ((!local&&!canPublish) || saving || !current() || !applySource()) return;
  if(local&&!(catalogMode()?effectsDirectory:directory)){await $('open-folder').onclick();if(!(catalogMode()?effectsDirectory:directory))return;}
  const entry=current(),id=sourceId,isCatalog=catalogMode(),filename=isCatalog?catalogFile():null;
  const targetDirectory=isCatalog?effectsDirectory:directory,path=isCatalog?'/images/mlg-assets/'+filename:skillSourcePath(roster,id);
  const snapshot=JSON.stringify(entry.data);
  let text;try{text=serializeCurrent(entry.data);}catch(error){status(error.message,true);return;}
  if(snapshot===entry.saved){updateSaveButton();return;}
  saving=true;updateSaveButton();status('Saving '+path.split('/').at(-1)+'…');
  try{
    let result={published:true,source:text};
    if(local){
      await ensureFolderPermission(targetDirectory);
      if(isCatalog){const handle=await targetDirectory.getFileHandle(filename);const writer=await handle.createWritable();try{await writer.write(text);await writer.close();}catch(error){await writer.abort().catch(()=>{});throw error;}}
      else await writeCharacterFile(targetDirectory,id,text,roster);
    }else result=await submitSkillSave({path,source:text,baseSaved:entry.baseSaved,baseHash:entry.baseHash});
    const newer=completeSkillSave(entry,snapshot,result);
    if(isCatalog&&result.source){
      if(id==='effects'){effectsSource=result.source;effects=entry.data;}
      else catalogSources[id]=result.source;
    }
    if(result.baseHash)sourceHashes.set(path,result.baseHash);
    // Saving one document must not clear another document's draft after navigation.
    persistDraft(id,entry);
    if(sourceId===id){if(!newer&&!sourceDirty)$('source').value=serializeCurrent(entry.data);refreshState();status((result.message||'Saved '+path+'.')+(newer||sourceDirty?' Newer changes are still unsaved.':''));}
  }catch(error){if(sourceId===id)status('Could not save: '+error.message,true);}
  finally{saving=false;updateSaveButton();}
};
window.addEventListener('pagehide',flushDraft);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flushDraft();});
window.addEventListener('beforeunload', event => {
  flushDraft();
  if (saving || sourceDirty || advancedEffectDrafts.size || storageFailed) { event.preventDefault(); event.returnValue = ''; }
});
async function start() {
  try {
    if(!local){document.body.inert=true;try{const response=await fetch('/api/skill-edits?capabilities=1',{cache:'no-store',signal:AbortSignal.timeout(5000)});canPublish=response.ok&&(await response.json()).canPublish===true;}catch{}document.body.inert=false;if(!canPublish){for(const child of [...document.body.children])if(!child.matches('script,style,link')){child.hidden=true;child.inert=true;child.style.display='none';}const notice=el('main');notice.append(el('h1','Skill Editor'),el('p','Only Avery can edit skills. Sign in as Avery to continue.'));const link=el('a','Sign in');link.href='/webpages/account.html';notice.append(link);document.body.append(notice);return;}}
    const rememberedFolder = folderStore().catch(() => null);
    const rememberedEffects=folderStore(undefined,'effects-folder').catch(()=>null);
    const cssRequest = fetch('/assets/css/mlg.css').then(response => response.text());
    [roster,effectsSource]=await Promise.all([json('/images/mlg-assets/data-character.json'),skillSourceResponse('/images/mlg-assets/data-effects.json').then(response=>{if(!response.ok)throw Error('Could not load effects.');return response.text();})]);
    effects=validateEffects(JSON.parse(effectsSource));
    for (const [id, effect] of Object.entries(effects).sort((a, b) => String(a[1].name).localeCompare(String(b[1].name)))) {
      const option = el('option', effect.name || id);
      option.value = id;
      $('effect-select').append(option);
    }
    const css = await cssRequest;
    colorHTML = createBracketColorizer(css, effects);
    bracketNames = bracketClassMap(css, effects).names;
    const classes = bracketClassMap(css, effects).classes;
    for (const effect of Object.values(effects)) if (effect.class) classes.add(effect.class);
    classes.delete('undim');
    // Empowered is pinned near the top of the style picker.
    classes.delete('empowered');
    for (const name of [...classes].sort()) {
      const option = el('option', name);
      option.value = name;
      $('text-class').append(option);
    }
    directory = local?await rememberedFolder:null;effectsDirectory=local?await rememberedEffects:null;
    if(!local){$('open-folder').hidden=true;$('save-file').textContent='Save';}
    renderCharacters();
    const requested = new URLSearchParams(location.search).get('char') || 'c1';
    await selectCharacter(requested==='effects'||equipmentEditors[requested]?requested:Object.hasOwn(roster,requested)?requested:'c1');
    const requestedSkill=new URLSearchParams(location.search).get('skill');
    if(requestedSkill&&current()?.data[requestedSkill]){selectedSkill=requestedSkill;$('skill-select').value=requestedSkill;refreshState();$('skill-fields').querySelector('[data-skill-id="'+CSS.escape(requestedSkill)+'"]')?.scrollIntoView({block:'start'});}

  } catch (error) { status(error.message, true); }
}
start();

// Shared menu behavior avoids repeated dismissal handlers on every paragraph.
document.addEventListener('toggle',event=>{
 const menu=event.target;
 if(!menu.matches?.('.action-menu')||!menu.open)return;
 document.querySelectorAll('.action-menu[open]').forEach(other=>{if(other!==menu)other.open=false;});
},true);
document.addEventListener('click',event=>{
 document.querySelectorAll('.action-menu[open]').forEach(menu=>{if(!menu.contains(event.target)||event.target.closest('button'))menu.open=false;});
});
const header=document.querySelector('.document-toolbar-host');
new ResizeObserver(()=>document.documentElement.style.setProperty('--header-height',header.offsetHeight+'px')).observe(header);

function settlePreviewAnchor(){
 const anchor=pendingPreviewAnchor;
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(!anchor||pendingPreviewAnchor!==anchor||document.body.dataset.mobileView!=='preview')return;
  scrollDocumentAnchor('preview',anchor,anchor.behavior||'instant');
  const iframe=$('preview');
  if(iframe.getBoundingClientRect().height>=(iframe.contentDocument?.body.getBoundingClientRect().height||Infinity)-2)pendingPreviewAnchor=null;
 }));
}
function documentAnchor(mode,preferFocus=true){
 const iframe=$('preview'),doc=mode==='preview'?iframe.contentDocument:document;
 if(!doc)return previewFocus.skill?previewFocus:{skill:selectedSkill,star:null};
 if(mode==='preview'&&preferFocus){
  const active=doc.querySelector('[data-preview-active]');
  if(active){const target=active.dataset.previewStar?[...active.querySelectorAll('[data-star-level]')].find(node=>node.dataset.starLevel===active.dataset.previewStar)||active:active;const rect=target.getBoundingClientRect(),offset=iframe.getBoundingClientRect().top;if(rect.top+offset<innerHeight&&rect.bottom+offset>document.querySelector('.document-toolbar-host').getBoundingClientRect().bottom)return {skill:active.dataset.skill,star:active.dataset.previewStar||null};}
 }
 const selector=mode==='preview'?'.preview-skill-section,.preview-skill-section [data-star-level]':'.skill-document-section,.skill-document-section [data-star-level]';
 const offset=mode==='preview'?iframe.getBoundingClientRect().top:0;
 const top=document.querySelector('.document-toolbar-host').getBoundingClientRect().bottom+12;
 const nodes=[...doc.querySelectorAll(selector)].filter(node=>node.getClientRects().length);
 const focused=nodes.find(node=>(mode==='preview'?node.dataset.skill:node.dataset.skillId)===previewFocus.skill);
 const focusTarget=focused&&previewFocus.star!==null?[...focused.querySelectorAll('[data-star-level]')].find(node=>node.dataset.starLevel===String(previewFocus.star))||focused:focused;
 if(preferFocus&&focusTarget){const rect=focusTarget.getBoundingClientRect();if(rect.top+offset<innerHeight&&rect.bottom+offset>top)return {...previewFocus};}
 const target=nodes.filter(node=>node.getBoundingClientRect().top+offset<=top).at(-1)||nodes[0];
 const section=target?.closest(mode==='preview'?'[data-skill]':'[data-skill-id]');
 return section?{skill:mode==='preview'?section.dataset.skill:section.dataset.skillId,star:target.dataset.starLevel??null}:{skill:selectedSkill,star:null};
}
function scrollDocumentAnchor(mode,anchor,behavior='instant'){
 const iframe=$('preview'),doc=mode==='preview'?iframe.contentDocument:document;
 const section=[...doc.querySelectorAll(mode==='preview'?'[data-skill]':'[data-skill-id]')].find(node=>(mode==='preview'?node.dataset.skill:node.dataset.skillId)===anchor.skill);
 if(!section)return;
 const target=anchor.star!==null?[...section.querySelectorAll('[data-star-level]')].find(node=>node.dataset.starLevel===String(anchor.star))||section:section;
 if(target.tagName==='DETAILS')target.open=true;
 const offset=mode==='preview'?iframe.getBoundingClientRect().top+iframe.contentWindow.scrollY:0;
 const toolbar=document.querySelector('.document-toolbar-host').getBoundingClientRect().height;
 window.scrollTo({top:Math.max(0,window.scrollY+offset+target.getBoundingClientRect().top-toolbar-12),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':behavior});
}
function setMobileView(mode){
 if(mode==='preview'&&!applySource())return;
 const previous=document.body.dataset.mobileView||'editing';
 const anchor=previous==='preview'&&previewFocus.skill?{...previewFocus}:documentAnchor(previous);previewFocus=anchor;if(anchor.skill)selectedSkill=anchor.skill;
 $('document-mode-toggle').title=(current()?.data[anchor.skill]?.name||'Star Levels')+(anchor.star&&anchor.star!=='base'?' · Star Level '+anchor.star:'');
 document.body.dataset.mobileView=mode;
 $('document-mode-toggle').textContent=mode==='preview'?'Editing':'Preview';
 $('document-mode-toggle').setAttribute('aria-label',mode==='preview'?'Switch to Editing':'Switch to Preview');
 if(mode==='preview'){pendingPreviewAnchor=anchor;sendPreview();}
 else requestAnimationFrame(()=>scrollDocumentAnchor('editing',anchor));
}
$('document-mode-toggle').onclick=()=>setMobileView(document.body.dataset.mobileView==='preview'?'editing':'preview');
document.querySelector('.app-header a[href="#live-preview"]').addEventListener('click',event=>{if(matchMedia('(max-width:700px)').matches){event.preventDefault();setMobileView('preview');}});
document.querySelector('.preview-return').addEventListener('click',event=>{if(matchMedia('(max-width:700px)').matches){event.preventDefault();setMobileView('editing');}});

// Track intentional browsing, without treating layout changes or toolbar focus
// as a request to abandon the current document section.
let browsingUntil=0,browsingFrame=0;
for(const type of ['wheel','touchmove'])window.addEventListener(type,()=>{browsingUntil=performance.now()+800;},{passive:true});
window.addEventListener('scroll',()=>{
 if(performance.now()>browsingUntil||browsingFrame||pendingPreviewAnchor||!matchMedia('(max-width:700px)').matches)return;
 browsingFrame=requestAnimationFrame(()=>{browsingFrame=0;previewFocus=documentAnchor(document.body.dataset.mobileView||'editing',false);});
},{passive:true});

$('editor-to-top').onclick=()=>{
 if(document.body.dataset.mobileView==='preview')setMobileView('editing');
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  $('source').scrollTop=0;
  const toolbar=document.querySelector('.document-toolbar-host').getBoundingClientRect().height;
  const top=$('workspace').getBoundingClientRect().top+window.scrollY-toolbar-12;
  window.scrollTo({top:Math.max(0,top),behavior:'instant'});
  $('skill-select').focus({preventScroll:true});
 }));
};
