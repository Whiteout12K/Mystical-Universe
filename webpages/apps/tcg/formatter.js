/* Master card text formatter — shared by printed cards and Card Details.
 * Plain rules: {tag:'On Summon', text:'Gain +3 ATK and 1 [Light] mana.'}
 * Authored HTML: <b>bold</b>, <b class="box box1">On Summon</b>,
 * <b class="card-hp">+4 HP</b>, <span class="flavor">Quote</span>.
 * Only explicitly authored trigger boxes are shown for archive text.
 * Change typography/colors once in formatter.css for every card surface.
 */
import {triggerLabel,cardAbilities} from './abilities.js';
let roster={};
try{const response=await fetch('/images/mlg-assets/data-character.json');if(response.ok)roster=await response.json();}catch{/* Authored card subtypes still render without the roster. */}
const affinities=new Set(['colorless','light','shadow','fire','water','wind','earth']);
const affinityClass=value=>affinities.has(value.toLowerCase())?'tcg-affinity-'+value.toLowerCase():value;
const make=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;};
export const authoredCard=d=>d.print||null;
export function formatText(parent,text){
 parent.classList.add('tcg-formatted');
 if(/<\/?(?:b|strong|i|em|span|br)\b/i.test(String(text))){rich(parent,String(text));return;}
 const pattern=/(\[(?:colorless|light|shadow|fire|water|wind|earth)\]|[+-]?\d+(?:\s+(?:ATK|DEF|HP|INT|DP))?|\b(?:Skill|Artifact|Weapon|Leader|Rest|Resting)\b)/gi;let last=0;
 for(const m of String(text).matchAll(pattern)){parent.append(document.createTextNode(text.slice(last,m.index)));const term=m[0],affinity=term.match(/^\[(\w+)\]$/)?.[1],stat=term.match(/(ATK|DEF|HP|INT|DP)/i)?.[1]?.toLowerCase();parent.append(make('b',affinity?'tcg-affinity-'+affinity.toLowerCase():stat?'card-'+stat:'tcg-value',term));last=m.index+term.length;}parent.append(document.createTextNode(text.slice(last)));markNumbers(parent);
}

// Render authored emphasis and species tags without accepting active HTML.
export function rich(parent,html,{numbers=true}={}){parent.classList.add('tcg-formatted');const template=document.createElement('template');template.innerHTML=html;
 for(const element of [...template.content.querySelectorAll('*')]){
  if(['SCRIPT','STYLE','IFRAME','OBJECT','IMG'].includes(element.tagName)){element.remove();continue;}
  if(!['B','STRONG','I','EM','SPAN','BR'].includes(element.tagName)){element.replaceWith(...element.childNodes);continue;}
  const classes=element.getAttribute('class')||'';for(const attr of [...element.attributes])element.removeAttribute(attr.name);
  if(classes)element.className=classes.trim().split(/[;\s]+/).filter(Boolean).map(affinityClass).join(' ');
 }parent.append(template.content);if(numbers)markNumbers(parent);
}
export function appendCardRules(parent,d){
 parent.classList.add('tcg-formatted');const slots=new Map();
 const authored=d.useAuthoredRules?authoredCard(d):null;
 if(authored?.additional){for(const row of authored.additional){const line=make('div','additional');rich(line,row.text||'');if(row.style?.paddingTop!==undefined)line.style.paddingTop=Math.max(0,Math.min(40,Number(row.style.paddingTop)||0))+'px';parent.append(line);
   for(const ability of cardAbilities(d)){const explicit=row.abilityId===ability.id||row.abilityIds?.includes(ability.id),trigger=[...line.querySelectorAll('.box1,.box2,.box3')].some(tag=>tag.textContent.trim().toLowerCase()===triggerLabel(ability.trigger).toLowerCase());
    if(!slots.has(ability.id)&&(explicit||trigger||ability.exhaust&&/\brest\b/i.test(line.textContent)))slots.set(ability.id,line);
   }
  }return slots;}
 for(const rule of d.rules||[{text:d.text}]){const line=make('div','additional');if(rule.tag&&rule.label!==false)line.append(make('b','box box1',triggerLabel(rule.tag)),document.createTextNode(' '));formatText(line,rule.text);parent.append(line);if(rule.abilityId)slots.set(rule.abilityId,line);if(rule.tag?.toLowerCase()==='attack')slots.set('@attack',line);}
 if(d.flavor)parent.append(make('div','additional flavor',d.flavor));
 return slots;
}
export function appendIdentity(parent,d){
 parent.classList.add('tcg-formatted');
 const authored=authoredCard(d);
 if(authored?.subtype){rich(parent,authored.subtype,{numbers:false});return;}
 if(d.type!=='character'){parent.textContent=d.subtype||({location:'Location',district:'District',skill:'Skill'})[d.type]||'';return;}
 const ids={avery:'c1',kaden:'c2',ted:'c3',river:'c5',kiara:'c10',pyrus:'c7',lucy:'c15',amos:'c16',atlas:'c6',charlotte:'c8'};
 const person=roster[ids[d.id]]||Object.values(roster).find(c=>c.name===d.name||c.nickname===d.name.split(' ')[0])||{};
 const species=Array.isArray(person.species)?person.species:[],affiliations=Array.isArray(person.affiliation)?person.affiliation:[];
 for(const [index,name]of [...species,...affiliations].entries()){if(index)parent.append(document.createTextNode(' / '));if(index<species.length)parent.append(make('span','box species-'+name.toLowerCase().replace(/[^a-z0-9]+/g,''),name));else parent.append(document.createTextNode(name));}
}

// Mark only the numeric portion, preserving semantic colors on HP/ATK/affinities.
export function markNumbers(parent){
 const walker=document.createTreeWalker(parent,NodeFilter.SHOW_TEXT),nodes=[];
 while(walker.nextNode()){const n=walker.currentNode;if(!n.parentElement?.closest('.tcg-number'))nodes.push(n);}
 for(const n of nodes){const text=n.textContent,pattern=/[+−-]?\d+(?:\.\d+)?%?/g;let last=0,found=false;const fragment=document.createDocumentFragment();
  for(const match of text.matchAll(pattern)){found=true;fragment.append(document.createTextNode(text.slice(last,match.index)),make('span','tcg-number',match[0]));last=match.index+match[0].length;}
  if(found){fragment.append(document.createTextNode(text.slice(last)));n.replaceWith(fragment);}
 }
}
