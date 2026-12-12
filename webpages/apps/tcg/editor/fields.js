import {reactionElements,reactionAbility,reactionOutcomeTypes,reactionName} from '../shared/element-reactions.js';
import {restingCondition} from '../shared/condition-display.js';
import {subElements} from '../shared/advanced-elements.js';
import {identityVocabulary} from '../shared/identity-tags.js';
import {statusCodex,statusIds,statusIdFromName,statusRules,statusDuration,statusKeptIds} from '../shared/status-codex.js';
import {effectText} from '../shared/effect-text.js';
import {attackPatterns,damageSources} from '../shared/attack-patterns.js';
import {modifierConditionNames} from '../shared/element-effects.js';
import {effectDefinitions,passiveEffectTypes,whileActiveEffectTypes,cardWhileActiveEffectTypes} from '../shared/effects.js';
import {removalModes,removalCategories,removalMode} from '../shared/status-removal.js';
import {elementTriggers,filterElements,damageSources as damageFrom} from '../shared/trigger-filters.js';
import {triggerOptions,targetOptions,effectOptions,subjects} from '../shared/rules.js';
import {effectGroups} from './effect-library.js';
import {effectTemplate} from './model.js';
import {abilityText,attackText,triggerLabel} from '../shared/abilities.js';
import {formatText,appendCardRules,appendIdentity,appendReactionRules} from '../shared/formatter.js';
import {createCardBack} from '../shared/card-back.js';
import {minionDefinition} from '../shared/cards.js';
import {constructDefinition} from '../shared/constructs.js';
import {statusTriggerGroup,cardAuraGroup,restingChoices,triggerGroups,scopeChoices,targetGroups,targetInfo,effectTargetInfo,triggerSentence,initiatorText,manualTriggers,effectPurposes,statusWording} from '../shared/ability-explain.js';
import {el,button} from '../shared/dom.js';
import {elements} from '../shared/elements.js';
export {el,button};

const labels={attackCost:'Mana cost to attack',stacks:'Stacks to remove (0 = the whole effect)',filter:'Only cards that match',resting:'While resting',fixedDamage:'Fixed damage',targeted:'Attacker picks the target',mode:'Which effect',category:'Kind of effect',minStacks:'Only at this many stacks or more',removeAfter:'Remove this effect after the hit',actions:'Prevents',ids:'Effects kept active',drain:'Heal whoever applied this effect by the damage dealt',zone:'Attachment Source',name:'Ability name (optional)',targetFilter:'Only affect cards that match',turns:'Turns',label:'Effect Name (Optional)',discardCost:'Discard to Activate',character_tags:'Related Characters',id:'Internal ID',atk:'ATK',hp:'HP',def:'DEF',int:'INT',dp:'DP',attack:'ATK',defense:'DEF',intelligence:'INT',trigger:'When',target:'Affects',triggerScope:'Listen To',limit:'Use Limit',condition:'Requirements',targetFilter:'Only Affect',cost:'Mana Cost',amount:'Amount',amounts:'Mana Created',stats:'Stat Changes',of:'Based On',subject:'Check',stat:'Stat / Count',operator:'Comparison',duration:'Lasts Until',min:'Minimum',max:'Maximum',add:'Add',round:'Rounding',multiplier:'Multiply By',cardTypes:'Allowed Attachments',requiresInt:'Minimum INT',maxTargets:'Maximum Recipients',pierceInt:'INT to Ignore DEF',pierceDefense:'DEF Ignored',attackHeal:'HP Restored on Attack',bonus:'ATK Added to Attack',restBlock:'First Block Reduction',restDP:'DP While Resting',governingStats:'District Stat Bonuses',onHit:'After Dealing Damage',onEquipHeal:'HP Restored When Equipped',onEquipShield:'Shield When Equipped',minStats:'At Least',maxStats:'At Most',exhaust:'Uses This Character’s Action',production:'Mana Each Turn',destination:'Send To',owner:'Whose Hand',random:'Choose Randomly',present:'Must Have Status',rest:'Rest After Attacking'};
export const title=s=>labels[s]||String(s).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[-_]/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const choiceNames={'summon-minions':'Create Constructs',ready:'Ready a Character',mill:'Mill Deck Cards','mana-drain':'Drain Opposing Mana','return-hand':'Return to Hand','shield-break':'Remove Shield',activated:'During Your Turn','on-summon':'When Summoned','on-play':'When Played','turn-start':'At Turn Start','turn-end':'At Turn End','on-attack':'When Attacking','after-attack':'After an Attack','on-block':'When Blocking','on-damage':'When Taking Damage','on-element-reaction':'After an Element Reaction','on-heal':'When HP Is Restored','on-rest':'When Resting','on-equip':'When Equipped','on-defeat':'When Defeated','on-card-play':'When a Card Is Played','on-draw':'When Cards Are Drawn',self:'Self / Equipped Character',ally:'One Other Ally','self-or-ally':'Any Allied Character','self-and-ally':'Self + One Other Ally','all-allies':'All Allied Characters',leader:'Your Leader',district:'Your District','enemy-character':'One Opposing Character',enemy:'One Opposing Card','all-enemies':'All Opposing Characters','all-locations':'All Your Locations','all-enemy-locations':'All Opposing Locations','all-field':'Every Card in Play','event-target':'The Triggering Card / Recipient',allies:'Your Characters',enemies:'Opposing Characters',locations:'Your Locations','enemy-locations':'Opposing Locations',hand:'Your Hand',deck:'Your Deck',discard:'Your Discard','enemy-hand':'Opponent’s Hand','enemy-deck':'Opponent’s Deck','enemy-discard':'Opponent’s Discard','opponent-leader':'Opposing Leader','opponent-district':'Opposing District',event:'Event Card',count:'Number of Cards',buff:'Change Stats',mana:'Create Mana',heal:'Restore HP',draw:'Draw Cards',shield:'Grant Shield','element-buff':'Element Damage Bonus',damage:'Deal Damage',cleanse:'Remove Statuses',status:'Apply a Status',search:'Search Deck',recover:'Recover from Discard',attach:'Attach a Card','leader-heal':'Heal Leader',gte:'≥ At Least',lte:'≤ At Most',gt:'> Greater Than',lt:'< Less Than',eq:'= Equal To',ne:'≠ Not Equal To'};
const effectLabel=value=>value?.startsWith('status:')?'['+statusCodex[value.slice(7)]?.name+']':effectDefinitions[value]?.label||choiceLabel(value);
const keeperOf=id=>statusIds.find(other=>statusKeptIds(other).includes(id));
const codexChoices=()=>statusIds.map(id=>{const keeper=statusKeptIds(id).length?id:keeperOf(id);return ['status:'+id,'['+statusCodex[id].name+']',keeper?statusCodex[keeper].name:statusCodex[id].kind==='buff'?'Buffs':'Debuffs'];});
const effectChoices=()=>[...effectOptions.filter(t=>t!=='status').map(t=>[t,effectLabel(t),effectDefinitions[t].group]),...codexChoices()];
const effectDescription=key=>key.startsWith('status:')?statusCodex[key.slice(7)]?.description||'Choose a supported codex effect.':Object.hasOwn(effectDefinitions,key)?effectText(effectTemplate(key)):'Choose a supported effect.';
const choiceLabel=value=>choiceNames[value]||title(value)||'Use Ability Target';

const sideIcons={self:'◆',ally:'✚',enemy:'✖',both:'⬌',event:'↯'};
export function infoChip(info){const chip=el('span','editor-chip is-'+info.side);chip.append(el('b','',sideIcons[info.side]||'•'),' '+info.label);chip.title=info.detail;return chip;}
export function targetChip(target,options={}){const info=targetInfo(target,options),chip=el('span','editor-chip is-'+info.side);chip.append(el('b','',sideIcons[info.side]||'•'),' '+info.label);chip.title=info.detail;return chip;}
export function triggerChip(ability,options={}){const chip=el('span','editor-chip is-trigger'+(manualTriggers.has(ability.trigger||'activated')?' is-manual':''));chip.append(el('b','','⚡'),' '+triggerSentence(ability,options));chip.title='Started by: '+initiatorText(ability,options);return chip;}
export const attackKeys=['subElement','overcharge','resonance','pattern','damageFormula','scaling','crit','ignoreDefense','bonus','maxTargets','rest','pierceInt','pierceDefense','attackHeal','attackMana','onHit','condition'];
// Heading chips for an attack panel: element and who it hits.
export function attackChips(attack,affinity='colorless'){const chips=[],element=attack.affinity||affinity,chip=el('span','editor-chip is-enemy');chip.append(el('b','','⚔'),' '+element[0].toUpperCase()+element.slice(1)+' attack');chips.push(chip);const pattern=attackPatterns.find(([id])=>id===(attack.pattern||'single'));const reach=el('span','editor-chip is-enemy');reach.append(el('b','','✖'),' '+(pattern?.[0]==='single'&&(attack.maxTargets||1)>1?'Up to '+attack.maxTargets+' recipients':pattern?.[1]||'Single target'));chips.push(reach);return chips;}
export const manaTotal=cost=>Object.values(cost||{}).reduce((n,v)=>n+(Number(v)||0),0);
// Plain-text box with the card formatter: [Effects] title-case and colour, stats like ATK colour,
// numbers highlight. Stores plain text; Enter adds a line break.
function caretOffset(node){const sel=getSelection();if(!sel.rangeCount||!node.contains(sel.anchorNode))return null;const range=sel.getRangeAt(0),pre=document.createRange();pre.selectNodeContents(node);pre.setEnd(range.endContainer,range.endOffset);return pre.toString().length;}
function placeCaret(node,offset){if(offset==null)return;const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);let seen=0;while(walker.nextNode()){const t=walker.currentNode,len=t.textContent.length;if(offset<=seen+len){const r=document.createRange();r.setStart(t,offset-seen);r.collapse(true);const sel=getSelection();sel.removeAllRanges();sel.addRange(r);return;}seen+=len;}}
export function formattedInput(value,label,change,{placeholder=''}={}){
 const box=el('div','editor-formatted-input');box.contentEditable='true';box.setAttribute('role','textbox');box.setAttribute('aria-multiline','true');box.setAttribute('aria-label',label);box.dataset.placeholder=placeholder;box.spellcheck=true;
 const paint=text=>{box.replaceChildren();if(text)formatText(box,text);box.classList.toggle('is-empty',!text);};paint(value||'');
 let composing=false;
 box.addEventListener('compositionstart',()=>composing=true);
 const update=()=>{const text=box.innerText.replace(/ /g,' ').replace(/\n$/,''),offset=caretOffset(box);paint(text);placeCaret(box,offset);change(text);};
 box.addEventListener('compositionend',()=>{composing=false;update();});
 box.addEventListener('input',()=>{if(!composing)update();});
 box.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();document.execCommand('insertText',false,'\n');}});
 box.addEventListener('paste',e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));});
 return box;
}
// Constructs are always facedown in play. Show what the expanded (inspect) view lists:
// card back, name, stats and rules text, updating live as the effect is edited.
function constructDetails(effect){
 const d=constructDefinition(minionDefinition,{name:effect.name?.trim()||'Construct',hp:effect.hp,def:effect.def,atk:effect.atk,...(effect.abilities?{abilities:structuredClone(effect.abilities)}:{}),...(effect.attacks?{attacks:structuredClone(effect.attacks)}:{})});
 const panel=el('div','editor-construct-details');
 panel.append(el('p','editor-construct-eyebrow','CARD DETAILS · FACEDOWN CONSTRUCT'),el('h3','',d.name));
 const identity=el('p','editor-construct-identity');appendIdentity(identity,d);if(identity.textContent.trim())panel.append(identity);
 const stats=el('div','editor-construct-stats');for(const [key,label,value]of [['hp','HP',d.hp],['atk','ATK',d.atk],['def','DEF',d.def],['int','INT',d.int||0]]){const cell=el('span','is-'+key);cell.append(el('small','',label),el('strong','',String(value??0)));stats.append(cell);}panel.append(stats);
 const rules=el('div','editor-construct-rules');appendCardRules(rules,d);appendReactionRules(rules,d);panel.append(rules);
 return panel;
}
function constructPreview(host,effect,onChange){
 const box=el('div','editor-construct-preview'),back=el('div','editor-construct-back'),body=el('div','editor-construct-body');
 back.append(createCardBack());back.title='Constructs are always facedown on the field.';
 const paint=()=>{try{body.replaceChildren(constructDetails(effect));}catch(error){body.replaceChildren(el('p','editor-note','Finish the construct settings to preview its expanded view.'));}};
 paint();onChange(paint);box.append(back,body);host.append(box);
}
export function select(options,value,label,change){const n=el('select');n.setAttribute('aria-label',label);const groups=new Map();for(const option of options){const [key,name,group]=Array.isArray(option)?option:[option,choiceLabel(option)];const o=el('option','',name);o.value=key;if(group){if(!groups.has(group)){const g=el('optgroup');g.label=group;n.append(g);groups.set(group,g);}groups.get(group).append(o);}else n.append(o);}n.value=String(value??'');if(n.selectedIndex<0&&n.options.length)n.selectedIndex=0;n.onchange=()=>change(n.value);return n;}
export function input(value,label,change,type='text'){const n=el('input');n.type=type;n.setAttribute('aria-label',label);if(type==='checkbox')n.checked=!!value;else n.value=value??'';if(type==='number')n.step='any';n.oninput=()=>change(type==='checkbox'?n.checked:type==='number'?Number(n.value):n.value);return n;}
const colors=elements;
const options={zone:[['hand','Hand'],['armory','Armory'],['hand-or-armory','Hand or Armory']],subElement:[['','None'],...Object.entries(subElements).filter(([id])=>id==='plant').map(([id,d])=>[id,d.name+' · '+title(d.parent)])],from:colors.filter(c=>c!=='colorless'),trigger:triggerOptions,triggerScope:['self','ally','opponent','any'],target:targetOptions,limit:['turn','summon','none'],affinity:colors,subtype:['weapon','artifact'],duration:['turn','next-turn','permanent','custom'],owner:['self','opponent'],destination:['hand','field'],operator:['gte','lte','eq','ne','gt','lt'],of:subjects,subject:subjects,stat:['atk','def','int','hp','shield','dp','count','mana:total',...colors.map(c=>'mana:'+c)],round:['floor','ceil','round','none'],get status(){return [...statusIds,...modifierConditionNames];}};
const defaults={stacks:1,zone:'hand',additionalCosts:[],who:'other',subjects:'characters',construct:false,abilities:[],attacks:[],subElement:'',overcharge:{cost:{colorless:2},bonus:2},resonance:{from:'water',bonus:1},awakening:{characterId:'avery',characterName:'Avery Obtainia',stats:{atk:1,def:1,int:1}},characterId:'avery',characterName:'Avery Obtainia',from:'water',spellMode:'',sageAura:{affinity:'water',amount:1},damageFormula:{of:'self',stat:'int',multiplier:1,add:0,min:0,max:30},scaling:{start:1,step:1,max:6},pattern:'single',crit:false,ignoreDefense:false,start:1,step:1,label:'',discardCost:{amount:1,filter:{}},canBlockResting:false,name:'',trigger:'activated',triggerScope:'self',target:'self',targetFilter:{type:'character'},condition:{all:[]},limit:'turn',cost:{colorless:1},exhaust:false,effects:[],amount:1,amounts:{colorless:1},stats:{atk:1},affinity:'light',duration:'turn',turns:2,filter:{type:'character'},destination:'hand',owner:'self',random:false,cardTypes:['skill','artifact'],id:'',bonus:0,maxTargets:1,rest:false,pierceInt:0,pierceDefense:0,attackHeal:0,attackMana:{light:1},onHit:[],requiresInt:0,text:'',production:{colorless:3},passive:'',summonDraw:0,onAttackHeal:0,guard:0,affinityAttack:0,restBlock:0,restDP:0,allyBlockDraw:false,turnMana:0,turnHeal:0,intAura:0,guardAura:0,matchAttack:0,governingStats:{int:1},onEquipHeal:0,onEquipShield:0,lowHpGuard:{hp:5,amount:1},summonRequirement:{filter:{type:'character',minStats:{atk:8}}},protections:[],atk:0,def:0,int:0,type:'character',affiliation:'',minStats:{atk:1},maxStats:{atk:10},species:'',rarity:'SSR',hp:1,add:0,multiplier:1,min:0,max:100,round:'floor',of:'self',stat:'atk',left:{of:'self',stat:'atk'},right:1,operator:'gte',subject:'self',status:'burn',present:true};
const keysFor=(kind,obj)=>{
 if(kind==='ability')return ['additionalCosts','id','name','trigger','triggerScope','target','targetFilter','condition','limit','cost','discardCost','exhaust','effects'];
 if(kind==='attack')return ['subElement','overcharge','resonance','pattern','damageFormula','scaling','crit','ignoreDefense','id','name','affinity','bonus','maxTargets','rest','pierceInt','pierceDefense','attackHeal','attackMana','onHit','condition'];
 if(kind==='card')return ['subElement','overcharge','resonance','awakening','sageAura','pattern','damageFormula','scaling','crit','ignoreDefense','canBlockResting','production','governingStats','bonus','maxTargets','pierceInt','pierceDefense','attackHeal','attackMana','onHit','atk','def','int','passive','summonDraw','onAttackHeal','guard','affinityAttack','restBlock','restDP','allyBlockDraw','turnMana','turnHeal','intAura','guardAura','matchAttack','onEquipHeal','onEquipShield','lowHpGuard','summonRequirement','protections'];
 if(kind==='additionalCost')return ['type','who','subjects','amount',...(obj.type==='stat'?['stat']:[]),'filter'];
 if(kind==='discardCost')return ['amount','filter'];
 if(kind==='filter'||kind==='targetFilter'||kind==='target')return ['type','subtype','id','affinity','affiliation','species','construct','rarity','minStats','maxStats'];
 if(['stats','minStats','maxStats','governingStats'].includes(kind))return ['atk','def','int','hp'];
 if(kind==='auraStats')return ['atk','def','int'];
 if(kind==='printedStats')return ['hp','attack','defense','intelligence','dp'];
 if(['amounts','cost','production','attackMana'].includes(kind))return colors;
 if(kind==='scaling')return ['start','step','max'];
 if(kind==='sageAura')return ['affinity','amount','stats'];
 if(kind==='formula'||kind==='damageFormula')return ['of','stat','filter','multiplier','add','round','min','max'];
 if(kind==='protection')return ['target','amount'];
 if(kind==='onHit')return obj.type==='remove-status'?['type','mode','category','id','amount',...(obj.mode==='specific'?['stacks']:[]),'requiresInt']:['id','amount','turns','requiresInt'];
 if(kind==='effect'&&obj.type==='summon-minions')return [...effectDefinitions[obj.type].fields,'abilities','attacks'];
 if(kind==='effect'&&obj.type==='remove-status')return [...effectDefinitions[obj.type].fields,...(obj.mode==='specific'?['id','stacks']:[])];
 if(kind==='effect')return effectDefinitions[obj.type]?.fields||['type','target'];
 return [...new Set([...Object.keys(obj),...Object.keys(defaults).filter(k=>k in obj)])];
};
// Keep visual preferences separate from the card data and preserve them on re-render.
const disclosureState=new WeakMap();
function disclosure(owner,key,label,open=false){const n=el('details','editor-disclosure');n.open=disclosureState.get(owner)?.[key]??open;n.append(el('summary','',label));n.ontoggle=()=>{const state=disclosureState.get(owner)||{};state[key]=n.open;disclosureState.set(owner,state);};return n;}
function field(host,label,control){const row=el('label','editor-field');row.append(el('span','',label),control);host.append(row);return row;}
const measureKinds=new Set(['auraStats','stats','printedStats','minStats','maxStats','governingStats','amounts','cost','production','attackMana']);
const formulaKinds=new Set(['stats','amounts','governingStats']);
const advancedByKind={effect:['target'],ability:['id','text'],attack:['id','pierceInt','pierceDefense','attackMana','onHit','condition'],formula:['min','max','round','filter']};
function advancedKey(kind,key,value){return (advancedByKind[kind]||[]).includes(key)||kind==='card'&&(value===0||value===false||value==='');}
function requiredKeys(kind,obj){if(kind==='ability')return ['id','trigger','effects'];if(kind==='attack')return ['id','name'];if(kind==='effect'||kind==='onHit')return obj.type==='leader-heal'?['type','amount']:['type',...Object.keys(effectTemplate(obj.type==='status'?'status:'+obj.id:obj.type))];return [];}
function settings(host,obj,changed,kind,exclude,render,advanced){
 const available=keysFor(kind,obj).filter(k=>!Object.hasOwn(obj,k)&&!exclude.includes(k)),removable=Object.keys(obj).filter(k=>!exclude.includes(k)&&!requiredKeys(kind,obj).includes(k));
 if(!advanced.length&&!available.length&&!removable.length)return;
 const more=disclosure(obj,'settings',advanced.length?'Advanced · '+advanced.length:'More Options');more.classList.add('editor-settings');host.append(more);
 if(advanced.length){const grid=el('div','editor-fields');more.append(grid);for(const key of advanced)render(grid,key,obj[key]);}
 if(available.length){const add=el('div','editor-add-option'),chooser=select(available,available[0],'Add '+(kind||'Field')+' Setting',()=>{});add.append(chooser,button('Add Setting',()=>{const key=chooser.value;obj[key]=structuredClone(Object.hasOwn(defaults,key)?defaults[key]:['cost','production','amounts','attackMana'].includes(kind)?1:0);changed(true);}));more.append(add);}
 if(removable.length){const remove=el('div','editor-add-option'),chooser=select(removable,removable[0],'Remove '+(kind||'Field')+' Setting',()=>{});remove.append(chooser,button('Remove Setting',()=>{delete obj[chooser.value];changed(true);}));more.append(remove);}
}
export function recordForm(host,obj,changed,{kind='',exclude=[],allowedEffects=null,statusAbility=false}={}){
 if(statusAbility)exclude=[...exclude,'onApply'];
 if(kind==='ability'&&obj.elementReaction)exclude=[...exclude,'name'];
 if(kind==='card'&&obj.spellMode)exclude=[...exclude,'pattern','damageFormula','scaling','crit','ignoreDefense','bonus','maxTargets','pierceInt','pierceDefense','onHit','attackHeal','attackMana',...(obj.spellMode==='mage'?['sageAura']:[])];
 if(measureKinds.has(kind)){measureForm(host,obj,changed,kind);return;}
 if(kind==='effect'&&obj.type==='summon-minions'&&!Object.hasOwn(obj,'name'))obj.name='Construct';
 const grid=el('div','editor-fields');grid.dataset.formKind=kind;host.append(grid);
 const render=(parent,key,value)=>{
  const label=['effect','onHit'].includes(kind)&&key==='id'&&{transform:'Becomes','attack-applies':'Effect applied','remove-status':'Effect to remove'}[obj.type]?{transform:'Becomes','attack-applies':'Effect applied','remove-status':'Effect to remove'}[obj.type]:kind==='effect'&&obj.type==='summon-minions'&&['hp','def','atk'].includes(key)?'Construct '+key.toUpperCase():kind==='effect'&&obj.type==='summon-minions'&&key==='name'?'Construct Name':key==='type'&&['effect','onHit'].includes(kind)?'Effect':title(key),row=el('div','editor-property');row.dataset.field=key;parent.append(row);
  const set=v=>{if(['effect','onHit'].includes(kind)&&obj.type==='remove-status'&&key==='mode'){obj.mode=v;delete obj.id;delete obj.amount;if(v==='specific'){delete obj.category;obj.id=statusIds[0];}else{obj.category||='buff';if(v==='random')obj.amount=1;}changed(true);return;}if(kind==='additionalCost'&&key==='type'){obj.type=v;if(v==='stat')obj.stat||='atk';if(v==='discard-in-play'){obj.subjects='cards';if(obj.who==='self')obj.who='other';}if(['rest','discard-in-play'].includes(v)&&obj.who==='all-allies')obj.who='other';changed(true);}else if(key==='type'&&['effect','onHit'].includes(kind)){const preserved={...(obj.target?{target:obj.target}:{}),...(obj.requiresInt?{requiresInt:obj.requiresInt}:{})};for(const k of Object.keys(obj))delete obj[k];Object.assign(obj,v==='leader-heal'?{type:v,amount:1}:effectTemplate(v),preserved);changed(true);}else{if(key==='trigger'){if(v==='on-element-hit'){obj.elementReaction=structuredClone(reactionAbility('true-light').elementReaction);obj.target='self';obj.limit='none';}else delete obj.elementReaction;}obj[key]=v;changed(kind==='ability'&&['trigger','target'].includes(key));}};
  if(key==='elementReaction'){reactionConditionForm(row,value,structural=>{obj.name=reactionName(value);changed(structural);});}
  else if(key==='trigger'&&obj.elementReaction){row.append(el('p','editor-note','Automatic after matching damage.'));}
  else if(key==='condition'){const group=el('fieldset','editor-condition');group.append(el('legend','',label));row.append(group);conditionForm(group,value,(v,structural=true)=>{obj[key]=v;changed(structural);});}
  else if(key==='duration'){field(row,label,select([['turn','End of This Turn'],['next-turn','Start of Your Next Turn'],['permanent','Permanent'],['custom','Turns']],typeof value==='object'?'custom':value,label,v=>{obj[key]=v==='custom'?{turns:2}:v;changed(true);}));if(typeof value==='object')field(row,'Turns',input(value.turns,'Duration Turns',n=>{value.turns=Math.max(1,Math.floor(n));changed(false);},'number'));}
  else if(key==='amount'&&kind==='additionalCost'){const n=input(value,label,set,'number');n.min='1';n.max='24';n.step='1';field(row,label,n);}
  else if(key==='amount'&&kind==='discardCost'){const n=input(value,label,set,'number');n.min='1';n.max='5';n.step='1';field(row,label,n);}
  else if(key==='amount'&&obj.type==='remove-status'){const n=input(value,'Number to Remove',v=>{obj.amount=Math.max(1,Math.min(20,Math.trunc(Number(v)||1)));changed(false);},'number');n.min='1';n.max='20';n.step='1';field(row,'How many',n);}
  else if(key==='amount'&&(typeof value==='number'||value&&typeof value==='object'))amountField(row,label,value,set,()=>changed(true));
  else if(['species','affiliation'].includes(key)&&typeof value==='string'){
   const names=identityVocabulary()[key==='species'?'species':'affiliations'],custom=input(value,label+' Custom Value',set),chooser=select([['','Any'],...names,['@custom','Custom…']],names.includes(value)?value:value?'@custom':'',label,v=>{custom.closest('label').hidden=v!=='@custom';if(v!=='@custom')set(v);else custom.focus();});custom.placeholder='Custom '+label.toLowerCase();field(row,label,chooser);const customRow=field(row,'Custom '+label,custom);customRow.hidden=names.includes(value)||!value;
  }
  else if(Array.isArray(value))arrayForm(row,key,value,structural=>changed(structural),{target:kind==='ability'?obj.target||'self':key==='onHit'?'enemy':'self',summarize:true,allowed:kind==='ability'&&key==='effects'?(obj.elementReaction?reactionOutcomeTypes:statusAbility&&obj.trigger==='while-active'?whileActiveEffectTypes:obj.trigger==='while-active'?cardWhileActiveEffectTypes:(allowedEffects||effectOptions).filter(t=>!passiveEffectTypes.includes(t))):allowedEffects,ability:kind==='ability'?obj:null,statusAbility});
  else if(value&&typeof value==='object'){const group=el('fieldset','editor-group');group.append(el('legend','',label));row.append(group);recordForm(group,value,structural=>changed(structural),{kind:(kind==='sageAura'||obj.type==='stat-aura')&&key==='stats'?'auraStats':key});}
  else{
   let choices=options[key];if(obj.type==='remove-status'&&key==='mode')choices=removalModes;if(obj.type==='remove-status'&&key==='category')choices=removalCategories;if(key==='id'&&['effect','onHit'].includes(kind)&&['remove-status','attack-applies','transform'].includes(obj.type))choices=statusIds.map(id=>[id,'['+statusCodex[id].name+']']);if(kind==='additionalCost'){if(key==='type')choices=[['rest','Rest Active Allies'],['hp','Pay HP'],['stat','Reduce a Stat'],['discard-in-play','Discard From Play']];if(key==='who')choices=[...(obj.type==='discard-in-play'?[]:[['self','Self']]),['other','Other Ally'],['ally','Any Ally'],...(['hp','stat'].includes(obj.type)?[['all-allies','All Eligible Allies']]:[])];if(key==='subjects')choices=[['characters','Characters (Including Constructs)'],['constructs','Constructs Only'],['cards','All Field Cards']];if(key==='stat')choices=['atk','def','int','hp'];}if(kind==='damageFormula'&&key==='of')choices=['self','target','leader','opponent-leader','district','opponent-district'];if(key==='affinity'&&kind==='effect'&&obj.type==='damage')choices=[['','Use Source Element'],...colors];if(key==='affinity'&&kind==='effect'&&['attack-damage-taken','attack-applies','transform'].includes(obj.type))choices=[['','Any element'],...colors];if(key==='stat'&&kind!=='additionalCost')choices=(kind==='damageFormula'?['atk','def','int','hp']:options.stat).map(stat=>[stat,stat.startsWith('mana:')?title(stat.slice(5))+' Mana':stat==='count'?'Card Count':stat==='shield'?'Shield':title(stat)]);if(key==='owner')choices=obj.type==='mill'?[['self','Your Deck'],['opponent','Opponent’s Deck']]:[['self','Your Hand'],['opponent','Opponent’s Hand']];if(key==='destination')choices=[['hand','Into Your Hand'],['field','Into Play (No Cast Cost)']];if(key==='id'&&obj.type==='status')choices=statusIds.map(id=>[id,statusCodex[id].name]);if(key==='pattern')choices=attackPatterns.map(([id,name])=>[id,name]);if(key==='type'&&kind!=='additionalCost')choices=['filter','target','targetFilter'].includes(kind)?[['character','Character'],['district','District'],['location','Location'],['skill','Skill'],['equipment','Equipment']]:kind==='onHit'?[['leader-heal','Heal Leader'],...codexChoices()]:effectChoices().filter(([id])=>!allowedEffects||allowedEffects.includes(id.split(':')[0]));if(key==='target'&&kind==='ability'&&obj.elementReaction)choices=[['self','Inflictor (Attacking Character)'],['enemy','Damaged Opponent']];if(key==='target'&&kind==='onHit')choices=[['','Same as the ability'],['self','Self / equipped character'],['leader','Your leader']];if(key==='target'&&kind==='effect')choices=[['','Same as the ability',''],...targetGroups.flatMap(([group,items])=>items.map(([id,label])=>[id,statusAbility&&id==='self'?'The affected card':label,group]))];if(key==='passive')choices=[['','No Automatic Healing'],['heal','Restore 1 HP Each Turn']];if(key==='limit')choices=statusAbility?[['none','Every time it happens'],['turn','Once per turn']]:[['turn','Once Per Turn'],['summon','Once Per Summon'],['none','No Use Limit']];if(key==='round')choices=[['floor','Round Down'],['ceil','Round Up'],['round','Nearest Whole Number'],['none','Keep Decimals']];if(key==='triggerScope')choices=[['self','This Card / Its Character'],['ally','Your Side'],['opponent','Opponent’s Side'],['any','Either Side']];
   field(row,label,choices?select(choices,key==='type'&&obj.type==='status'?'status:'+obj.id:value,label,set):input(value,label,set,typeof value==='boolean'?'checkbox':typeof value==='number'?'number':'text'));
  }
 };
 let stackRow=null;if(kind==='effect'&&statusAbility){exclude=[...exclude,'perStack'];if(typeof obj.amount==='number'){const toggle=input(!!obj.perStack,'Multiply by stacks',v=>{if(v)obj.perStack=true;else delete obj.perStack;changed(true);},'checkbox');stackRow=el('label','editor-field editor-stack-toggle');stackRow.append(toggle,el('span','',' Multiply the amount by the effect’s stacks (X)'));}}
 if(kind==='effect'||kind==='onHit'){const key=obj.type==='status'?'status:'+obj.id:obj.type;if(key!=='leader-heal'){const note=el('p','editor-note editor-effect-purpose');formatText(note,obj.type==='status'?'['+(statusCodex[obj.id]?.name||obj.id)+']: '+(statusCodex[obj.id]?.description||''):effectPurposes[obj.type]||effectDescription(key));grid.append(note);if(obj.type==='status'){const edit=button('Edit ['+statusCodex[obj.id].name+'] definition',()=>host.dispatchEvent(new CustomEvent('editor-open-effect',{bubbles:true,detail:obj.id})),'editor-small');grid.append(edit);}else if(obj.type==='buff'&&statusCodex[statusIdFromName(obj.label)])grid.append(el('p','editor-note','Effect Name is a display label only. Choose Apply ['+statusCodex[statusIdFromName(obj.label)].name+'] to use its stats and triggered abilities.'));}if(obj.type==='status'){exclude=[...exclude,'id',...(statusRules(obj.id).noStacks?['amount']:[]),'turns'];
  // Each named effect has its own duration; a card can still choose its own turns.
  const duration=statusDuration(obj.id),row=el('div','editor-property editor-status-duration');row.dataset.field='turns';
  if(duration==='permanent'){delete obj.turns;row.append(el('p','editor-note','Lasts: permanent until another effect removes it. Change this on the effect’s page.'));}
  else{field(row,'Lasts',select([['effect','Effect’s duration · '+duration+' turn'+(duration===1?'':'s')],['custom','Custom turns']],obj.turns===undefined?'effect':'custom','Status Duration',v=>{if(v==='effect')delete obj.turns;else obj.turns=duration;changed(true);}));if(obj.turns!==undefined){const n=input(obj.turns,'Turns',v=>{obj.turns=Math.max(1,Math.min(20,Math.trunc(Number(v)||1)));changed(false);},'number');n.min='1';n.max='20';n.step='1';field(row,'Turns',n);}}
  grid.append(row);}}
 if(kind==='effect'&&obj.type==='summon-minions'){constructPreview(grid,obj,fn=>{const notify=changed;changed=structural=>{fn();notify(structural);};});const tools=el('div','editor-row-actions');if(!obj.abilities)tools.append(button('+ Construct Effect',()=>{obj.abilities=[{id:'construct-effect',trigger:'activated',target:'self',limit:'turn',effects:[effectTemplate('heal')]}];changed(true);}));if(!obj.attacks)tools.append(button('+ Construct Attack',()=>{obj.attacks=[{id:'construct-strike',name:'Construct Strike',affinity:'colorless',bonus:1}];changed(true);}));grid.append(tools);}
 const keys=[...new Set([...keysFor(kind,obj),...Object.keys(obj)])].filter(k=>Object.hasOwn(obj,k)&&!exclude.includes(k)),advanced=keys.filter(k=>advancedKey(kind,k,obj[k]));
 const visible=keys.filter(k=>!advanced.includes(k));

 if(kind==='attack'||kind==='skill-attack'){
  // Same layout as abilities: what it does, who it hits, what it needs, then optional extras.
  const skill=kind==='skill-attack',step=(number,heading,note)=>{const section=el('fieldset','editor-guide-step');section.dataset.step=number;const legend=el('legend');legend.append(el('span','editor-step-number',number),heading);section.append(legend);if(note)section.append(el('small','editor-note',note));grid.append(section);return section;};
  const what=step('1','What does the attack do?'),reach=step('2','Who does it hit?'),need=step('3','What does it need?'),extrasStep=step('4','Optional extras','Add only what this attack uses. Remove any with ×.');
  if(!skill){render(what,'name',obj.name??'');field(what,'Element',select(colors.map(c=>[c,title(c)]),obj.affinity||'colorless','Attack Element',v=>{obj.affinity=v;changed(true);}));}
  const source=obj.fixedDamage?'fixed':obj.scaling?'scaling':obj.damageFormula?(obj.damageFormula.of==='target'?'target:':'')+obj.damageFormula.stat:'atk';
  field(what,'Damage based on',select(damageSources,source,'Damage Source',value=>{delete obj.scaling;delete obj.damageFormula;delete obj.fixedDamage;if(value==='fixed')obj.fixedDamage=true;else if(value==='scaling')obj.scaling={start:1,step:1,max:6};else if(value!=='atk'){const parts=value.split(':');obj.damageFormula={of:parts.length>1?'target':'self',stat:parts.at(-1),multiplier:1,min:0,max:30};}changed(true);}));
  const bonus=input(obj.bonus??0,'Bonus Damage',v=>{obj.bonus=Math.trunc(Number(v)||0);changed(false);},'number');bonus.step='1';field(what,obj.fixedDamage?'Damage':'Bonus damage (+ or −)',bonus);
  if(obj.damageFormula)render(what,'damageFormula',obj.damageFormula);
  if(obj.scaling)render(what,'scaling',obj.scaling);
  const pattern=obj.pattern||'single',patternInfo=attackPatterns.find(([id])=>id===pattern);
  field(reach,'Pattern',select(attackPatterns.map(([id,label])=>[id,label]),pattern,'Attack Pattern',v=>{obj.pattern=v;if(['cleave','random-enemies'].includes(v)&&!(obj.maxTargets>1))obj.maxTargets=2;changed(true);}));
  if(obj.targeted&&pattern!=='single'){obj.pattern='single';}
  if(['single','cleave','random-enemies'].includes(pattern)&&!obj.targeted){const count=input(obj.maxTargets||1,'Maximum Recipients',v=>{const n=Math.max(1,Math.min(24,Math.trunc(Number(v)||1)));if(n>1)obj.maxTargets=n;else delete obj.maxTargets;changed(false);},'number');count.min='1';count.max='24';count.step='1';field(reach,'Recipients',count);}
  if(obj.targeted)reach.append(el('p','editor-note','You choose one non-leader enemy character or location; it cannot be redirected.'));
  else if(patternInfo)reach.append(el('p','editor-note',pattern==='single'&&(obj.maxTargets||1)>1?'The defending player chooses up to '+obj.maxTargets+' distinct recipients.':patternInfo[2]));
  const restRow=el('label','editor-field editor-stack-toggle'),restBox=input(!!obj.rest,'Rest After Attacking',v=>{if(v)obj.rest=true;else delete obj.rest;changed(false);},'checkbox');restRow.append(restBox,el('span','',' The attacker rests after this attack'));need.append(restRow);
  if(obj.condition)render(need,'condition',obj.condition);else need.append(button('+ Only if… (condition)',()=>{obj.condition={all:[]};changed(true);},'editor-soft'));
  const extras=[
   ['attackCost','Mana cost','Mana paid to declare this attack. Attacks without one are free.',{colorless:1}],
   ['targeted','Attacker picks the target','You choose a non-leader enemy character or location; the defender cannot redirect it.',true],
   ['overcharge','Overcharge','Pay extra mana when attacking for bonus damage.',{cost:{colorless:2},bonus:2}],
   ['resonance','Element resonance (element buff)','Bonus damage when you attacked with another element earlier this turn.',{from:'water',bonus:1}],
   ['subElement','Sub-element','Adds a sub-element’s extra rule to the attack.','plant'],
   ['crit','Crit roll','Roll a visible die and add the result to every hit.',true],
   ['ignoreDefense','Ignore DEF','The recipient’s DEF does not reduce this attack.',true],
   ['pierceDefense','Ignore some DEF','Ignore this much of the recipient’s DEF.',1],
   ['pierceInt','INT check','Ignore DEF when the attacker has at least this much INT.',5],
   ['onHit','After dealing damage','Effects applied to each recipient that takes damage.',[{type:'status',id:'burn',amount:1,turns:2}]],
   ['attackHeal','Heal after attacking','The attacker restores HP after the attack.',1],
   ['attackMana','Mana when attacking','Create mana when the attack is declared.',{light:1}]
  ];
  for(const [key,label,note]of extras){
   if(!Object.hasOwn(obj,key))continue;
   const box=el('section','editor-extra-rule'),head=el('div','editor-extra-head');head.append(el('strong','',label),button('× Remove',()=>{delete obj[key];changed(true);},'editor-chip-remove'));box.append(head,el('p','editor-note',note));
   const value=obj[key],num=(label,get,set,min=0)=>{const n=input(get(),label,v=>{set(Math.max(min,Math.trunc(Number(v)||0)));changed(false);},'number');n.min=String(min);n.step='1';field(box,label,n);};
   if(key==='attackCost'){const cost=el('div','editor-group');cost.append(el('span','editor-field-label','Mana to attack'));box.append(cost);measureForm(cost,value,changed,'cost');}
   else if(key==='overcharge'){value.cost??={colorless:1};const cost=el('div','editor-group');cost.append(el('span','editor-field-label','Extra mana'));box.append(cost);measureForm(cost,value.cost,changed,'cost');num('+ Damage',()=>value.bonus??0,v=>value.bonus=v);}
   else if(key==='resonance'){field(box,'After an attack of',select(colors.filter(c=>c!=='colorless').map(c=>[c,title(c)]),value.from,'Resonance Element',v=>{value.from=v;changed(true);}));num('+ Damage',()=>value.bonus??0,v=>value.bonus=v);}
   else if(['pierceDefense','pierceInt','attackHeal'].includes(key))num({pierceDefense:'DEF ignored',pierceInt:'INT needed',attackHeal:'HP restored'}[key],()=>obj[key],v=>obj[key]=v,key==='attackHeal'?1:0);
   else if(typeof value!=='boolean')render(box,key,value);
   extrasStep.append(box);
  }
  const missing=extras.filter(([key])=>!Object.hasOwn(obj,key));
  if(missing.length){const tools=el('div','editor-common-tools');for(const [key,label,,initial]of missing)tools.append(button('+ '+label,()=>{obj[key]=structuredClone(initial);changed(true);},'editor-soft'));extrasStep.append(tools);}
  const result=el('div','editor-result-preview');grid.append(result);
  const paintResult=()=>{result.replaceChildren(el('span','editor-result-label','Card reads'));const p=el('p','editor-effect-sentence tcg-inspect-actions');formatText(p,attackText(obj));result.append(p);};paintResult();
  if(!skill){const more=disclosure(obj,'attack-advanced','Advanced');more.classList.add('editor-settings');render(more,'id',obj.id);host.append(more);}
  const notify=changed;changed=structural=>{paintResult();notify(structural);};
  return;
 }
 if(kind==='ability'){
  // Four plain questions: when, cost, who, what. Each answer is restated in words.
  const status=!!statusAbility,step=(number,title,note)=>{const section=el('fieldset','editor-guide-step');section.dataset.step=number;const legend=el('legend');legend.append(el('span','editor-step-number',number),title);section.append(legend);if(note)section.append(el('small','editor-note',note));grid.append(section);return section;};
  const header=el('div','editor-ability-chips');
  const paintHeader=()=>{header.replaceChildren(triggerChip(obj,{status}),targetChip(obj.target||'self',{status,trigger:obj.trigger}));};paintHeader();
  const passive=status&&obj.trigger==='while-active';
  const when=step('1','When does it happen?'),cost=status?null:step('2','What does it cost?'),who=passive?el('div'):step(status?'2':'3','Who does it affect?'),effects=step(passive?'2':status?'3':'4',passive?'What is always true?':'What happens?',passive?'These stay on for the affected card as long as the effect lasts.':'Steps resolve from top to bottom.');
  if(obj.elementReaction)render(when,'elementReaction',obj.elementReaction);
  if(visible.includes('name')||!status)render(when,'name',obj.name??'');
  const triggerRow=el('div','editor-when-row');when.append(triggerRow);
  if(obj.elementReaction)field(triggerRow,'Who sets it off?',select([['self','This card’s hits (or its holder’s)'],['ally','Any ally’s hits']],obj.triggerScope||'self','Reaction Trigger Scope',v=>{if(v==='self')delete obj.triggerScope;else obj.triggerScope=v;changed(true);}));
  else{
   const groups=[...(status?[statusTriggerGroup]:[cardAuraGroup]),...triggerGroups.map(([group,items])=>[group,items.filter(([id])=>!status||!manualTriggers.has(id)&&id!=='on-element-hit')])].filter(([,items])=>items.length),known=new Set(groups.flatMap(([,items])=>items.map(([id])=>id)));
   const choices=[...groups.flatMap(([group,items])=>items.map(([id,label])=>[id,label,group])),...triggerOptions.filter(id=>!known.has(id)&&(!status||!manualTriggers.has(id)&&id!=='on-element-hit')).map(id=>[id,choiceLabel(id),'Other'])];
   if(status&&manualTriggers.has(obj.trigger||'activated'))obj.trigger='turn-start';
   field(triggerRow,'Trigger',select(choices,obj.trigger||'activated','Trigger',v=>{if(v==='on-element-hit'){obj.elementReaction=structuredClone(reactionAbility('true-light').elementReaction);obj.target='self';obj.limit='none';}else delete obj.elementReaction;const wasPassive=obj.trigger==='while-active';if(!elementTriggers.includes(v))delete obj.triggerElement;if(v!=='on-damage'){delete obj.damageSource;delete obj.minDamage;delete obj.triggerStatus;}if(v==='while-active'&&!status){obj.target='all-allies';obj.limit='none';delete obj.triggerScope;delete obj.cost;delete obj.exhaust;delete obj.resting;obj.effects=[effectTemplate('stat-aura')];}else if(v==='while-active'){obj.target='self';obj.limit='none';delete obj.triggerScope;delete obj.onApply;delete obj.resting;obj.effects=(obj.effects||[]).filter(e=>whileActiveEffectTypes.includes(e.type)).map(e=>{const{duration,...rest}=e;return rest;});if(!obj.effects.length)obj.effects=[effectTemplate('prevent-actions')];}else if(wasPassive){obj.effects=(obj.effects||[]).filter(e=>!passiveEffectTypes.includes(e.type));if(!status&&obj.target==='all-allies')obj.target='self';if(!obj.effects.length)obj.effects=[effectTemplate('damage')];}obj.trigger=v;if(manualTriggers.has(v))delete obj.triggerScope;if(['on-summon','on-play'].includes(v))obj.limit='summon';changed(true);}));
   if(!manualTriggers.has(obj.trigger||'activated')&&!['on-element-hit','on-incoming-attack','while-active'].includes(obj.trigger)){
    const scope=select(scopeChoices.map(([id,label])=>[id,status&&id==='self'?'The affected card':label]),obj.triggerScope||'self','Who sets it off',v=>{if(v==='self')delete obj.triggerScope;else obj.triggerScope=v;changed(true);});
    field(triggerRow,'Who sets it off?',scope);
   }
  }
  if(!obj.elementReaction&&obj.trigger!=='while-active')field(triggerRow,'While resting',select(restingChoices,obj.resting||'','While Resting',v=>{if(v)obj.resting=v;else delete obj.resting;changed(true);}));
  // Narrow combat triggers: which element, where damage came from, how much.
  if(elementTriggers.includes(obj.trigger)&&!obj.elementReaction){
   const filters=el('div','editor-when-row editor-trigger-filters');when.append(filters);
   field(filters,obj.trigger==='on-damage'?'Damage element':'Attack element',select([['','Any element'],...filterElements.map(e=>[e,title(e)])],obj.triggerElement||'','Trigger Element',v=>{if(v)obj.triggerElement=v;else delete obj.triggerElement;changed(true);}));
   if(obj.trigger==='on-damage'){
    field(filters,'Damage from',select(damageFrom,obj.damageSource||'','Damage Source',v=>{if(v)obj.damageSource=v;else delete obj.damageSource;changed(true);}));
    const least=input(obj.minDamage||0,'Minimum Damage',v=>{const n=Math.max(0,Math.min(99,Math.trunc(Number(v)||0)));if(n)obj.minDamage=n;else delete obj.minDamage;changed(false);},'number');least.min='0';least.max='99';least.step='1';field(filters,'At least (0 = any amount)',least);
    field(filters,'Only if it has',select([['','No effect needed'],...statusIds.map(id=>[id,'['+statusCodex[id].name+']'])],obj.triggerStatus||'','Required Effect',v=>{if(v)obj.triggerStatus=v;else delete obj.triggerStatus;changed(true);}));
   }
  }
  const sentence=el('p','editor-plain-sentence');when.append(sentence);
  if(status&&!passive&&obj.trigger!=='on-status-applied'){const apply=el('label','editor-field');apply.append(input(!!obj.onApply,'Also when applied',v=>{if(v)obj.onApply=true;else delete obj.onApply;changed(true);},'checkbox'),el('span','','Also when this effect is applied or refreshed (shares its use limit)'));when.append(apply);}
  const paintSentence=()=>{sentence.replaceChildren(el('strong','','▶ '+triggerSentence(obj,{status})),el('span','',' · Started by: '+initiatorText(obj,{status})));};paintSentence();
  const limits=el('div','editor-when-row');if(!passive)when.append(limits);render(limits,'limit',obj.limit||(['on-summon','on-play'].includes(obj.trigger)?'summon':status?'none':defaults.limit));
  if(passive){}else if(obj.condition)render(when,'condition',obj.condition);else when.append(button('+ Only if… (condition)',()=>{obj.condition={all:[]};changed(true);},'editor-soft'));
  if(cost){
   for(const key of ['cost','discardCost','additionalCosts','exhaust'])if(visible.includes(key))render(cost,key,obj[key]);
   const tools=el('div','editor-common-tools');
   if(!obj.cost)tools.append(button('+ Mana',()=>{obj.cost={colorless:1};changed(true);},'editor-soft'));
   if(!obj.discardCost)tools.append(button('+ Discard a card',()=>{obj.discardCost={amount:1,filter:{}};changed(true);},'editor-soft'));
   if(!Object.hasOwn(obj,'exhaust'))tools.append(button('+ Rest this character',()=>{obj.exhaust=true;changed(true);},'editor-soft'));
   if(!obj.additionalCosts)tools.append(button('+ Other cost (HP, sacrifice…)',()=>{obj.additionalCosts=[{type:'rest',who:'other',subjects:'characters',amount:1}];changed(true);},'editor-soft'));
   if(!manaTotal(obj.cost)&&!obj.discardCost&&!obj.additionalCosts?.length&&!obj.exhaust)cost.append(el('p','editor-free-note','Free — nothing to pay.'));
   cost.append(tools);
  }
  const targetRow=el('div','editor-when-row');who.append(targetRow);
  if(obj.elementReaction)field(targetRow,'Affects',select([['self','Inflictor (this attacking character)'],['enemy','The damaged opponent']],obj.target||'self','Affects',v=>{obj.target=v;changed(true);}));
  else{
   const groups=targetGroups.map(([group,items])=>[group,items.filter(([id])=>!(manualTriggers.has(obj.trigger||'activated')&&id==='event-target'))]),choices=groups.flatMap(([group,items])=>items.map(([id,label])=>[id,status&&id==='self'?'The affected card':label,group]));
   field(targetRow,'Affects',select(choices,obj.target||'self','Affects',v=>{obj.target=v;changed(true);}));
  }
  const info=targetInfo(obj.target||'self',{status,trigger:obj.trigger}),detail=el('p','editor-target-detail');detail.dataset.side=info.side;detail.append(targetChip(obj.target||'self',{status,trigger:obj.trigger}),el('span','',' '+info.detail));who.append(detail);
  if(visible.includes('targetFilter'))render(who,'targetFilter',obj.targetFilter);else if(!obj.elementReaction&&!['self','leader','district'].includes(obj.target||'self'))who.append(button('+ Only affect cards that match…',()=>{obj.targetFilter={type:'character'};changed(true);},'editor-soft'));
  obj.effects||=[];render(effects,'effects',obj.effects);
  const result=el('div','editor-result-preview');grid.append(result);
  const paintResult=()=>{result.replaceChildren(el('span','editor-result-label',status?'Explanation reads':'Card reads'));const p=el('p','editor-effect-sentence tcg-inspect-actions');formatText(p,status?triggerSentence(obj,{status})+': '+statusWording(abilityText(obj)):abilityText(obj));result.append(p);};paintResult();
  const notify=changed;changed=structural=>{paintResult();paintSentence();paintHeader();notify(structural);};
  for(const key of visible)if(!['elementReaction','name','trigger','triggerScope','triggerElement','damageSource','minDamage','triggerStatus','condition','limit','cost','discardCost','additionalCosts','exhaust','effects','target','targetFilter','resting'].includes(key))render(who,key,obj[key]);
 }else for(const key of visible)render(grid,key,obj[key]);
 if(stackRow)grid.append(stackRow);
 settings(host,obj,changed,kind,exclude,render,advanced);
}
function manaCostForm(host,obj,changed){
 // Only non-zero mana appears; add colors as needed so the cost reads like the card.
 const strip=el('div','editor-mana-chips');host.append(strip);
 const used=colors.filter(color=>(obj[color]||0)>0);
 if(!used.length)strip.append(el('span','editor-free-note','No mana'));
 for(const color of used){const chip=el('label','editor-mana-chip mana-'+color),n=input(obj[color],title(color)+' Mana',v=>{obj[color]=Math.max(0,Math.floor(v)||0);changed(false);},'number');n.min='0';n.step='1';chip.append(el('span','editor-mana-dot mana-dot-'+color),n,el('span','',title(color)));chip.append(button('×',()=>{delete obj[color];changed(true);},'editor-chip-remove'));strip.append(chip);}
 const free=colors.filter(color=>!used.includes(color));if(free.length){const add=select([['','+ Add mana…'],...free.map(c=>[c,title(c)])],'','Add Mana Color',v=>{if(!v)return;obj[v]=1;changed(true);});add.classList.add('editor-mana-add');strip.append(add);}
}
function measureForm(host,obj,changed,kind){
 if(kind==='cost'){manaCostForm(host,obj,changed);return;}
 const strip=el('div','editor-measures');strip.dataset.measureKind=kind;host.append(strip);
 for(const [key,value]of kind==='cost'?colors.map(color=>[color,obj[color]||0]):Object.entries(obj)){
  const chip=el('div','editor-measure');strip.append(chip);if(formulaKinds.has(kind))amountField(chip,title(key),value,v=>{obj[key]=v;changed(false);},()=>changed(true));else field(chip,title(key),input(value,title(key)+' Value',n=>{obj[key]=n;changed(false);},'number'));
 }
 if(kind==='cost'){for(const n of strip.querySelectorAll('input')){n.min='0';n.step='1';}strip.classList.add('editor-mana-cost-grid');return;}
 const available=keysFor(kind,obj).filter(k=>!Object.hasOwn(obj,k));
 if(available.length){const more=disclosure(obj,'add-measure','+ '+(['cost','amounts','production','attackMana'].includes(kind)?'Mana':'Stat'));more.classList.add('editor-measure-menu');const chooser=select(available,available[0],'Add '+title(kind),()=>{});more.append(chooser,button('Add',()=>{obj[chooser.value]=0;changed(true);}));strip.append(more);}
 if(Object.keys(obj).length){const more=disclosure(obj,'remove-measure','−');more.classList.add('editor-measure-menu');const chooser=select(Object.keys(obj),Object.keys(obj)[0],'Remove '+title(kind),()=>{});more.append(chooser,button('Remove',()=>{delete obj[chooser.value];changed(true);}));strip.append(more);}
}
function amountField(host,label,value,set,refresh){
 const group=el('div','editor-amount');host.append(group);
 if(typeof value==='number'){
  field(group,label,input(value,label+' Value',set,'number'));const fx=button('fx',()=>{set({of:'self',stat:'atk',multiplier:1,add:0,min:0,round:'floor'});refresh();},'editor-formula-toggle');fx.setAttribute('aria-label','Use Formula for '+label);fx.title='Calculate this value from stats, mana or card counts';group.append(fx);
 }else{
  const heading=el('div','editor-formula-heading');heading.append(el('span','',label+' · Calculated Value'),button('Use Number',()=>{set(1);refresh();}));group.append(heading);const formula=el('div','editor-formula');group.append(formula);recordForm(formula,value,structural=>{set(value);if(structural)refresh();},{kind:'formula'});
 }
}
function modernCondition(c){if(c.stat||c.minAllies){const list=[];if(c.stat)list.push({left:{of:'self',stat:c.stat},operator:'gte',right:c.gte});if(c.minAllies)list.push({left:{of:'allies',stat:'count'},operator:'gte',right:c.minAllies});const extra=Object.fromEntries(Object.entries(c).filter(([key])=>!['stat','gte','minAllies'].includes(key)));if(Object.keys(extra).length)list.push(extra);return list.length===1?list[0]:{all:list};}return c;}
export function conditionForm(host,condition,changed){
 const c=modernCondition(condition||{all:[]}),mode=c.all?'all':c.any?'any':c.not?'not':c.filter?'filter':c.status?'status':c.reaction?'reaction':restingCondition(c)?'card-state':'compare';
 host.append(select([['all','Meet ALL of These'],['any','Meet ANY of These'],['not','Must NOT Match'],['card-state','Card Is Resting / Active'],['compare','Compare Stats / Values'],['filter','Match Card Properties'],['status','Check a Status'],['reaction','Element Reaction']],mode,'Condition Type',v=>changed(v==='all'||v==='any'?{[v]:[]}:v==='not'?{not:{left:{of:'self',stat:'atk'},operator:'gte',right:1}}:v==='filter'?{subject:'self',filter:{type:'character'}}:v==='status'?{subject:'self',status:'burn',present:true}:v==='reaction'?{reaction:'true-light'}:v==='card-state'?{left:{of:'target',stat:'rested'},operator:'eq',right:1}:{left:{of:'self',stat:'atk'},operator:'gte',right:1})));
 if(mode==='all'||mode==='any'){
  c[mode].forEach((child,i)=>{const group=el('div','editor-condition-child');host.append(group);conditionForm(group,child,(v,structural=true)=>{c[mode][i]=v;changed(c,structural);});group.append(button('Remove Condition',()=>{c[mode].splice(i,1);changed(c);}));});
  host.append(button('+ Condition',()=>{c[mode].push({left:{of:'self',stat:'atk'},operator:'gte',right:1});changed(c);}));
 }else if(mode==='card-state'){const state=restingCondition(c);const update=(subject,resting)=>changed({left:{of:subject,stat:'rested'},operator:'eq',right:resting?1:0});field(host,'Card',select([['self','This Character'],['target','Chosen Target']],state.subject,'Card to Check',v=>update(v,state.resting)));field(host,'Must Be',select([['resting','Resting'],['active','Active']],state.resting?'resting':'active','Required Card State',v=>update(state.subject,v==='resting')));host.append(el('p','editor-note',state.resting?'Choose a resting card. An unrest effect lets it act again, but does not reset once-per-turn limits or remove Frozen.':'Choose a card that is active, rather than resting.'));}
 else if(mode==='reaction'){host.append(select([['true-light','True Light'],['lightning','Lightning'],['glass','Glass'],['ice','Ice'],['wildfire','Wildfire'],['mud','Mud']],c.reaction,'Element Reaction',v=>{c.reaction=v;changed(c,false);}));}
 else if(mode==='not')conditionForm(host,c.not,(v,structural=true)=>{c.not=v;changed(c,structural);});
 else if(mode==='compare'){
  const line=el('div','editor-comparison');host.append(line);amountField(line,'Compare',c.left??0,v=>{c.left=v;changed(c,false);},()=>changed(c));line.append(select(['gte','lte','eq','ne','gt','lt'],c.operator||'gte','Comparison',v=>{c.operator=v;changed(c,false);}));amountField(line,'Against',c.right??0,v=>{c.right=v;changed(c,false);},()=>changed(c));
 }else recordForm(host,c,structural=>changed(c,structural));
}
export function arrayForm(host,key,list,changed,{target='self',summarize=true,allowed=null,ability=null,statusAbility=false}={}){
 const group=el('fieldset','editor-array');group.append(el('legend','',title(key)));host.append(group);
 if(key==='actions'||key==='ids'){const strip=el('div','editor-check-strip');group.append(strip);const items=key==='actions'?[['attack','Attacking'],['block','Blocking'],['abilities','Using abilities'],['triggers','Its abilities triggering'],['rest','Resting']]:statusIds.map(id=>[id,'['+statusCodex[id].name+']']);for(const [id,label]of items)field(strip,label,input(list.includes(id),label,on=>{if(on&&!list.includes(id))list.push(id);else if(!on&&list.includes(id))list.splice(list.indexOf(id),1);changed(false);},'checkbox'));return;}
 if(key==='cardTypes'){const strip=el('div','editor-check-strip');group.append(strip);for(const type of ['skill','weapon','artifact'])field(strip,title(type),input(list.includes(type),title(type)+' Attachment',on=>{if(on&&!list.includes(type))list.push(type);else if(!on&&list.includes(type))list.splice(list.indexOf(type),1);changed(false);},'checkbox'));return;}
 list.forEach((item,index)=>{
  const name=key==='additionalCosts'?({rest:'Rest Allies',hp:'Pay HP',stat:'Reduce Stat','discard-in-play':'Discard From Play'}[item.type]||'Additional')+' Cost':key==='abilities'?(item.name||triggerLabel(item.trigger)+' Effect'):key==='attacks'?(item.name||'Attack'):effectLabel(item.type||key),entry=disclosure(item,'effect',name+' '+(index+1),true);entry.classList.add('editor-array-entry');group.append(entry);if(key==='effects'){const order=el('div','editor-effect-order');order.append(el('small','',index===0?'Step 1':'Then · step '+(index+1)));if(ability)order.append(infoChip(effectTargetInfo(item,ability,{status:statusAbility})));entry.append(order);}
  const tools=el('details','editor-action-menu');tools.append(el('summary','','⋯'));const actions=el('div');actions.append(button('Move Up',()=>{if(index){[list[index-1],list[index]]=[list[index],list[index-1]];changed(true);}}),button('Move Down',()=>{if(index<list.length-1){[list[index+1],list[index]]=[list[index],list[index+1]];changed(true);}}),button('Duplicate',()=>{const copy=structuredClone(item);if(copy.id&&copy.type!=='status')copy.id+='-copy-'+Date.now().toString(36);list.splice(index+1,0,copy);changed(true);}),button('Remove',()=>{list.splice(index,1);changed(true);}));tools.append(actions);entry.append(tools);
  const summary=el('p','editor-effect-sentence tcg-inspect-actions'),paint=()=>{summary.replaceChildren();formatText(summary,key==='onHit'?attackText({bonus:0,onHit:[item]}).replace(/^Deal ATK \+ 0\. /,''):abilityText({target,effects:[item]}));};if(summarize&&['effects','onHit'].includes(key)){paint();entry.append(summary);}
  const update=structural=>{if(!structural&&summarize&&['effects','onHit'].includes(key))paint();changed(structural);};
  if(typeof item==='object')recordForm(entry,item,update,{kind:key==='effects'?'effect':key==='onHit'?'onHit':key==='attacks'?'attack':key==='protections'?'protection':key==='additionalCosts'?'additionalCost':'ability',allowedEffects:allowed,statusAbility:key==='effects'&&statusAbility});
  else field(entry,'Value',input(item,'List Value',v=>{list[index]=v;changed(false);}));
 });
 const opts=key==='onHit'?['status','leader-heal']:key==='effects'?effectOptions:null;
 if(opts){
  const add=el('details','editor-effect-picker');add.append(el('summary','',key==='onHit'?'+ Add On-Hit Effect':'+ Add Effect'));
  const options=(key==='onHit'?[['leader-heal','Heal Leader'],['remove-status','Remove Named Effects'],...codexChoices()]:effectChoices()).filter(([id])=>!allowed||allowed.includes(id.split(':')[0]));let selected=options[0][0];
  const note=el('p','editor-note',selected==='leader-heal'?'Heal your leader after dealing damage.':effectDescription(selected));
  const chooser=select(options,selected,'Choose an effect',value=>{selected=value;note.textContent=value==='leader-heal'?'Heal your leader after dealing damage.':effectDescription(value);});
  add.append(chooser,note,button('Add Selected Effect',()=>{const item=selected==='leader-heal'?{type:selected,amount:1}:effectTemplate(selected);if(allowed?.includes('prevent-actions'))delete item.duration;list.push(item);changed(true);}));group.append(add);
 }else group.append(button('+ '+(key==='additionalCosts'?'Cost':key==='attacks'?'Attack':key==='abilities'?'Effect':key==='protections'?'Protection':'Item'),()=>{list.push(key==='additionalCosts'?{type:'rest',who:'other',subjects:'characters',amount:1}:key==='attacks'?{id:'construct-attack-'+(list.length+1),name:'Construct Strike',affinity:'colorless',bonus:1}:key==='abilities'?{id:'construct-effect-'+(list.length+1),trigger:'activated',target:'self',limit:'turn',effects:[effectTemplate('heal')]}:key==='protections'?{target:{type:'character',minStats:{atk:1}},amount:1}:effectTemplate('heal'));changed(true);}));
}

export function reactionConditionForm(host,rule,changed,{description=true}={}){
 const group=el('fieldset','editor-group');group.append(el('legend','','Reaction'));host.append(group);
 if(description){const explanation=formattedInput(rule.description||'','Reaction Description (Explanation Only)',v=>{rule.description=v;changed(false);},{placeholder:'Optional explanation shown when [Name] is tapped. Rules stay controlled by the settings below.'});field(group,'Description · explanation only',explanation);}
 field(group,'Name',input(reactionName(rule),'Reaction Name',v=>{rule.name=v;changed(false);}));
 field(group,'Damage Element',select(colors,rule.element,'Reaction Damage Element',v=>{rule.element=v;changed(true);}));
 field(group,'Status Matching',select([['any','Any Listed Status'],['all','All Listed Statuses']],rule.match,'Reaction Status Matching',v=>{rule.match=v;changed(true);}));
 const chips=el('div','editor-check-strip');group.append(chips);for(const id of rule.statuses||[])chips.append(button('['+(statusCodex[id]?.name||id)+'] ×',()=>{rule.statuses=rule.statuses.filter(s=>s!==id);changed(true);},'editor-small'));
 field(group,'Opponent Has',select([['','+ Add Required Status'],...statusIds.filter(id=>!rule.statuses?.includes(id)).map(id=>[id,'['+statusCodex[id].name+']'])],'','Add Reaction Status',v=>{if(!v)return;rule.statuses??=[];rule.statuses.push(v);changed(true);}));
 group.append(el('p','editor-note','Statuses are checked before damage. Deal more than 0 damage to trigger. Any number of statuses can be selected; reaction outcomes cannot chain into more damage reactions from the same hit.'));
}
