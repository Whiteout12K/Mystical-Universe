import {createCodexRenderer} from './codex-renderer.js';
import {el,json,normalize,status,flagsReady} from './core.js';
import {categories,equipmentAnchor,catalogueSearchText,effectDescriptions} from './equipment-catalog.js';
const host=document.getElementById('ml-game-codex');
const names={effects:'Effects',weapons:'Weapons',accessories:'Accessories',artifacts:'Artifact sets'};
if(host)await start();
async function start(){
 try{
 const [effects,weapons,accessories,artifacts,rules,flags]=await Promise.all([
  json('/images/mlg-assets/data-effects.json'),json('/images/mlg-assets/data-weapon.json'),json('/images/mlg-assets/data-accessory.json'),json('/images/mlg-assets/data-artifact.json'),json('/images/mlg-assets/equipment-rules.json'),flagsReady]);
 const catalogs={effects,weapons,accessories,artifacts};
 const {effectCard,gearCard}=createCodexRenderer(effects);
 let category=flags.effectsGlossary===false?'weapons':'effects';
 const requested=new URLSearchParams(location.search).get('category');if(categories.includes(requested))category=requested;if(category==='effects'&&flags.effectsGlossary===false)category='weapons';
 const tabs=el('nav',{class:'codex-tabs','aria-label':'Codex sections'});
 for(const key of categories){const button=el('button',{type:'button','data-category':key,'aria-pressed':String(key===category)},names[key]);if(key==='effects'&&flags.effectsGlossary===false)button.disabled=true;button.append(el('span',{class:'codex-tab-count'},String(Object.keys(catalogs[key]).length)));tabs.append(button);}
 const controls=el('div',{class:'codex-controls'}),input=el('input',{type:'search',id:'codex-search',placeholder:'Search names, stats, bonuses, or descriptions…'}),type=el('select',{id:'codex-type'}),rarity=el('select',{id:'codex-rarity'});
 for(const [control,label]of [[input,'Search this section'],[type,'Type'],[rarity,'Rarity']]){const wrap=el('div');wrap.append(el('label',{for:control.id},label),control);controls.append(wrap);}
 const message=el('p',{role:'status',class:'ml-muted codex-results'}),ruleHost=el('div',{class:'codex-rule-host'}),grid=el('div',{class:'ml-effect-grid codex-grid'});
 host.replaceChildren(tabs,controls,message,ruleHost,grid);
 function rulesPanel(){ruleHost.replaceChildren();if(category==='effects')return;const record=rules[category];if(!record)return;const details=el('details',{class:'codex-rules'});details.append(el('summary',{},record.title));const body=el('div',{class:'codex-rule-body'});let list=null;for(const paragraph of record.paragraphs){if(paragraph.startsWith('* ')){if(!list){list=el('ul');body.append(list);}list.append(el('li',{},paragraph.slice(2)));}else{list=null;body.append(el('p',{},paragraph));}}details.append(body);ruleHost.append(details);}
 function filters(){const values=category==='effects'?Object.values(effects).map(e=>e.type):category==='weapons'?Object.values(weapons).map(e=>e.weapon_type):[];type.replaceChildren(el('option',{value:''},'All types'));for(const value of [...new Set(values.filter(Boolean))].sort())type.append(el('option',{value},value));type.parentElement.hidden=!values.length;rarity.replaceChildren(el('option',{value:''},'All rarities'));for(const value of ['SSR','SR','R','UR','LR'])if(Object.values(catalogs[category]).some(e=>(e.rarities||[e.rarity]).includes(value)))rarity.append(el('option',{value},value));rarity.parentElement.hidden=category==='effects';}
 function render(){grid.replaceChildren();const query=normalize(input.value);let count=0;for(const [id,item]of Object.entries(catalogs[category]).sort(([aKey,a],[bKey,b])=>category==='effects'?a.name.localeCompare(b.name):Number(b.artifact_id??b.id??bKey.replace(/\D/g,''))-Number(a.artifact_id??a.id??aKey.replace(/\D/g,'')))){const description=category==='effects'?effectDescriptions(item).join(' '):catalogueSearchText(item,effects);const itemType=category==='effects'?item.type:item.weapon_type;if(type.value&&itemType!==type.value||rarity.value&&!(item.rarities||[item.rarity]).includes(rarity.value)||!normalize(item.name+' '+id+' '+description).includes(query))continue;grid.append(category==='effects'?effectCard(id,item):gearCard(id,item,category));count++;}const unit={effects:count===1?'effect':'effects',weapons:count===1?'weapon':'weapons',accessories:count===1?'accessory':'accessories',artifacts:count===1?'artifact set':'artifact sets'}[category];message.textContent=count+' '+unit+(count?'':' — try a different search');}
 function switchCategory(next,{clear=true}={}){if(next==='effects'&&flags.effectsGlossary===false)return;category=next;controls.dataset.category=next;grid.dataset.category=next;if(clear)input.value='';tabs.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.category===category)));filters();rulesPanel();render();}
 function revealHash(){let id;try{id=decodeURIComponent(location.hash.slice(1));}catch{return;}if(!id)return;let targetCategory=effects[id]?'effects':null;for(const key of categories.slice(1))if(Object.keys(catalogs[key]).some(k=>equipmentAnchor(key,k)===id))targetCategory=key;if(!targetCategory)return;switchCategory(targetCategory);requestAnimationFrame(()=>document.getElementById(id)?.scrollIntoView({block:'start'}));}
 tabs.addEventListener('click',event=>{const button=event.target.closest('[data-category]');if(!button||button.disabled)return;switchCategory(button.dataset.category);history.replaceState(null,'',location.pathname+'?category='+category);});
 for(const control of [input,type,rarity])control.addEventListener(control===input?'input':'change',render);window.addEventListener('hashchange',revealHash);switchCategory(category);if(location.hash)requestAnimationFrame(revealHash);
 }catch(error){console.error(error);status(host,'The codex could not load. Refresh to try again.');}
}
