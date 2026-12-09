import {formatText} from '../shared/formatter.js';
import {el,button,select,recordForm,triggerChip,targetChip} from './fields.js';
import {statusCodex,builtinStatuses} from '../shared/status-codex.js';
import {glossaryEntry} from '../shared/effect-glossary.js';
import {validateEffectCustomization} from '../shared/effect-customization.js';
import {abilitySequenceText,abilityText} from '../shared/abilities.js';
import {effectDefinitions} from '../shared/effects.js';
import {effectPurposes,triggerSentence,statusWording} from '../shared/ability-explain.js';
// One place to manage named effects (stats, explanation and additional
// automatic effects), card abilities and the action vocabulary.
const explanation=text=>{const p=el('p','editor-note');formatText(p,text);return p;};
const extras=['Element Resistance','Element Boost','Weakened','Vulnerable','Grounded','Regrowth','Bastion','True Light','Lightning','Glass','Ice','Plant'];
const field=(host,label,value,multi=false)=>{const wrap=el('label','editor-field'),control=el(multi?'textarea':'input');wrap.append(el('span','',label),control);control.value=value??'';if(multi)control.rows=4;host.append(wrap);return control;};
const presets=[
 ['Damage each turn',{trigger:'turn-start',target:'self',limit:'none',effects:[{type:'damage',amount:1,perStack:true}]}],
 ['Heal each turn',{trigger:'turn-start',target:'self',limit:'none',effects:[{type:'heal',amount:1,perStack:true}]}],
 ['Hit back when damaged',{trigger:'on-damage',target:'event-target',limit:'turn',effects:[{type:'damage',amount:1}]}],
 ['Shield after blocking',{trigger:'on-block',target:'self',limit:'turn',effects:[{type:'shield',amount:1,duration:'next-turn'}]}],
 ['Mana at turn start',{trigger:'turn-start',target:'self',limit:'none',effects:[{type:'mana',amounts:{colorless:1}}]}],
 ['Custom (start blank)',{trigger:'turn-start',target:'self',limit:'none',effects:[{type:'heal',amount:1}]}]
];
export function openEffectManager({database,changed,openAbility}){
 const dialog=el('dialog','editor-modal editor-effect-manager'),heading=el('div','editor-effect-manager-heading'),tabs=el('div','editor-row-actions'),body=el('div'),search=el('input'),notice=el('p','editor-status');
 search.type='search';search.placeholder='Search effects, descriptions or cards…';search.setAttribute('aria-label','Search All Effects');notice.setAttribute('role','status');
 heading.append(el('h2','','Effects & Abilities'),button('Close',()=>dialog.close()));dialog.append(heading,tabs,search,notice,body);let tab='named';
 const announce=(text,error=false)=>{notice.textContent=text;notice.classList.toggle('is-error',error);};
 function save(edit,after=paint){try{const next=structuredClone(database());edit(next);validateEffectCustomization(next,builtinStatuses);Object.assign(database(),{statusDefinitions:next.statusDefinitions,effectDescriptions:next.effectDescriptions});changed();announce('Updated in your draft. Use Save Changes to save the card library.');after();return true;}catch(error){announce(error.message,true);return false;}}
 function namedForm(id,draft=null){
  body.replaceChildren();search.hidden=true;
  const isNew=!id,existing=id?statusCodex[id]:null,data=draft||structuredClone({name:'',description:'',kind:'buff',stats:{},abilities:[],...(existing||{})});delete data.icon;data.stats??={};data.abilities??=[];
  const repaint=()=>namedForm(id,data);
  const top=el('div','editor-row-actions');top.append(button('← All effects',paint));body.append(top);
  const preview=el('div','editor-named-preview'),paintPreview=()=>{preview.replaceChildren();const text=el('div');const name=el('strong','',data.name?'['+data.name+']':'[New effect]');text.append(name,el('br'));const desc=el('span','editor-note');formatText(desc,(data.description||'Describe what this effect does.')+(data.abilities.length?' '+data.abilities.map(a=>triggerSentence(a,{status:true})+': '+statusWording(abilityText(a))).join(' '):''));text.append(desc);preview.append(text);};
  const layout=el('div','editor-named-form'),left=el('section','editor-link'),right=el('section','editor-link editor-status-abilities');layout.append(left,right);body.append(preview,layout);
  left.append(el('h3','',isNew?'New named effect':'1 · Name & stats'));
  const name=field(left,'Name (shown as [Name] on cards)',data.name);name.oninput=()=>{data.name=name.value;paintPreview();};
  const kind=select([['buff','Buff · helpful'],['debuff','Debuff · harmful (Cleanse removes it)']],data.kind,'Effect Category',v=>{data.kind=v;});const kindRow=el('label','editor-field');kindRow.append(el('span','','Type'),kind);left.append(kindRow);
  const description=field(left,'Explanation (what players read when they tap it)',data.description,true);description.oninput=()=>{data.description=description.value;paintPreview();};
  const stats=el('div','editor-effect-stat-grid');left.append(el('span','editor-field-label','Stat change per stack (X)'),stats);
  for(const key of ['atk','def','int','hp']){const input=field(stats,key.toUpperCase(),data.stats[key]??0);input.type='number';input.min=key==='hp'?'0':'-99';input.max='99';input.step='1';input.oninput=()=>{const n=Math.trunc(Number(input.value)||0);if(n)data.stats[key]=n;else delete data.stats[key];};}
  left.append(el('p','editor-note',builtinStatuses[id]?'Built-in rules for this effect stay unchanged. Stats and additional effects below are added on top.':'Cards choose the amount (stacks, X) and Turns when they apply this effect.'));
  right.append(el('h3','','2 · Additional effects while active'),el('p','editor-note','These run automatically for the card carrying the effect, with the same When / Who / What options as card abilities. They cost nothing. Turn on “× stacks” to multiply an amount by the effect’s stacks.'));
  data.abilities.forEach((ability,index)=>{
   const panel=el('details','editor-link editor-effect-panel');panel.open=true;const summary=el('summary');summary.append(el('strong','',(ability.name||'Additional effect '+(index+1))+' '),triggerChip(ability,{status:true}),' ',targetChip(ability.target||'self',{status:true,trigger:ability.trigger}));panel.append(summary);
   recordForm(panel,ability,structural=>{if(structural)repaint();else paintPreview();},{kind:'ability',statusAbility:true,exclude:['id','cost','discardCost','additionalCosts','exhaust','text']});
   const tools=el('div','editor-row-actions');tools.append(button('Duplicate',()=>{const copy=structuredClone(ability);copy.id=ability.id+'-copy-'+Date.now().toString(36);data.abilities.splice(index+1,0,copy);repaint();}),button('Remove',()=>{data.abilities.splice(index,1);repaint();}));panel.append(tools);right.append(panel);
  });
  const add=el('div','editor-add-option');let preset=presets[0][0];add.append(select(presets.map(([label])=>[label,label]),preset,'Additional Effect Preset',v=>preset=v),button('+ Add additional effect',()=>{const template=structuredClone(presets.find(([label])=>label===preset)[1]);template.id='extra-'+Date.now().toString(36);data.abilities.push(template);repaint();},'editor-primary'));right.append(add);
  const actions=el('div','editor-row-actions');actions.append(button(isNew?'Create effect':'Apply changes',()=>{
   const slug=id||data.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
   if(!slug)return announce('Give the effect a name.',true);if(isNew&&statusCodex[slug])return announce('That effect already exists. Choose a different name.',true);
   const record={name:data.name.trim(),description:data.description.trim(),kind:data.kind,stats:Object.fromEntries(Object.entries(data.stats).filter(([,n])=>n)),...(data.abilities.length?{abilities:data.abilities}:{})};
   save(db=>{db.statusDefinitions??={};db.statusDefinitions[slug]=record;},()=>namedForm(slug));
  },'editor-primary'),button('Cancel',paint));
  if(!isNew&&!builtinStatuses[id])actions.append(button('Delete effect',()=>{if(!confirm('Delete ['+data.name+']? Cards that apply it will stop working until you choose another effect.'))return;save(db=>{delete db.statusDefinitions[id];});}));
  body.append(actions);paintPreview();
 }
 function descriptionForm(name){const entry=glossaryEntry(name);body.replaceChildren();search.hidden=true;const form=el('section','editor-link');form.append(el('h3','','['+entry.name+']'));const input=field(form,'Explanation',entry.description,true);form.append(el('p','editor-note','This edits the shared explanation. Set the actual element, amount, cost and duration on each card.'),button('Apply explanation',()=>save(db=>{db.effectDescriptions??={};db.effectDescriptions[entry.name.toLowerCase()]=input.value.trim();}),'editor-primary'),button('Back',paint));body.append(form);}
 function paint(){
  body.replaceChildren();search.hidden=false;for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.tab===tab));
  const q=search.value.toLowerCase(),matches=text=>text.toLowerCase().includes(q);
  if(tab==='named'){
   body.append(el('p','editor-note','Named effects appear on cards as [Name]. Give each a stat change per stack and any additional automatic effects. Cards decide the amount and how many turns it lasts.'));
   const tools=el('div','editor-row-actions');tools.append(button('+ New named effect',()=>namedForm(null),'editor-primary'));body.append(tools);
   const grid=el('div','editor-effect-grid');
   for(const d of Object.values(statusCodex)){if(!matches(d.name+' '+d.description))continue;const card=el('section','editor-effect-card');card.dataset.kind=d.kind;card.append(el('h3','','['+d.name+']'));const desc=el('p');formatText(desc,d.description);card.append(desc);const tags=[d.kind==='buff'?'Buff':'Debuff',Object.entries(d.stats||{}).map(([k,v])=>(v>0?'+':'')+v+' '+k.toUpperCase()+'/stack').join(', '),d.abilities?.length?d.abilities.length+' additional effect'+(d.abilities.length===1?'':'s'):''].filter(Boolean).join(' · ');card.append(el('p','editor-note',tags));const actions=el('div','editor-row-actions');actions.append(button('Edit',()=>namedForm(d.id)),button('Add to current card',()=>{dialog.close();openAbility(null,null,'status:'+d.id);}));card.append(actions);grid.append(card);}
   for(const name of extras){const d=glossaryEntry(name);if(!d||statusCodex[name.toLowerCase().replace(/ /g,'-')]||!matches(d.name+' '+d.description))continue;const card=el('section','editor-effect-card');card.append(el('h3','','['+d.name+']'));const desc=el('p');formatText(desc,d.description);card.append(desc);const actions=el('div','editor-row-actions');actions.append(button('Edit explanation',()=>descriptionForm(name)));const action={'Element Resistance':'element-resistance','Element Boost':'element-buff',Weakened:'element-weaken',Vulnerable:'element-vulnerable'}[name];if(action)actions.append(button('Add to current card',()=>{dialog.close();openAbility(null,null,action);}));card.append(actions);grid.append(card);}
   if(!grid.children.length)grid.append(el('p','editor-note','No matching effects.'));body.append(grid);
  }else if(tab==='abilities'){
   const tools=el('div','editor-row-actions');tools.append(button('+ Ability on current card',()=>{dialog.close();openAbility(null,null);},'editor-primary'));body.append(tools);const list=el('div','editor-effect-manager-list');
   for(const [id,c]of Object.entries(database().cards))for(const a of c.game.abilities||[]){const text=abilitySequenceText(a);if(!matches(c.name+' '+(a.name||'')+' '+text))continue;const row=el('section','editor-link');const chips=el('div','editor-panel-chips');chips.append(triggerChip(a),targetChip(a.target||'self',{trigger:a.trigger}));row.append(el('h3','',c.name+' · '+(a.name||a.id)),chips,explanation(text),button('Edit ability',()=>{dialog.close();openAbility(id,a.id);}));list.append(row);}
   if(!list.children.length)list.append(el('p','editor-note','No matching abilities.'));body.append(list);
  }else{
   const grid=el('div','editor-effect-grid');for(const [id,d]of Object.entries(effectDefinitions)){if(!matches(d.label+' '+id+' '+(effectPurposes[id]||'')))continue;const card=el('section','editor-effect-card');card.append(el('h3','',d.label));const desc=el('p');formatText(desc,effectPurposes[id]||'');card.append(desc,el('p','editor-note',d.group||''));const actions=el('div','editor-row-actions');actions.append(button('Add to current card',()=>{dialog.close();openAbility(null,null,id);}));card.append(actions);grid.append(card);}
   body.append(grid);
  }
 }
 for(const [value,label]of [['named','Named effects'],['abilities','Card abilities'],['actions','Effect actions']]){const b=button(label,()=>{tab=value;paint();});b.dataset.tab=value;tabs.append(b);}search.oninput=paint;
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();paint();search.focus();
}
