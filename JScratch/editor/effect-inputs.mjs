import {parse} from './vendor/acorn.mjs';
import {stringLiteral} from './symbols.mjs';
import {defaultFieldValue} from './field-values.mjs';

export function selectedEffect(catalog,value){
    if(!catalog)return null;
    const key=String(value??'').trim().replace(/^\[|\]$/g,'').trim().toLowerCase();
    if(Object.hasOwn(catalog,key))return key;
    if(key==='attack-up1'||/^attack[- ]up i$/.test(key))return 'attack-up';
    if(/^attack-up[2-5]$|^attack[- ]up (ii|iii|iv|v)$/.test(key))return 'attack-up1-5';
    return Object.keys(catalog).find(id=>catalog[id].name.toLowerCase()===key)??null;
}

export function effectInputDefinitions(entry,stats){
    const game=entry?.jscratch;
    if(!game)return [];
    const fields=[];
    if(game.scale){
        fields.push(
            {key:'stat',label:'based on',default:game.scale.stat,options:stats},
            {key:'percent',label:'%',default:game.scale.percent},
            {key:'basis',label:'stat of',default:game.scale.basis??'target',options:['target','source']}
        );
    }
    if(game.stackLimit==='unlimited'||game.stackLimit>1||game.inputs?.some(input=>input.key==='maxStacks')){
        fields.push({key:'stacks',label:'stacks',default:1});
    }
    return fields.concat(game.inputs??[]);
}

// The advanced argument remains the one source of authored values. Edit only a named
// property's expression, retaining comments, other keys and their reporter expressions.
function readDetails(source){
    try{
        const object=parse('('+source+'\n)',{ecmaVersion:'latest'}).body[0].expression;
        if(object.type!=='ObjectExpression'||object.properties.some(p=>p.type!=='Property'||
            p.computed||p.kind!=='init'||p.method||p.shorthand))return null;
        const values=new Map();
        for(const p of object.properties){
            const start=p.value.start-1,end=p.value.end-1;
            values.set(p.key.name??String(p.key.value),{start,end,source:source.slice(start,end)});
        }
        return {start:object.start,values};
    }catch{return null;}
}
function editDetails(source,details,key,value){
    const entry=details.values.get(key);
    if(entry)return source.slice(0,entry.start)+value+source.slice(entry.end);
    const comma=details.values.size?',':'';
    return source.slice(0,details.start)+key+': '+value+comma+' '+source.slice(details.start);
}

export function installEffectInputs(Blockly,definition,getCatalog,stats){
    const prefix='ARG_EFFECT_';
    class EffectDropdown extends Blockly.FieldDropdown{
        initView(){
            super.initView();
            this.getSvgRoot()?.classList.add('jscratch-effect-dropdown');
        }
    }
    const textChild=(block,index)=>{
        const child=block.getInputTargetBlock('ARG'+index);
        return child?.type==='js_expression'?child:null;
    };
    function write(block,key,value){
        const existing=textChild(block,4);
        const source=existing?.getFieldValue('VALUE')??'{}';
        const details=readDetails(source);if(!details)return;
        const newSource=editDetails(source,details,key,value);
        const group=Blockly.Events.getGroup();
        Blockly.Events.setGroup(group||true);
        try{
            if(existing){existing.setFieldValue(newSource,'VALUE');return;}
            const before=block.saveExtraState();
            const start=block.argumentCount;
            block.updateArguments(definition.params.length);
            if(start!==block.argumentCount&&Blockly.Events.isEnabled()){
                Blockly.Events.fire(new (Blockly.Events.get(Blockly.Events.BLOCK_CHANGE))(
                    block,'mutation',null,JSON.stringify(before),JSON.stringify(block.saveExtraState())));
            }
            for(let i=start;i<definition.params.length;i++){
                const child=block.workspace.newBlock('js_expression');
                child.setFieldValue(i===4?newSource:defaultFieldValue(definition,i),'VALUE');
                child.initSvg?.();
                block.getInput('ARG'+i).connection.connect(child.outputConnection);
                child.render?.();
            }
        }finally{Blockly.Events.setGroup(group||false);}
    }
    return function sync(block){
        const catalog=getCatalog();
        const selected=stringLiteral(textChild(block,0)?.getFieldValue('VALUE')??'');
        const entry=catalog?.[selectedEffect(catalog,selected)];
        // A reporter or nonliteral object in details is an advanced expression with its own logic.
        const current=textChild(block,4);
        const details=current?readDetails(current.getFieldValue('VALUE')):
            block.argumentCount<5?readDetails('{}'):null;
        const fields=details?effectInputDefinitions(entry,stats):[];
        const signature=JSON.stringify(fields);
        if(block.effectInputSignature!==signature){
            for(const input of [...block.inputList])if(input.name.startsWith(prefix))block.removeInput(input.name);
            block.effectInputSignature=signature;
            block.effectInputFields=new Map();
            for(const spec of fields){
                const raw=details.values.get(spec.key)?.source??JSON.stringify(spec.default);
                const options=spec.options?.length?spec.options.map(option=>[String(option),JSON.stringify(option)]):null;
                const field=options?new EffectDropdown(()=>{
                    const current=detailsFor(block)?.values.get(spec.key)?.source;
                    return current&&!options.some(([,value])=>value===current)
                        ? [...options,[current,current]]:options;
                }):new Blockly.FieldTextInput(displayValue(raw,spec));
                const displayed=options?raw:displayValue(raw,spec);
                field.setValue(displayed);
                field.setValidator(value=>{
                    if(block.syncingEffectInputs)return value;
                    let code=options?value:typeof spec.default==='string'?JSON.stringify(value):value.trim();
                    if(typeof spec.default==='number'&&!options){
                        if(!code)code=String(spec.default);
                        if(!Number.isFinite(Number(code)))return null;
                    }
                    write(block,spec.key,code);
                    return options?value:displayValue(code,spec);
                });
                const name=prefix+spec.key;
                block.appendDummyInput(name).appendField(spec.label).appendField(field);
                if(block.getInput('HELP'))block.moveInputBefore(name,'HELP');
                block.effectInputFields.set(spec.key,field);
            }
        }
        block.syncingEffectInputs=true;
        try{
            for(const spec of fields){
                const raw=details.values.get(spec.key)?.source??JSON.stringify(spec.default);
                const field=block.effectInputFields.get(spec.key);
                const value=spec.options?.length?raw:displayValue(raw,spec);
                if(field.getValue()!==value){
                    field.getOptions?.(false);
                    field.setValue(value);
                }
            }
        }finally{block.syncingEffectInputs=false;}
    };
    function detailsFor(block){
        return readDetails(textChild(block,4)?.getFieldValue('VALUE')??'{}');
    }
}
function displayValue(raw,spec){
    return typeof spec.default==='string'?stringLiteral(raw)??raw:raw;
}
