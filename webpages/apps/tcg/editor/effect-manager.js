import {formatText} from '../shared/formatter.js';
import {el,button} from './fields.js';
import {statusCodex,builtinStatuses} from '../shared/status-codex.js';
import {glossaryEntry} from '../shared/effect-glossary.js';
import {validateEffectCustomization} from '../shared/effect-customization.js';
import {abilitySequenceText} from '../shared/abilities.js';
import {effectDefinitions} from '../shared/effects.js';
const explanation=text=>{const p=el('p','editor-note');formatText(p,text);return p;};
const extras=['Element Resistance','Element Boost','Weakened','Vulnerable','Grounded','Regrowth','Bastion','True Light','Lightning','Glass','Ice','Plant'];
const field=(host,label,value,multi=false)=>{const wrap=el('label','editor-field'),control=el(multi?'textarea':'input');wrap.append(el('span','',label),control);control.value=value||'';if(multi)control.rows=4;host.append(wrap);return control;};
export function openEffectManager({database,changed,openAbility}){
 const dialog=el('dialog','editor-modal editor-effect-manager'),heading=el('div','editor-effect-manager-heading'),tabs=el('div','editor-row-actions'),body=el('div'),search=el('input'),notice=el('p','editor-status');
 search.type='search';search.placeholder='Search effects, descriptions or cards…';search.setAttribute('aria-label','Search All Effects');notice.setAttribute('role','status');
 heading.append(el('h2','','Effects & Abilities'),button('Close',()=>dialog.close()));dialog.append(heading,tabs,search,notice,body);let tab='named';
 const announce=text=>notice.textContent=text;
 function save(edit){try{const next=structuredClone(database());edit(next);validateEffectCustomization(next,builtinStatuses);Object.assign(database(),{statusDefinitions:next.statusDefinitions,effectDescriptions:next.effectDescriptions});changed();announce('Updated in your draft. Use Save Changes to save the library.');paint();}catch(error){announce(error.message);}}
 function namedForm(id){
  body.replaceChildren();const isNew=!id,existing=id?statusCodex[id]:null,data=structuredClone(existing||{name:'',description:'',kind:'buff',stats:{atk:1}}),form=el('section','editor-link');
  form.append(el('h3','',isNew?'New Named Effect':'['+data.name+']'));
  const name=field(form,'Name',data.name),description=field(form,'Description',data.description,true),kind=el('select');kind.setAttribute('aria-label','Effect Category');for(const value of ['buff','debuff']){const o=el('option','',value==='buff'?'Buff':'Debuff');o.value=value;kind.append(o);}kind.value=data.kind;form.append(kind);
  const stats=el('div','editor-effect-stat-grid'),inputs={};for(const key of ['atk','def','int','hp']){const input=field(stats,key.toUpperCase()+' per stack',data.stats?.[key]??0);input.type='number';input.min=key==='hp'?'0':'-99';input.max='99';inputs[key]=input;}form.append(stats,el('p','editor-note',builtinStatuses[id]?'Built-in triggers and special rules stay unchanged. Stat values above change its per-stack bonuses; keep the description accurate.':'New named effects apply these stat changes per stack. Set amount and Turns when adding the effect to a card. For damage, draw or other actions, use Card Abilities.'));
  form.append(button('Apply Effect',()=>{const slug=id||name.value.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');if(isNew&&statusCodex[slug])return announce('That effect already exists. Choose a different name.');save(db=>{db.statusDefinitions??={};db.statusDefinitions[slug]={name:name.value.trim(),description:description.value.trim(),kind:kind.value,stats:Object.fromEntries(Object.entries(inputs).map(([key,input])=>[key,Number(input.value)]).filter(([,n])=>n))};});},'editor-primary'),button('Back to Effects',paint));body.append(form);
 }
 function descriptionForm(name){const entry=glossaryEntry(name);body.replaceChildren();const form=el('section','editor-link');form.append(el('h3','','['+entry.name+']'));const input=field(form,'Explanation',entry.description,true);form.append(el('p','editor-note','This edits the shared explanation. Set the actual element, amount, cost and duration on each card under Card Abilities.'),button('Apply Explanation',()=>save(db=>{db.effectDescriptions??={};db.effectDescriptions[entry.name.toLowerCase()]=input.value.trim();}),'editor-primary'),button('Back to Effects',paint));body.append(form);}
 function paint(){
  body.replaceChildren();const q=search.value.toLowerCase(),matches=text=>text.toLowerCase().includes(q),list=el('div','editor-effect-manager-list');
  if(tab==='named'){
   body.append(button('+ Named Effect',()=>namedForm(null),'editor-primary'));
   for(const d of Object.values(statusCodex))if(matches(d.name+' '+d.description)){const row=el('section','editor-link');row.append(el('h3','','['+d.name+']'),explanation(d.description),button('Edit Effect',()=>namedForm(d.id)),button('Add to Current Card',()=>{dialog.close();openAbility(null,null,'status:'+d.id);}));list.append(row);}
   for(const name of extras){const d=glossaryEntry(name);if(!d||!matches(d.name+' '+d.description))continue;const row=el('section','editor-link');row.append(el('h3','','['+d.name+']'),explanation(d.description),button('Edit Explanation',()=>descriptionForm(name)));const action={'Element Resistance':'element-resistance','Element Boost':'element-buff',Weakened:'element-weaken',Vulnerable:'element-vulnerable'}[name];if(action)row.append(button('Add to Current Card',()=>{dialog.close();openAbility(null,null,action);}));list.append(row);}
  }else if(tab==='abilities'){
   body.append(button('+ Ability on Current Card',()=>{dialog.close();openAbility(null,null);}));
   for(const [id,c]of Object.entries(database().cards))for(const a of c.game.abilities||[]){const text=abilitySequenceText(a);if(!matches(c.name+' '+(a.name||'')+' '+text))continue;const row=el('section','editor-link');row.append(el('h3','',c.name+' · '+(a.name||a.id)),explanation(text),button('Edit Ability',()=>{dialog.close();openAbility(id,a.id);}));list.append(row);}
  }else for(const [id,d]of Object.entries(effectDefinitions)){if(!matches(d.label+' '+id))continue;const row=el('section','editor-link');row.append(el('h3','',d.label),el('p','editor-note',d.group||''),button('Add to Current Card',()=>{dialog.close();openAbility(null,null,id);}));list.append(row);}
  if(!list.children.length)list.append(el('p','editor-note','No matching effects.'));body.append(list);
 }
 for(const [value,label]of [['named','Named Effects'],['abilities','Card Abilities'],['actions','Effect Actions']])tabs.append(button(label,()=>{tab=value;paint();}));search.oninput=paint;
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();paint();search.focus();
}
