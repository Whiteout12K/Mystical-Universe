import {elements,statFields,statGroups,previewDamage} from './scenario.mjs';
import {resolveDynamicHTML} from '../../../assets/js/dynamic-values.js';

const {effectCatalogPath,mlDamageBaseElement,combatPowerWeights}=globalThis.MLCombat;
const $=id=>document.getElementById(id);
const formatter=new Intl.NumberFormat(undefined,{maximumFractionDigits:2});
const signedFormatter=new Intl.NumberFormat(undefined,{maximumFractionDigits:2,signDisplay:'exceptZero'});
const fmt=value=>formatter.format(value);
const pct=value=>fmt(value)+'%';
const statLabels=Object.fromEntries(statFields.map(({key,label})=>[key,label]));
const statsOptions=statFields.map(({key,label})=>[key,label]);
const elementOptions=elements.map(({id,label})=>[id,label]);
const reactions=[['glass','Glass'],['lightning','Lightning'],['ice','Ice'],['plant','Plant'],['true-light','True Light']];
const elementClasses=new Map([
    ['physical','normal'],['light','light'],['shadow','dark'],['dark','dark'],
    ['fire','fire'],['water','water'],['wind','wind'],['earth','earth'],
    ['glass','glass-element'],['lightning','lightning-element'],['ice','water'],
    ['plant','plant-element'],['nature','plant-element'],['true-light','light-element']
]);
const statByKey=new Map(statFields.map(spec=>[spec.key,spec]));
const featuredStats={
    attacker:['attack','health','defense','piercing','crit_rate','crit_dmg'],
    target:['defense','health','damage_reduction','dodge']
};
const statSections=[...statGroups,{title:'Elements',rows:statFields.slice(statGroups.flatMap(group=>group.rows).length)}];
const state={
    attacker:{health:9812,attack:2038.14,defense:1987.35,mana:2521.28,stamina:1100,speed:100,crit_rate:75,crit_dmg:348.33,piercing:82},
    target:{defense:1500,health:1000000,damage_reduction:0,dodge:0},
    scaling:[{stat:'attack',percent:100}],adjustments:[],effects:[],hit:{}
};
let catalog={},pickerSide='attacker',editSide,baseEdits;

function node(tag,text,className){
    const el=document.createElement(tag);
    if(text!==undefined)el.textContent=text;
    if(className)el.className=className;
    return el;
}
function paintElement(el,id){
    const cssClass=elementClasses.get(String(id).replace(/_(?:resistance|damage)$/,''));
    const previous=el.dataset.elementClass;
    if(previous===cssClass)return;
    if(previous)el.classList.remove(previous);
    if(cssClass){
        el.classList.add(cssClass);
        el.dataset.elementClass=cssClass;
    }else delete el.dataset.elementClass;
}
function numberInput(value,onChange,{min,max,step='any'}={}){
    const input=node('input');
    input.type='number';input.step=step;input.value=value;
    if(min!==undefined)input.min=min;
    if(max!==undefined)input.max=max;
    input.addEventListener('input',()=>{
        const numeric=Number.isFinite(input.valueAsNumber)?input.valueAsNumber:0;
        onChange(Math.max(min??-Infinity,Math.min(max??Infinity,numeric)));
    });
    return input;
}
function options(select,choices){
    select.replaceChildren(...choices.map(([id,label])=>{
        const option=node('option',label);
        option.value=id;
        paintElement(option,id);
        return option;
    }));
}
function choice(choices,value,onChange){
    const select=node('select');
    options(select,choices);select.value=value;
    paintElement(select,value);
    select.addEventListener('change',()=>{
        paintElement(select,select.value);
        onChange(select.value);
    });
    return select;
}
function labeled(text,input){
    const label=node('label',text);label.append(input);return label;
}
function removeButton(label,onClick){
    const button=node('button','×','damage-remove');button.type='button';button.title=label;
    button.setAttribute('aria-label',label);button.addEventListener('click',onClick);return button;
}
function icon(path){
    const src=typeof path==='string'?path.trim():'';
    if(!src.startsWith('/images/'))return node('span','✦','damage-effect-icon');
    const img=node('img',undefined,'damage-effect-icon');img.src=src;img.alt='';
    img.addEventListener('error',()=>img.replaceWith(node('span','✦','damage-effect-icon')),{once:true});
    return img;
}

function baseStat(side,key){
    return state[side][key]??state[side][key.replace(/^shadow_/,'dark_')]??0;
}

function editBaseStats(side){
    editSide=side;
    baseEdits=new Map();
    $('base-dialog-title').textContent=side==='attacker'?'Edit attacker base stats':'Edit opponent base stats';
    const sections=statSections.map(({title,rows})=>{
        const fields=node('fieldset',undefined,'damage-base-section');
        fields.append(node('legend',title));
        for(const {key,label,percent} of rows){
            const input=numberInput(baseStat(side,key),value=>baseEdits.set(key,value),key==='health'?{min:0}:undefined);
            const field=node('label'),caption=node('span',label+(percent?' (%)':''));
            paintElement(caption,key);
            field.append(caption,input);fields.append(field);
            if(key===featuredStats[side][0])input.autofocus=true;
        }
        return fields;
    });
    $('base-fields').replaceChildren(...sections);
    $('base-fields').scrollTop=0;
    $('base-dialog').showModal();
}
function renderRows(container,rows,render){
    container.replaceChildren(...rows.map((item,index)=>{
        const row=node('div',undefined,'damage-edit-row');row.append(...render(item));
        row.append(removeButton('Remove '+(container.id==='scaling'?'scaling':'adjustment'),()=>{
            rows.splice(index,1);drawRows();calculate();
        }));
        return row;
    }));
}
function drawRows(){
    renderRows($('scaling'),state.scaling,item=>{
        const label=node('span',item.stat==='flat'?'Flat damage':'Scaling (%)');
        const scale=numberInput(item.percent,value=>{item.percent=value;calculate();});
        const field=node('label');field.append(label,scale);
        return [labeled('Based on',choice([['flat','Flat damage'],...statsOptions],item.stat,value=>{
            item.stat=value;label.textContent=value==='flat'?'Flat damage':'Scaling (%)';calculate();
        })),field];
    });
    renderRows($('adjustments'),state.adjustments,item=>[
        labeled('Attacker stat',choice(statsOptions,item.stat,value=>{item.stat=value;calculate();})),
        labeled('Operation',choice([['percent','% of base'],['add','Add points']],item.operation,value=>{item.operation=value;calculate();})),
        labeled('Change',numberInput(item.value,value=>{item.value=value;calculate();}))
    ]);
}

function effectSettings(effect,definition){
    const fields=[...(definition.jscratch?.inputs??[])];
    const scale=definition.jscratch?.scale;
    if(scale){
        const keys=new Set(fields.map(field=>field.key));
        for(const field of [
            {key:'stat',label:'Scale from',default:scale.stat},
            {key:'percent',label:'Scaling (%)',default:scale.percent},
            {key:'basis',label:'Whose stat',default:scale.basis??'target',options:['target','source']}
        ])if(!keys.has(field.key))fields.push(field);
    }
    if(!fields.length)return null;
    const details=node('details',undefined,'damage-effect-settings');
    details.append(node('summary','Effect settings'));
    const grid=node('div',undefined,'damage-fields');
    for(const field of fields){
        const value=effect.options[field.key]??field.default??'';
        const update=value=>{effect.options[field.key]=value;calculate();};
        let input;
        if(field.options||field.key==='stat'){
            const choices=field.options?.map(value=>[value,value||'Use actor element'])??statsOptions;
            input=choice(choices,value,update);
        }else if(typeof field.default==='number'){
            input=numberInput(value,update);
        }else{
            input=node('input');input.value=value;input.addEventListener('input',()=>update(input.value));
        }
        grid.append(labeled(field.label??field.key,input));
    }
    details.append(grid);return details;
}

function drawEffects(){
    for(const side of ['attacker','target']){
        const parent=$(side+'-effects');parent.replaceChildren();
        const chosen=state.effects.filter(effect=>effect.side===side);
        if(!chosen.length)parent.append(node('p','No effects added','damage-muted'));
        for(const effect of chosen){
            const definition=catalog[effect.id],entry=node('article',undefined,'damage-effect');
            const header=node('div',undefined,'damage-effect-head'),copy=node('div');
            const applied=node('small',definition.type);applied.dataset.applied=state.effects.indexOf(effect);
            copy.append(node('strong',definition.name),applied);
            const stacks=numberInput(effect.stacks,value=>{effect.stacks=Math.max(1,Math.floor(value));calculate();},{min:1,step:1});
            header.append(icon(definition.icon),copy,labeled('Stacks',stacks),removeButton('Remove '+definition.name,()=>{
                state.effects.splice(state.effects.indexOf(effect),1);drawEffects();calculate();
            }));
            entry.append(header);
            const settings=effectSettings(effect,definition);if(settings)entry.append(settings);
            parent.append(entry);
        }
    }
}

const effectMarkupTags=new Set(['b','strong','i','em','u','s','span','small','sub','sup','br','p','div','ul','ol','li']);
const effectSpacing=['paddingTop','paddingRight','paddingBottom','paddingLeft'];
function copyEffectMarkup(source,target){
    for(const child of source.childNodes){
        if(child.nodeType===Node.TEXT_NODE){
            target.append(document.createTextNode(child.data));
            continue;
        }
        if(child.nodeType!==Node.ELEMENT_NODE||!effectMarkupTags.has(child.localName))continue;
        const formatted=node(child.localName,undefined,child.getAttribute('class')??'');
        copyEffectMarkup(child,formatted);
        target.append(formatted);
    }
}
function effectDescription(definition){
    const description=node('div',undefined,'damage-description');
    const order=key=>Number(key.slice('description'.length))||1;
    const keys=Object.keys(definition).filter(key=>/^description\d*$/.test(key)).sort((a,b)=>order(a)-order(b));
    for(const key of keys){
        const text=definition[key];
        if(typeof text!=='string'||!text.trim())continue;
        const template=node('template'),paragraph=node('div',undefined,'damage-description-part');
        template.innerHTML=resolveDynamicHTML(text,definition).replaceAll('{{object}}','them');
        copyEffectMarkup(template.content,paragraph);
        const spacing=definition[key+'_style']??(key==='description2'?definition.descrption2_style:null);
        for(const property of effectSpacing){
            const value=spacing?.[property];
            if(Number.isFinite(value))paragraph.style[property]=value+'px';
            else if(typeof value==='string'&&/^\d+(?:\.\d+)?(?:px|rem|em|%)$/.test(value))paragraph.style[property]=value;
        }
        description.append(paragraph);
    }
    return description;
}
function drawPicker(){
    const query=$('effect-query').value.trim().toLowerCase(),parent=$('effect-options');
    parent.replaceChildren();
    for(const [id,definition] of Object.entries(catalog).sort(([,a],[,b])=>a.name.localeCompare(b.name))){
        if(![id,definition.name,definition.type].some(text=>text?.toLowerCase().includes(query)))continue;
        const item=node('article',undefined,'damage-effect-option');
        const header=node('div',undefined,'damage-effect-option-head'),copy=node('div');
        const title=node('h3',undefined,'damage-effect-option-name');
        title.append(node('b',definition.name,definition.class||id));
        copy.append(title,node('small',definition.type));
        const add=node('button','Add');
        add.type='button';add.setAttribute('aria-label','Add '+definition.name);
        header.append(icon(definition.icon),copy,add);
        item.append(header,effectDescription(definition));
        add.addEventListener('click',()=>{
            const existing=state.effects.find(effect=>effect.id===id&&effect.side===pickerSide);
            if(existing)existing.stacks++;
            else state.effects.push({id,side:pickerSide,stacks:1,options:{}});
            $('effect-dialog').close();drawEffects();calculate();
        });
        parent.append(item);
    }
    if(!parent.children.length)parent.append(node('p','No effects match your search.','damage-muted'));
}

function breakdown(result){
    const trace=result.trace,rows=[['Scaled damage',fmt(result.baseDamage)]];
    if(trace.reason){
        const reasons={zero:'The damage scaling adds up to zero.',immune:'The opponent is immune.',blocked:'The attacker cannot use this hit.',dodged:'The opponent dodges the hit.'};
        return {rows,summary:reasons[trace.reason]};
    }
    if(trace.afterOffense!==undefined)rows.push(['After damage bonuses',fmt(trace.afterOffense)]);
    if(trace.critical)rows.push(['After critical hit',fmt(trace.afterCrit)+' · '+fmt(trace.critMultiplier)+'×']);
    if(trace.defenseFactor!==undefined){
        rows.push(['Defense ignored',pct(trace.defenseIgnored*100)+' · '+fmt(trace.effectivePiercing)+' piercing'],
            ['Effective defense',fmt(trace.effectiveDefense)],
            ['After defense',fmt(trace.afterDefense)+' · '+(trace.defenseLimit?fmt(trace.defenseFactor)+'× limit':pct(trace.defenseFactor*100)+' gets through')]);
    }
    const element=elementOptions.find(([id])=>id===trace.baseElement)?.[1]??'Physical';
    rows.push([element+' damage taken',pct(trace.elementMultiplier*100),trace.baseElement]);
    if(trace.damageReduction!==0)rows.push(['After damage reduction',fmt(trace.afterDamageReduction)+' · '+pct(trace.damageReduction)+' reduction']);
    if(trace.damageReduction===0||trace.beforeShields!==trace.afterDamageReduction)rows.push(['Before shields',fmt(trace.beforeShields)]);
    if(trace.breakDamage!==undefined)rows.push(['Break gauge damage',fmt(trace.breakDamage)]);
    if(trace.superShield)rows.push(['Super Shield','Reduced incoming damage']);
    if(trace.shieldAbsorbed>0)rows.push(['Absorbed by shields',fmt(trace.shieldAbsorbed)]);
    if(trace.requestedDamage-result.dealt>.005)rows.push(['HP damage before health cap',fmt(trace.requestedDamage)]);
    rows.push(['Opponent HP remaining',fmt(result.remaining)+' / '+fmt(result.hp)]);
    return {rows,summary:trace.breakDamage!==undefined?'The empowered hit goes into the break gauge.':
        result.remaining===0&&result.dealt>0?'This hit defeats the opponent.':''};
}
function statTable(side,title,groups,stats){
    const table=node('table',undefined,'damage-stat-table');
    table.setAttribute('aria-label',title);
    const head=node('thead'),columns=node('tr');
    for(const label of ['Stat','Base','Total','Change']){
        const header=node('th',label);header.scope='col';columns.append(header);
    }
    head.append(columns);table.append(head);
    for(const group of groups){
        const rows=node('tbody');
        if(group.title){
            const heading=node('tr'),section=node('th',group.title);
            section.colSpan=4;section.scope='rowgroup';heading.append(section);rows.append(heading);
        }
        for(const {key,label,percent} of group.rows){
            const format=percent?pct:fmt,base=baseStat(side,key),after=stats[key],delta=after-base;
            const row=node('tr'),stat=node('th'),caption=node('span',label),change=node('td','—','damage-stat-change');
            paintElement(caption,key);
            stat.append(caption);
            stat.scope='row';
            if(Math.abs(delta)>=.005){
                row.dataset.change=delta>0?'up':'down';
                change.textContent=signedFormatter.format(delta)+(percent?' pp':'');
                if(percent)change.title='Percentage points';
            }
            row.append(stat,node('td',format(base),'damage-stat-base'),node('td',format(after),'damage-stat-total'),change);
            rows.append(row);
        }
        table.append(rows);
    }
    return table;
}
function renderCombatStats(side,stats){
    const name=side==='attacker'?'Attacker':'Opponent',featured=featuredStats[side];
    const otherChanges=statFields.filter(({key})=>!featured.includes(key)&&Math.abs(stats[key]-baseStat(side,key))>=.005);
    const prominent=new Set([...featured,...otherChanges.map(({key})=>key)]);
    const groups=[{rows:featured.map(key=>statByKey.get(key))}];
    if(otherChanges.length)groups.push({title:'Other changes',rows:otherChanges});
    $(side+'-stats').replaceChildren(statTable(side,name+' stats',groups,stats));
    const more=$(side+'-more');
    if(!more.open)return;
    const extra=statSections.map(({title,rows})=>({title,rows:rows.filter(({key})=>!prominent.has(key))})).filter(group=>group.rows.length);
    $(side+'-extra').replaceChildren(extra.length?statTable(side,'More '+name.toLowerCase()+' stats',extra,stats):node('p','All stats are shown above.','damage-muted'));
}

function hitResistanceKey(){
    return mlDamageBaseElement($('element').value,$('base-element').value)+'_resistance';
}
function calculate(){
    const element=$('element').value,skill=$('skill').value;
    const reaction=reactions.some(([id])=>id===element);
    paintElement($('element'),element);
    paintElement($('base-element'),$('base-element').value||mlDamageBaseElement(element));
    $('base-element-field').hidden=!reaction;
    const resistance=hitResistanceKey();
    $('hit-resistance-field').hidden=!statByKey.has(resistance);
    if(!$('hit-resistance-field').hidden){
        $('hit-resistance-label').textContent=statLabels[resistance]+' / weakness (%)';
        paintElement($('hit-resistance-label'),resistance);
        if(document.activeElement!==$('hit-resistance'))$('hit-resistance').value=state.target[resistance]??0;
    }
    const indirect=skill==='indirect'||skill==='periodic';
    $('indirect-crit-field').hidden=!indirect;
    $('use-defense').disabled=$('backside').disabled=indirect;
    $('use-piercing').disabled=indirect||!$('use-defense').checked;
    state.hit={element,baseElement:reaction?$('base-element').value:undefined,skill,indirect,dot:skill==='periodic',
        canCrit:!indirect||$('indirect-crit').checked,
        useDefense:$('use-defense').checked,usePiercing:$('use-piercing').checked,backside:$('backside').checked,empowered:$('empowered').checked};
    const bonus={stat:'damage_increase',operation:'add',value:Number($('bonus').value)||0};
    const preview=previewDamage({...state,adjustments:[...state.adjustments,bonus].filter(item=>item.value!==0)},catalog);
    $('guaranteed-crit').disabled=!state.hit.canCrit;
    if(!state.hit.canCrit&&$('crit-mode').value==='critical')$('crit-mode').value='normal';
    const {normal,critical,critChance,average}=preview,mode=$('crit-mode').value;
    const result=mode==='critical'?critical:normal;
    const {base,total}=normal.power,change=total-base;
    $('combat-power').textContent=fmt(total);
    $('combat-power-total').textContent=fmt(total);
    $('combat-power-breakdown').replaceChildren(...Object.entries(combatPowerWeights).map(([key,weight])=>{
        const value=normal.attackerStats[key]??0,row=node('tr'),label=node('th',statLabels[key]);
        label.scope='row';
        row.append(label,node('td',fmt(value)+' × '+pct(weight*100)),node('td',fmt(value*weight)));
        return row;
    }));
    const powerChange=$('combat-power-change');
    powerChange.hidden=Math.abs(change)<.005;
    powerChange.dataset.change=change>0?'up':'down';
    powerChange.textContent=signedFormatter.format(change)+' · Base '+fmt(base);
    $('damage-label').textContent=mode==='average'?'Average HP lost per attempt':'Opponent HP lost';
    $('damage').textContent=fmt(mode==='average'?average:result.dealt);
    $('mobile-damage-label').textContent=$('damage-label').textContent;
    $('mobile-damage').textContent=$('damage').textContent;
    $('normal-damage').textContent=fmt(normal.dealt);
    $('crit-damage').textContent=state.hit.canCrit?fmt(critical.dealt):'—';
    $('crit-chance').textContent=pct(critChance*100);
    $('base-damage').textContent=fmt(result.baseDamage);
    $('breakdown-mode').hidden=mode!=='average';
    const {rows,summary}=breakdown(result);
    const followup=Math.max(0,result.hp-result.remaining-result.dealt);
    if(followup>1e-7)rows.splice(-1,0,['Follow-up HP damage',fmt(followup)]);
    const dodges=(result.trace.dodgeChance??0)*100;
    $('damage-summary').textContent=summary||(dodges>0?pct(dodges)+' opponent dodge chance':'');
    $('breakdown').replaceChildren(...rows.map(([label,value,element])=>{
        const row=node('div'),term=node('dt'),caption=node('span',label);
        paintElement(caption,element);
        term.append(caption);row.append(term,node('dd',value));return row;
    }));
    for(const el of document.querySelectorAll('[data-applied]')){
        const index=Number(el.dataset.applied),actual=normal.activeEffects[index],effect=state.effects[index];
        el.textContent=actual===effect.stacks?catalog[effect.id].type:actual===0?'Inactive under these conditions':actual+' active stacks';
    }
    for(const button of document.querySelectorAll('[data-defense]')){
        button.setAttribute('aria-pressed',String(Number(button.dataset.defense)===state.target.defense));
    }
    renderCombatStats('attacker',normal.attackerStats);
    renderCombatStats('target',normal.targetStats);
}
function bind(id,event,callback){
    $(id).addEventListener(event,callback);
}
options($('element'),[['physical','Physical'],...elementOptions,...reactions]);
options($('base-element'),[['','Default parent'],...elementOptions]);
$('element').value='physical';
$('base-element').options[0].textContent='Default parent';
bind('element','change',()=>{
    $('base-element').value='';
    const parent=mlDamageBaseElement($('element').value);
    const label=elementOptions.find(([id])=>id===parent)?.[1];
    $('base-element').options[0].textContent=label?'Default · '+label:'Default parent';
    paintElement($('base-element').options[0],parent);
    calculate();
});
for(const id of ['base-element','skill','crit-mode','use-defense','use-piercing','backside','empowered','indirect-crit'])bind(id,'change',calculate);
bind('bonus','input',calculate);
bind('combat-power-help','click',()=>$('combat-power-dialog').showModal());
bind('hit-resistance','input',()=>{
    const key=hitResistanceKey();
    if(!statByKey.has(key))return;
    state.target[key]=Number($('hit-resistance').value)||0;
    calculate();
});
for(const side of ['attacker','target'])bind(side+'-more','toggle',event=>{if(event.target.open)calculate();});
for(const button of document.querySelectorAll('[data-edit-base]')){
    button.addEventListener('click',()=>editBaseStats(button.dataset.editBase));
}
bind('base-form','submit',event=>{
    event.preventDefault();
    if(event.submitter?.value!=='cancel'){
        for(const [key,value] of baseEdits)state[editSide][key]=value;
        calculate();
    }
    $('base-dialog').close();
});
bind('add-scaling','click',()=>{state.scaling.push({stat:'attack',percent:100});drawRows();calculate();});
bind('add-adjustment','click',()=>{state.adjustments.push({stat:'attack',operation:'percent',value:0});drawRows();calculate();});
for(const button of document.querySelectorAll('[data-defense]'))button.addEventListener('click',()=>{
    state.target.defense=Number(button.dataset.defense);
    calculate();
});
for(const button of document.querySelectorAll('[data-effect-side]'))button.addEventListener('click',()=>{
    pickerSide=button.dataset.effectSide;
    $('effect-dialog-title').textContent=pickerSide==='attacker'?'Add attacker effect':'Add opponent effect';
    $('effect-query').value='';drawPicker();$('effect-dialog').showModal();$('effect-query').focus();
});
bind('effect-query','input',drawPicker);
async function loadEffects(){
    try{
        const response=await fetch(effectCatalogPath,{cache:'no-cache'});
        if(!response.ok)throw new Error('Unable to load effects');
        catalog=await response.json();
        for(const button of document.querySelectorAll('[data-effect-side]'))button.disabled=false;
    }catch{
        $('effect-status').textContent='Effect catalog unavailable';
        $('effect-status').hidden=false;
    }
}
async function loadCharacter(){
    const params=new URLSearchParams(location.search),username=params.get('username'),character=params.get('c');
    if(!username&&!character)return;
    if(!username||!character){$('profile-status').textContent='A username and character are required';return;}
    $('profile-status').textContent='Loading character…';
    try{
        const {loadPlayerProfile}=await import('../../../assets/js/player-data.js');
        const {DATA_PATHS,characterKey,computeCharacterStats}=await import('../../../data/character-stats.mjs');
        const id=characterKey(character);
        const [saved,dbRows]=await Promise.all([loadPlayerProfile(username),Promise.all(
            Object.entries(DATA_PATHS).map(async([key,url])=>{
                const response=await fetch(url);
                if(!response.ok)throw new Error('Unable to load character data');
                return [key,await response.json()];
            })
        )]);
        if(!saved?.data?.[id]&&!saved?.data?.[id.replace(/^(c\d+)[a-z]$/,'$1')]){
            throw new Error('The profile does not have this character');
        }
        const profile=computeCharacterStats(Object.fromEntries(dbRows),saved.data,id);
        state.attacker={...profile.stats};
        $('attacker-title').textContent=profile.name;
        $('profile-status').textContent=profile.level?'Lv. '+profile.level:'';
        calculate();
    }catch{
        $('profile-status').textContent='Profile unavailable · manual build';
    }
}
drawRows();drawEffects();calculate();
void loadEffects();void loadCharacter();
