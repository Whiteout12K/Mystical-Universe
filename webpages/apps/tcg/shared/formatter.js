import {glossaryEntry} from './effect-glossary.js';
import {effectReference,bracketEffectFragment,effectNameCase} from './effect-references.js';
import {identityFor,identityRanges} from './identity-tags.js';
import {subElements} from './advanced-elements.js';
import {statusIds,statusCodex,statusIdFromName} from './status-codex.js';
import {findReaction} from './reaction-index.js';
import {elements} from './elements.js';
/* Master card text formatter — shared by printed cards and Card Details.
 * Plain rules: {tag:'On Summon', text:'Gain +3 ATK and 1 [Light] mana.'}
 * Authored HTML: <b>bold</b>, <b class="box box1">On Summon</b>,
 * <b class="card-hp">+4 HP</b>, <span class="flavor">Quote</span>.
 * Only explicitly authored trigger boxes are shown for archive text.
 * Change typography/colors once in formatter.css for every card surface.
 */
import {triggerLabel,ruleHeading,cardAbilities,abilityText} from './abilities.js';
const affinities=new Set(elements);
const statusNames={has:id=>statusIds.includes(id)};
const affinityClass=value=>affinities.has(value.toLowerCase())?'tcg-affinity-'+value.toLowerCase():statusNames.has(value.toLowerCase())?'tcg-status-'+value.toLowerCase():value;
const statClasses={hp:'hp',health:'hp',atk:'atk',attack:'atk',def:'def',defense:'def',int:'int',intelligence:'int',dp:'dp','district points':'dp'};
const number='(?:[+−±–—-]\\s*)?\\d+(?:\\.\\d+)?%?';
const stat='\\b(?:HP|ATK|DEF|INT|DP|Attack|Defense|Health|Intelligence|District Points)\\b';
const bracket='\\[[^\\[\\]\\r\\n]+\\]';
const affinity='\\b(?:Colorless|Light|Shadow|Fire|Water|Wind|Earth)(?:[ \\t]+Damage)?\\b';
const status='\\bShield\\b';
const unit='(?:'+bracket+'|'+status+'|'+stat+'|'+affinity+')';
const prefixUnit='(?:'+[status,stat,affinity].map(term=>term.replace(/^\\b/,'')).join('|')+'|'+bracket+')';
const suffixUnit='(?:\\b(?:HP|ATK|DEF|INT|DP)|'+[affinity,status].map(term=>term.replace(/\\b$/,'')).join('|')+'|'+bracket+')';
const valuePrefix=new RegExp('^'+number+'[ \\t]*(?:or[ \\t]+(?:more|less|higher|lower)[ \\t]+)?','i');
const valueSuffix=new RegExp('[ \\t]*(?::|=|of)?[ \\t]*'+number+'$','i');
const terms=new RegExp('(?<![\\w.])'+number+'[ \\t]*(?:or[ \\t]+(?:more|less|higher|lower)[ \\t]+)?'+prefixUnit+'|'+suffixUnit+'[ \\t]*(?::|=|of)?[ \\t]*'+number+'|'+stat+'[ \\t]+(?::|=|of)?[ \\t]*'+number+'|'+unit+'|\\b(?:Skills?|Artifacts?|Weapons?|Leaders?|Characters?|Locations?|Districts?|Equipment|Spells?|Constructs?|Minions?|Mages?|Sages?|Rest|Resting)\\b','gi');
const make=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;};
export const authoredCard=d=>d.print||null;
// [Effect Names] read in Title Case and stat words (atk, def, int, hp, dp) in capitals.
export const titleCaseBrackets=text=>String(text).replace(/\[([^\[\]\r\n]+)\]/g,(_,value)=>'['+effectNameCase(value)+']').replace(/(?<![\w'’-])(atk|def|int|hp|dp)(?![\w'’-])/gi,word=>word.toUpperCase());
// Formatting the same text always gives the same nodes, so each distinct text is formatted once
// per card library and copied after that (this is most of the cost of redrawing a board).
// clearFormatCache() runs when the card library or effect definitions change (each new match).
const formatCache=new Map();
export function clearFormatCache(){formatCache.clear();}
export function formatText(parent,text){
 parent.classList.add('tcg-formatted');
 const key=String(text),cacheable=!parent.firstChild&&key.length<4000,cached=cacheable&&formatCache.get(key);
 if(cached){for(const child of cached)parent.append(child.cloneNode(true));return;}
 if(/<\/?(?:b|strong|i|em|span|br)\b/i.test(key))rich(parent,key);
 else{parent.append(document.createTextNode(titleCaseBrackets(text)));formatTerms(parent);markNumbers(parent);}
 if(cacheable){if(formatCache.size>4000)formatCache.clear();formatCache.set(key,[...parent.childNodes].map(child=>child.cloneNode(true)));}
}

// Match across inline emphasis too: <b>+3</b> ATK and HP <i>24</i> share colors.
// Wrap only text fragments so authored emphasis, trigger boxes and controls survive.
export function formatTerms(parent){
 const nodes=[];let text='';
 const collect=element=>{for(const child of element.childNodes){
  if(child.nodeType===Node.TEXT_NODE){nodes.push({node:child,start:text.length,end:text.length+child.textContent.length});text+=child.textContent;}
  else if(child.nodeType===Node.ELEMENT_NODE){
   if(child.matches('.tcg-term,.tcg-number,.tcg-identity-species,.tcg-identity-affiliation,.tcg-log-card,.tcg-player-name,.box1,.box2,.box3,.flavor,[class*="species-"],button,select,script,style')){text+='\n';continue;}
   if(child.matches('br,p,div,li'))text+='\n';collect(child);if(child.matches('p,div,li'))text+='\n';
  }
 }};collect(parent);
 const protectedRanges=identityRanges(text),matches=[...protectedRanges];
 for(const match of text.matchAll(terms)){
  if(protectedRanges.some(r=>r.start<match.index+match[0].length&&r.end>match.index))continue;
  const value=match[0],reference=effectReference(value),bracketed=value.match(/\[([^\]]+)\]/),label=value.replace(valuePrefix,'').replace(valueSuffix,'').trim(),key=label.toLowerCase(),element=key.replace(/\s+damage$/,'');let cls='tcg-value',color='';
  if(bracketed){const name=bracketed[1].trim().toLowerCase(),statusId=statusIdFromName(name),slug=name.replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');color=statusId&&statusCodex[statusId]?.color||'';cls=subElements[name.replace(/ /g,'-')]?'tcg-effect-'+name.replace(/ /g,'-'):affinities.has(name.split(' ')[0])?affinityClass(name.split(' ')[0]):statusId?affinityClass(statusId)+(!['burn','frozen','marked','charged','electrocute'].includes(statusId)?' tcg-status-'+(statusCodex[statusId].kind==='buff'?'beneficial':statusCodex[statusId].kind==='neutral'?'marker':'harmful'):''):findReaction(name)?'tcg-effect tcg-reaction-term tcg-reaction-'+findReaction(name).element:'tcg-effect'+(slug?' tcg-effect-'+slug:'');}
  else if(statClasses[key]){if(label.length>3&&!/\d/.test(value)&&label[0]!==label[0].toUpperCase())continue;cls='card-'+statClasses[key];}
  else if(affinities.has(element))cls=affinityClass(element);
  else if(statusNames.has(key)||key==='shield')cls=statusNames.has(key)?affinityClass(key):'tcg-effect tcg-effect-'+key;
  matches.push({start:match.index,end:match.index+value.length,cls,color,effectName:reference?.entry.name||(bracketed?glossaryEntry(bracketed[1])?.name||findReaction(bracketed[1])?.name:null),effect:reference?{...reference,start:match.index+reference.start,end:match.index+reference.end}:null});
 }
 matches.sort((a,b)=>a.start-b.start);
 let first=0;
 for(const {node,start,end}of nodes){
  while(first<matches.length&&matches[first].end<=start)first++;
  if(!matches[first]||matches[first].start>=end)continue;
  const fragment=document.createDocumentFragment();let offset=0;
  for(let i=first;i<matches.length&&matches[i].start<end;i++){
   const match=matches[i],from=Math.max(start,match.start)-start,to=Math.min(end,match.end)-start;
   const term=make('span','tcg-term '+match.cls,bracketEffectFragment(node.textContent.slice(from,to),start+from,match.effect));if(match.effectName)term.dataset.effectName=match.effectName;if(match.color){term.style.setProperty('color',match.color,'important');term.style.setProperty('-webkit-text-fill-color',match.color,'important');term.classList.add('tcg-custom-color');}fragment.append(document.createTextNode(node.textContent.slice(offset,from)),term);offset=to;
  }
  fragment.append(document.createTextNode(node.textContent.slice(offset)));node.replaceWith(fragment);
 }
}

// Render authored emphasis and species tags without accepting active HTML.
export function rich(parent,html,{numbers=true,terms=numbers}={}){parent.classList.add('tcg-formatted');const template=document.createElement('template');template.innerHTML=html;
 for(const element of [...template.content.querySelectorAll('*')]){
  if(['SCRIPT','STYLE','IFRAME','OBJECT','IMG'].includes(element.tagName)){element.remove();continue;}
  if(!['B','STRONG','I','EM','SPAN','BR'].includes(element.tagName)){element.replaceWith(...element.childNodes);continue;}
  const classes=element.getAttribute('class')||'';for(const attr of [...element.attributes])element.removeAttribute(attr.name);
  if(classes)element.className=classes.trim().split(/[;\s]+/).filter(Boolean).map(affinityClass).join(' ');
 }
 for(const badge of template.content.querySelectorAll('.box1,.box2,.box3')){
  const label=badge.textContent.trim().toLowerCase();
  if(label==='activated effect')badge.remove();
  else if(label==='on attack')badge.replaceWith(document.createTextNode(ruleHeading('On Attack',badge.nextSibling?.textContent||'')));
  else if(label==='while resting'){const following=badge.nextSibling?.textContent||'';badge.replaceWith(document.createTextNode(/^(?:\s*)(?:while|when)\b.{0,30}\bresting\b/i.test(following)?'':'While resting, '));}
 }
 const walker=document.createTreeWalker(template.content,NodeFilter.SHOW_TEXT);while(walker.nextNode())walker.currentNode.textContent=titleCaseBrackets(walker.currentNode.textContent);parent.append(template.content);if(terms)formatTerms(parent);if(numbers)markNumbers(parent);
}
export function appendCardRules(parent,d){
 parent.classList.add('tcg-formatted');const slots=new Map();
 const authored=d.useAuthoredRules?authoredCard(d):null;
 if(authored?.additional){for(const row of authored.additional){const line=make('div','additional');rich(line,row.text||'');const flavor=[...line.querySelectorAll('.flavor')];if(flavor.length&&line.textContent.trim()===flavor.map(n=>n.textContent).join('').trim())line.classList.add('tcg-splash');if(row.style?.paddingTop!==undefined)line.style.paddingTop=Math.max(0,Math.min(40,Number(row.style.paddingTop)||0))+'px';parent.append(line);if(row.abilityId)slots.set(row.abilityId,line);for(const id of row.abilityIds||[])slots.set(id,line);
   for(const ability of cardAbilities(d)){const explicit=row.abilityId===ability.id||row.abilityIds?.includes(ability.id),trigger=[...line.querySelectorAll('.box1,.box2,.box3')].some(tag=>tag.textContent.trim().toLowerCase()===triggerLabel(ability.trigger).toLowerCase());
    if(!slots.has(ability.id)&&(explicit||trigger||ability.exhaust&&/\brest\b/i.test(line.textContent)))slots.set(ability.id,line);
   }
   const attackTag=[...line.querySelectorAll('.box1,.box2,.box3')].some(tag=>tag.textContent.trim().toLowerCase()==='attack');
   if(attackTag){if(!slots.has('@attack'))slots.set('@attack',line);for(const attack of d.attacks||[])if(!slots.has('@printed-'+attack.id)&&((d.attacks||[]).length===1||line.textContent.toLowerCase().includes(attack.name.toLowerCase())))slots.set('@printed-'+attack.id,line);}
  }return slots;}
 for(const rule of d.rules||[{text:d.text}]){if((d.abilities||[]).some(a=>a.elementReaction&&a.id===rule.abilityId))continue;const line=make('div','additional');if(rule.tag&&rule.label!==false){const heading=ruleHeading(rule.tag,rule.text);if(heading.startsWith('<b'))line.append(make('b','box box1',triggerLabel(rule.tag)),document.createTextNode(' '));else if(heading)line.append(document.createTextNode(heading));}formatText(line,rule.text);parent.append(line);if(rule.abilityId)slots.set(rule.abilityId,line);if(rule.tag?.toLowerCase()==='attack')slots.set('@attack',line);}
 if(d.flavor)parent.append(make('div','additional flavor tcg-splash',d.flavor));

 return slots;
}
export function appendIdentity(parent,d){
 parent.classList.add('tcg-formatted');
 if(d.type!=='character'){const authored=authoredCard(d);if(authored?.subtype)rich(parent,authored.subtype,{numbers:false});else parent.textContent=d.subtype||({location:'Location',district:'District',skill:'Skill'})[d.type]||'';return;}
 const identity=identityFor(d);
 for(const [kind,names]of [['species',identity.species],['affiliation',identity.affiliations]])for(const name of names){if(parent.childNodes.length)parent.append(document.createTextNode(' / '));parent.append(make('span',kind==='species'?'box tcg-identity-species species-'+name.toLowerCase().replace(/[^a-z0-9]+/g,''):'tcg-identity-affiliation',name));}
}

// Mark only the numeric portion, preserving semantic colors on HP/ATK/affinities.
export function markNumbers(parent){
 const walker=document.createTreeWalker(parent,NodeFilter.SHOW_TEXT),nodes=[];
 while(walker.nextNode()){const n=walker.currentNode;if(!n.parentElement?.closest('.tcg-number,.tcg-identity-species,.tcg-identity-affiliation,.tcg-log-card,.tcg-player-name,[class*="species-"]'))nodes.push(n);}
 for(const n of nodes){const text=n.textContent,pattern=/(?:[+−±–—-]\s*)?\d+(?:\.\d+)?%?/g;let last=0,found=false;const fragment=document.createDocumentFragment();
  for(const match of text.matchAll(pattern)){found=true;fragment.append(document.createTextNode(text.slice(last,match.index)),make('span','tcg-number',match[0]));last=match.index+match[0].length;}
  if(found){fragment.append(document.createTextNode(text.slice(last)));n.replaceWith(fragment);}
 }
}

// Format help and interface prose without replacing links or interactive controls.
export function formatParagraphs(root){
 for(const parent of root.querySelectorAll(':is(p,li,dt,dd):not(.tcg-formatted)')){parent.classList.add('tcg-formatted');formatTerms(parent);markNumbers(parent);}
}

// Reactions never print on card faces; facedown constructs list them in their expanded view,
// using the reaction's explanation when one is written, otherwise its generated rules.
export function appendReactionRules(parent,d){
 for(const a of (d.abilities||[]).filter(a=>a.elementReaction)){
  const line=make('div','additional');line.append(make('b','box box1','Reaction'),document.createTextNode(' '));
  const body=document.createElement('span');const description=a.elementReaction.description?.trim();formatText(body,description||abilityText(a));line.append(body);parent.append(line);
 }
}
