// The ⚙ panel on UI blocks: edit extra formatting without extra blocks. Values are stored as JavaScript source.
import {stringLiteral} from './symbols.mjs';
import {styleGroups} from './style-fields.mjs';
const element=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;};
// Show literals plainly; anything else is an expression shown with a leading "=".
function display(source){
    if(source===undefined)return '';
    const text=stringLiteral(source);if(text!==null)return text;
    if(/^-?\d*\.?\d+(e-?\d+)?$/i.test(source.trim())||['true','false'].includes(source.trim()))return source.trim();
    return '='+source;
}
function encode(field,value){
    value=String(value);if(!value.trim())return undefined;
    if(value.startsWith('='))return value.slice(1).trim()||undefined; // "=getVar('x')" keeps a live expression.
    if(field.type==='number')return /^\s*-?\d*\.?\d+(e-?\d+)?\s*$/i.test(value)?value.trim():undefined;
    if(field.type==='boolean')return value==='true'?'true':value==='false'?'false':undefined;
    return JSON.stringify(value);
}
export function openStylePanel(Blockly,block,field,definition,title){
    if(block.isInFlyout||!block.workspace)return;
    const DropDown=Blockly.DropDownDiv;DropDown.clearContent();const content=DropDown.getContentDiv();DropDown.setColour('#292b34','#414450');
    content.classList.add('jscratch-smart-content');
    const panel=element('div','smart-field style-panel');panel.style.maxHeight=Math.max(160,window.innerHeight-48)+'px';content.append(panel);
    panel.append(element('div','smart-heading',`Style & text · ${title}`));
    const body=element('div','style-groups');panel.append(body);
    const set=(key,source)=>{
        const next={...(block.styleEntries??{})};if(source===undefined)delete next[key];else next[key]=source;
        Blockly.Events.setGroup(true);try{block.setStyleEntries(next);}finally{Blockly.Events.setGroup(false);}
    };
    for(const group of styleGroups(definition)){
        const section=element('details','style-group');section.open=group.fields.some(f=>block.styleEntries?.[f.key]!==undefined)||group===styleGroups(definition)[0];
        section.append(element('summary','',group.title));
        for(const f of group.fields){
            const row=element('label','style-row'),name=element('span','style-label',f.label),current=display(block.styleEntries?.[f.key]);row.append(name);
            let input;
            if(f.type==='boolean'||f.type==='choice'){
                input=element('select');for(const option of ['',...(f.type==='boolean'?['true','false']:f.options)]){const o=element('option','',option||'default');o.value=option;input.append(o);}
                if(current&&![...input.options].some(o=>o.value===current)){const o=element('option','',current);o.value=current;input.append(o);}
                input.value=current;input.onchange=()=>set(f.key,f.type==='choice'&&input.value?JSON.stringify(input.value):encode(f,input.value));
            }else{
                input=element('input');input.type='text';input.value=current;input.placeholder=f.type==='color'?'default (#fff, rgba…)':'default';input.spellcheck=false;
                input.onchange=()=>set(f.key,encode(f,input.value));
            }
            row.append(input);
            if(f.type==='color'){
                const swatch=element('input','style-swatch');swatch.type='color';swatch.title='Pick a color';
                const sync=()=>{const value=input.value.trim();swatch.classList.toggle('empty',!value||value.startsWith('='));swatch.title=value?'Pick a color':'Default color — pick one to set it';swatch.style.setProperty('--swatch',value&&!value.startsWith('=')?value:'transparent');if(/^#[0-9a-f]{6}$/i.test(value))swatch.value=value;};
                swatch.oninput=()=>{input.value=swatch.value;sync();set(f.key,encode(f,swatch.value));};
                input.addEventListener('input',sync);sync();row.append(swatch);
            }
            section.append(row);
        }
        body.append(section);
    }
    const footer=element('div','smart-footer'),reset=element('button','smart-code','Reset all'),done=element('button','smart-add','Done');
    reset.onclick=()=>{Blockly.Events.setGroup(true);try{block.setStyleEntries({});}finally{Blockly.Events.setGroup(false);}DropDown.hideIfOwner(field,true);};
    done.onclick=()=>DropDown.hideIfOwner(field,true);
    footer.append(element('span','style-hint','Empty = default · start with = for a live value, e.g. =getVar("Lv")'),reset,done);panel.append(footer);
    DropDown.showPositionedByField(field,()=>content.classList.remove('jscratch-smart-content'));
}
