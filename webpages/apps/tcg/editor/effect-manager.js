import {effectDirectory} from '../shared/effect-directory.js';
import {formatText} from '../shared/formatter.js';
import {el,button,select,recordForm,triggerChip,targetChip} from './fields.js';
import {statusCodex,builtinStatuses,statusRuleText,configureStatuses,statusDuration} from '../shared/status-codex.js';
import {glossaryEntry} from '../shared/effect-glossary.js';
import {validateEffectCustomization} from '../shared/effect-customization.js';
import {abilitySequenceText,abilityText} from '../shared/abilities.js';
import {reactionDescription} from '../shared/reaction-descriptions.js';
import {hasReactionOutcome} from '../shared/element-reactions.js';
import {effectDefinitions} from '../shared/effects.js';
import {effectPurposes,triggerSentence,statusWording} from '../shared/ability-explain.js';
// One place to manage named effects: name, stats, every rule the game applies,
// its automatic additional effects, plus card abilities and the action vocabulary.
import {elementsColorlessLast} from '../shared/elements.js';
const explanation=text=>{const p=el('p','editor-note');formatText(p,text);return p;};
const elements=elementsColorlessLast;
const title=value=>value[0].toUpperCase()+value.slice(1);
const field=(host,label,value,multi=false)=>{const wrap=el('label','editor-field'),control=el(multi?'textarea':'input');wrap.append(el('span','',label),control);control.value=value??'';if(multi)control.rows=4;host.append(wrap);return control;};
const numberField=(host,label,value,change,{min=0,max=99}={})=>{const input=field(host,label,value);input.type='number';input.min=String(min);input.max=String(max);input.step='1';input.oninput=()=>change(Math.max(min,Math.min(max,Math.trunc(Number(input.value)||0))));return input;};
const pick=(host,label,choices,value,change)=>{const wrap=el('label','editor-field');wrap.append(el('span','',label),select(choices,value,label,change));host.append(wrap);};
const presets=[
 ['Always on · prevent attacking',{trigger:'while-active',target:'self',limit:'none',effects:[{type:'prevent-actions',actions:['attack']}]}],
 ['Always on · takes extra attack damage',{trigger:'while-active',target:'self',limit:'none',effects:[{type:'attack-damage-taken',amount:1,perStack:true,affinity:''}]}],
 ['Always on · element attack bonus',{trigger:'while-active',target:'self',limit:'none',effects:[{type:'element-buff',affinity:'fire',amount:1,perStack:true}]}],
 ['Damage each turn',{trigger:'turn-start',target:'self',limit:'none',effects:[{type:'damage',amount:1,perStack:true}]}],
 ['Heal each turn',{trigger:'turn-start',target:'self',limit:'none',effects:[{type:'heal',amount:1,perStack:true}]}],
 ['Heal when attacking',{trigger:'on-attack',target:'self',limit:'none',effects:[{type:'heal',amount:1,perStack:true}]}],
 ['Hit back when damaged',{trigger:'on-damage',target:'event-target',limit:'turn',effects:[{type:'damage',amount:1}]}],
 ['Shield after blocking',{trigger:'on-block',target:'self',limit:'turn',effects:[{type:'shield',amount:1,duration:'next-turn'}]}],
 ['Mana at turn start',{trigger:'turn-start',target:'self',limit:'none',effects:[{type:'mana',amounts:{colorless:1}}]}]
];
// Every card, effect and reaction that names a status, so deleting one is safe.
function statusUses(database,id){
 const found=new Set(),walk=(value,owner)=>{if(Array.isArray(value)){for(const item of value)walk(item,owner);return;}if(!value||typeof value!=='object')return;if(['status','remove-status','attack-applies','transform'].includes(value.type)&&value.id===id||value.type==='keep-effects'&&value.ids?.includes(id)||value.status===id||Array.isArray(value.statuses)&&value.statuses.includes(id))found.add(owner);for(const item of Object.values(value))walk(item,owner);};
 for(const c of Object.values(database.cards||{}))walk(c.game,c.name);
 for(const [other,d]of Object.entries(statusCodex))if(other!==id)walk(d.abilities,'['+d.name+']');
 for(const ref of effectDirectory(database.cards).find(e=>e.id===id)?.uses||[])found.add(ref.cardName);
 return [...found];
}
export function openEffectManager({database,changed,openAbility,initial=''}){
 const dialog=el('dialog','editor-modal editor-effect-manager'),heading=el('div','editor-effect-manager-heading'),tabs=el('div','editor-row-actions'),body=el('div'),search=el('input'),notice=el('p','editor-status');
 search.type='search';search.placeholder='Search effects, descriptions or cards…';search.setAttribute('aria-label','Search All Effects');notice.setAttribute('role','status');
 heading.append(el('h2','','Effects & Abilities'),button('Close',()=>dialog.close()));dialog.append(heading,tabs,search,notice,body);let tab='named',directory=effectDirectory(database().cards);
 const announce=(text,error=false)=>{notice.textContent=text;notice.classList.toggle('is-error',error);};
 function save(edit,after=paint){
  try{
   const next=structuredClone(database());edit(next);
   if(next.statusDefinitions&&!Object.keys(next.statusDefinitions).length)delete next.statusDefinitions;
   validateEffectCustomization(next,builtinStatuses);
   const db=database();for(const key of ['statusDefinitions','effectDescriptions']){if(next[key]===undefined)delete db[key];else db[key]=next[key];}
   configureStatuses(db.statusDefinitions);changed();directory=effectDirectory(database().cards);announce('Updated in your draft. Use Save Changes to save the card library.');after();return true;
  }catch(error){announce(error.message,true);return false;}
 }
 // Only the parts that differ from the built-in version are stored.
 function storedRecord(id,data){
  const full={name:data.name.trim(),description:data.description.trim(),kind:data.kind,...(data.color?{color:data.color}:{}),stats:Object.fromEntries(Object.entries(data.stats).filter(([,n])=>n)),rules:data.rules,abilities:data.abilities},base=builtinStatuses[id];
  if(!base){if(!full.abilities.length)delete full.abilities;if(!Object.keys(full.rules).length)delete full.rules;return full;}
  return Object.fromEntries(Object.entries(full).filter(([key,value])=>JSON.stringify(value)!==JSON.stringify(base[key]??(key==='stats'||key==='rules'?{}:key==='abilities'?[]:undefined))));
 }
 function rulesSection(host,data,update){
  const r=data.rules;host.append(el('h3','','2 · Strength & duration'),el('p','editor-note','How strong it is when added and how long it stays. Everything it does is set under 3 · Abilities.'));
  const basics=el('div','editor-fields editor-effect-rules');host.append(basics);
  pick(basics,'Strength (X)',[['stacks','Has a strength (X)'],['none','No strength · simply on or off']],r.noStacks?'none':'stacks',v=>{if(v==='none')r.noStacks=true;else delete r.noStacks;update(true);});
  if(!r.noStacks){numberField(basics,'Strength when added (default)',r.defaultAmount??1,n=>{if(n>1)r.defaultAmount=n;else delete r.defaultAmount;update(false);},{min:1});numberField(basics,'Maximum strength (0 = none)',r.maxStacks??0,n=>{if(n)r.maxStacks=n;else delete r.maxStacks;update(false);});}
  // Duration: how many turns it lasts, or permanent until another effect removes it.
  if(r.expires==='never'){delete r.expires;r.duration='permanent';}if(r.defaultTurns){r.duration??=r.defaultTurns;delete r.defaultTurns;}
  const permanent=r.duration==='permanent';
  pick(basics,'Duration',[['turns','A number of turns'],['permanent','Permanent · until removed by another effect']],permanent?'permanent':'turns',v=>{if(v==='permanent')r.duration='permanent';else delete r.duration;update(true);});
  if(!permanent){numberField(basics,'Turns it lasts',Number.isInteger(r.duration)?r.duration:2,n=>{if(n!==2)r.duration=n;else delete r.duration;update(false);},{min:1,max:20});pick(basics,'Counts down',[['end','After each of its turns'],['start','At the start of its turn, after its effects']],r.expires==='start'?'start':'end',v=>{if(v==='start')r.expires='start';else delete r.expires;update(false);});}
 }
 function namedForm(id,draft=null){
  body.replaceChildren();search.hidden=true;
  const isNew=!id,existing=id?statusCodex[id]:null,data=draft||structuredClone({name:'',description:'',kind:'buff',...(existing||{}),id:id||''});delete data.icon;data.stats??={};data.abilities??=[];data.rules??={};
  const repaint=()=>namedForm(id,data);
  const top=el('div','editor-row-actions');top.append(button('← All effects',paint));body.append(top);
  const preview=el('div','editor-named-preview'),paintPreview=()=>{preview.replaceChildren();const text=el('div');const title=el('strong','editor-named-title');formatText(title,data.name?'['+data.name+']':'[New effect]');if(data.color)for(const term of [title,...title.querySelectorAll('.tcg-term')]){term.style.setProperty('color',data.color,'important');term.style.setProperty('-webkit-text-fill-color',data.color,'important');}text.append(title,el('br'));const desc=el('span','editor-note');formatText(desc,data.description||'Describe what this effect does.');text.append(desc);const list=el('ul','editor-effect-rule-list');for(const line of [...statusRuleText(data.rules),...data.abilities.map(a=>triggerSentence(a,{status:true})+': '+statusWording(abilityText(a)))]){const li=el('li');formatText(li,line);list.append(li);}text.append(list);preview.append(text);};
  const layout=el('div','editor-named-form'),left=el('section','editor-link'),rulesHost=el('section','editor-link editor-effect-rules-host'),right=el('section','editor-link editor-status-abilities');layout.append(left,rulesHost);body.append(preview,layout,right);
  left.append(el('h3','',isNew?'New named effect':'1 · Name & stats'));
  const name=field(left,'Name (shown as [Name] on cards)',data.name);name.oninput=()=>{data.name=name.value;paintPreview();};
  const kindRow=el('label','editor-field');kindRow.append(el('span','','Type'),select([['buff','Buff · helpful'],['debuff','Debuff · harmful (Cleanse removes it)'],['neutral','Marker · does nothing by itself, other cards check for it']],data.kind,'Effect Category',v=>{data.kind=v;repaint();}));left.append(kindRow);
  // Colour of [Name] everywhere it is printed; empty uses the built-in colour.
  const colourRow=el('div','editor-field editor-effect-colour'),colour=el('input');colour.type='color';colour.setAttribute('aria-label','Effect Colour');
  const hex=value=>{const m=String(value).match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/),rgb=m?m.slice(1,4).map(n=>Math.round(Number(n)*255)):String(value).match(/\d+(\.\d+)?/g)?.slice(0,3).map(Number);return rgb&&rgb.length===3?'#'+rgb.map(n=>Math.max(0,Math.min(255,Math.round(n))).toString(16).padStart(2,'0')).join(''):'#d8c99f';};
  const colourNote=el('span','editor-note',data.color?'Custom colour':'Default colour'),reset=button('Use default',()=>{delete data.color;repaint();},'editor-soft');reset.hidden=!data.color;
  colour.oninput=()=>{data.color=colour.value;colourNote.textContent='Custom colour';reset.hidden=false;paintPreview();};
  const controls=el('div','editor-colour-controls');controls.append(colour,colourNote,reset);colourRow.append(el('span','','Colour of [Name]'),controls);left.append(colourRow);
  requestAnimationFrame(()=>{if(data.color){colour.value=data.color;return;}const term=preview.querySelector('.editor-named-title .tcg-term')||preview.querySelector('.editor-named-title');colour.value=hex(getComputedStyle(term).color);});
  const description=field(left,'Explanation (what players read when they tap it)',data.description,true);description.oninput=()=>{data.description=description.value;paintPreview();};
  const stats=el('div','editor-effect-stat-grid');left.append(el('span','editor-field-label','Stat change per stack (X)'),stats);
  for(const key of ['atk','def','int','hp'])numberField(stats,key.toUpperCase(),data.stats[key]??0,n=>{if(n)data.stats[key]=n;else delete data.stats[key];paintPreview();},{min:key==='hp'?0:-99});
  left.append(el('p','editor-note','Cards choose the strength (X) when they apply this effect. It lasts for the duration set under 2 · Strength & duration, unless a card gives its own number of turns. Use “Remove a Named Effect” on a card to take off a permanent effect.'));
  if(data.kind==='neutral')left.append(el('p','editor-note','A marker needs no stats or abilities. Other cards can check for it in “Only if…” conditions and reactions, apply it with “Apply a Status”, and take it off with “Remove Named Effects”.'));
  rulesSection(rulesHost,data,structural=>{if(structural)repaint();else paintPreview();});
  right.append(el('h3','','3 · Abilities'),el('p','editor-note','Everything the effect does, built with the same editor as card abilities. Choose “While this effect is active” for always-on rules (can’t attack, extra attack damage, element bonus, turns into another effect…), or any card trigger for things that happen (damage each turn, heal when attacking…). They cost nothing. Turn on “× stacks” to multiply an amount by the strength (X).'));
  data.abilities.forEach((ability,index)=>{
   const panel=el('details','editor-link editor-effect-panel');panel.open=true;const summary=el('summary');summary.append(el('strong','',(ability.name||'Ability '+(index+1))+' '),triggerChip(ability,{status:true}),' ',targetChip(ability.target||'self',{status:true,trigger:ability.trigger}));panel.append(summary);
   recordForm(panel,ability,structural=>{if(structural)repaint();else paintPreview();},{kind:'ability',statusAbility:true,exclude:['id','cost','discardCost','additionalCosts','exhaust','text']});
   const tools=el('div','editor-row-actions');tools.append(button('Duplicate',()=>{const copy=structuredClone(ability);copy.id=ability.id+'-copy-'+Date.now().toString(36);data.abilities.splice(index+1,0,copy);repaint();}),button('Remove',()=>{data.abilities.splice(index,1);repaint();}));panel.append(tools);right.append(panel);
  });
  if(!data.abilities.length)right.append(el('p','editor-free-note','No abilities yet.'));
  const add=el('div','editor-add-option');let preset=presets[0][0];add.append(select(presets.map(([label])=>[label,label]),preset,'Ability Preset',v=>preset=v),button('+ Add ability',()=>{const template=structuredClone(presets.find(([label])=>label===preset)[1]);template.id='extra-'+Date.now().toString(36);data.abilities.push(template);repaint();},'editor-primary'));right.append(add);
  const actions=el('div','editor-row-actions');actions.append(button(isNew?'Create effect':'Apply changes',()=>{
   const slug=id||data.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
   if(!slug)return announce('Give the effect a name.',true);if(isNew&&statusCodex[slug])return announce('That effect already exists. Choose a different name.',true);
   save(db=>{db.statusDefinitions??={};const record=storedRecord(slug,{...data,name:data.name||'',description:data.description||''});if(builtinStatuses[slug]&&!Object.keys(record).length)delete db.statusDefinitions[slug];else db.statusDefinitions[slug]=record;},()=>namedForm(slug));
  },'editor-primary'),button('Cancel',paint));
  if(!isNew&&builtinStatuses[id]&&database().statusDefinitions?.[id])actions.append(button('Reset to built-in',()=>{if(!confirm('Reset ['+data.name+'] to its original rules?'))return;save(db=>{delete db.statusDefinitions[id];},()=>namedForm(id));}));
  if(!isNew)actions.append(button('Delete effect',()=>{const uses=statusUses(database(),id);if(uses.length)return announce('['+data.name+'] is still used by '+uses.slice(0,6).join(', ')+(uses.length>6?' and '+(uses.length-6)+' more':'')+'. Remove it there first.',true);if(!confirm('Delete ['+data.name+']?'+(builtinStatuses[id]?' You can restore built-in effects later.':'')))return;save(db=>{db.statusDefinitions??={};if(builtinStatuses[id])db.statusDefinitions[id]={removed:true};else delete db.statusDefinitions[id];});}));
  body.append(actions);paintPreview();
 }
 function descriptionForm(name){const entry=glossaryEntry(name);body.replaceChildren();search.hidden=true;const form=el('section','editor-link');form.append(el('h3','','['+entry.name+']'));const input=field(form,'Explanation',entry.description,true);form.append(el('p','editor-note','This edits the shared explanation. Set the actual element, amount, cost and duration on each card.'),button('Apply explanation',()=>save(db=>{db.effectDescriptions??={};db.effectDescriptions[entry.name.toLowerCase()]=input.value.trim();}),'editor-primary'),button('Back',paint));body.append(form);}
 function sources(host,refs){
  if(!refs.length)return;
  const box=el('details','editor-properties');box.append(el('summary','','Used on '+new Set(refs.map(r=>r.cardId)).size+' card(s)'));
  for(const ref of refs){const row=el('div','editor-row-actions'),ability=database().cards[ref.cardId]?.game?.abilities?.find(a=>a.id===ref.abilityId);row.append(el('span','editor-note',ref.cardName+(ability?.name?' · '+ability.name:'')),button('Edit on card',()=>{dialog.close();openAbility(ref.cardId,ref.abilityId,ref.abilityId?null:'view-card');}));box.append(row);}host.append(box);
 }
 function paint(){
  body.replaceChildren();search.hidden=false;for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.tab===tab));
  const q=search.value.toLowerCase(),matches=text=>text.toLowerCase().includes(q);
  if(tab==='named'){
   body.append(el('p','editor-note','Named effects appear on cards as [Name]. Open one to change its stats, rules, timing and automatic effects. Cards decide the strength and how many turns it lasts.'));
   const tools=el('div','editor-row-actions');tools.append(button('+ New named effect',()=>namedForm(null),'editor-primary'));body.append(tools);
   const grid=el('div','editor-effect-grid');
   for(const d of Object.values(statusCodex)){if(!matches(d.name+' '+d.description+' '+(directory.find(e=>e.id===d.id)?.uses||[]).map(r=>r.cardName).join(' ')))continue;const card=el('section','editor-effect-card');card.dataset.kind=d.kind;const heading=el('h3');formatText(heading,'['+d.name+']');card.append(heading);const desc=el('p');formatText(desc,d.description);card.append(desc);const tags=[d.kind==='buff'?'Buff':d.kind==='neutral'?'Marker':'Debuff',Object.entries(d.stats||{}).filter(([,v])=>v).map(([k,v])=>(v>0?'+':'')+v+' '+k.toUpperCase()+'/stack').join(', '),statusDuration(d.id)==='permanent'?'Permanent':statusDuration(d.id)+' turn'+(statusDuration(d.id)===1?'':'s'),d.abilities?.length?d.abilities.length+' abilit'+(d.abilities.length===1?'y':'ies'):'',database().statusDefinitions?.[d.id]&&builtinStatuses[d.id]?'Edited':''].filter(Boolean).join(' · ');card.append(el('p','editor-note',tags));const actions=el('div','editor-row-actions');actions.append(button('Edit',()=>namedForm(d.id)),button('Add to current card',()=>{dialog.close();openAbility(null,null,'status:'+d.id);}));card.append(actions);sources(card,directory.find(e=>e.id===d.id)?.uses||[]);grid.append(card);}
   for(const d of directory){
    if(d.kind==='status'&&!d.reactions.length||!matches(d.name+' '+d.description+' '+d.uses.map(r=>r.cardName).join(' ')))continue;
    const card=el('section','editor-effect-card'),heading=el('h3');formatText(heading,'['+d.name+']');card.append(heading);
    card.append(el('p','editor-note',d.reactions.length?'Reaction · cards that link to a variant share its trigger and outcomes':d.kind==='wording'?'Wording only · create a named effect to give it game rules':'Modifier · choose its values and duration when you add it to a card'));
    if(!d.reactions.length)card.append(explanation(d.description||'Choose “Create named effect” to configure what happens.'));
    const actions=el('div','editor-row-actions');
    if(d.kind==='wording')actions.append(button('Create named effect',()=>namedForm(null,{name:d.name,description:'',kind:'neutral',stats:{},rules:{},abilities:[]})));
    else if(d.kind==='modifier'&&glossaryEntry(d.name))actions.append(button('Edit explanation',()=>descriptionForm(d.name)));
    if(d.template)actions.append(button('Add to current card',()=>{dialog.close();openAbility(null,null,d.template);}));
    card.append(actions);
    const refs=d.reactions.length?d.reactions:d.uses;
    for(const ref of refs){
     if(!ref.ability){sources(card,refs);break;}
     const variant=el('details','editor-properties');
     variant.append(el('summary','',ref.cardName),explanation(reactionDescription(ref.ability)));
     if(database().cards[ref.cardId]?.game.abilities?.includes(ref.ability)){
      const row=el('div','editor-row-actions');
      row.append(button('Edit reaction',()=>{dialog.close();openAbility(ref.cardId,ref.abilityId);}));
      if(hasReactionOutcome(ref.ability)){
       row.append(button('Link to current card',()=>{dialog.close();openAbility(null,null,{reaction:{cardId:ref.cardId,abilityId:ref.abilityId}});}));
      }
      variant.append(row);
     }
     card.append(variant);
    }
    grid.append(card);
   }
   if(!grid.children.length)grid.append(el('p','editor-note','No matching effects.'));body.append(grid);
   const removed=Object.entries(database().statusDefinitions||{}).filter(([,d])=>d.removed);
   if(removed.length){const box=el('details','editor-properties');box.append(el('summary','','Deleted built-in effects · '+removed.length));for(const [id]of removed)box.append(button('Restore ['+builtinStatuses[id].name+']',()=>save(db=>{delete db.statusDefinitions[id];})));body.append(box);}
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
 dialog.addEventListener('editor-open-effect',e=>{e.stopPropagation();if(statusCodex[e.detail])namedForm(e.detail);});
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();if(initial&&statusCodex[initial])namedForm(initial);else{search.value=initial;paint();search.focus();}
}
