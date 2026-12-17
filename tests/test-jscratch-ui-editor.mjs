import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {readBlockDefinitions,mergeDefinitions} from '../JScratch/editor/definitions.mjs';
import {installBlocks} from '../JScratch/editor/blocks.mjs';
import {parseProgram,generateProgram} from '../JScratch/editor/model.mjs';
import {argumentPicker,uiName} from '../JScratch/editor/symbols.mjs';
import {renameReferences} from '../JScratch/editor/references.mjs';
import {BLOCK_HELP,blockHelp} from '../JScratch/editor/help.mjs';
const require=createRequire(import.meta.url),Blockly=require('../JScratch/editor/vendor/blockly_compressed.js');
const base=JSON.parse(fs.readFileSync(new URL('../JScratch/editor/catalog.json',import.meta.url),'utf8'));
const catalog=mergeDefinitions(base,readBlockDefinitions(fs.readFileSync(new URL('../JScratch/js/extensions.js',import.meta.url),'utf8')));

test('every palette block has its own written help with input explanations',()=>{
    assert.deepEqual(catalog.filter(d=>!BLOCK_HELP[d.name]).map(d=>d.name),[]);
    const help=blockHelp(catalog.find(d=>d.name==='uiHealthBar'),'UI health bar');
    assert.match(help.text,/yellow.*orange.*red/);assert.equal(help.params.length,10);assert.ok(help.params.every(p=>p.text.length>10));
    assert.equal(blockHelp(catalog.find(d=>d.name==='whenClicked')).kind,'Event — starts a script');
});

test('all playable programs open and save as editable block stacks',()=>{
    const program=new URL('../JScratch/program/',import.meta.url);
    const {files}=JSON.parse(fs.readFileSync(new URL('project.json',program),'utf8'));
    const bridge=installBlocks(Blockly,catalog),ws=new Blockly.Workspace();
    const commandShape=node=>{
        assert.equal(node.kind,'call',node.text);
        return [node.name,node.body.map(commandShape),node.elseBody.map(commandShape)];
    };
    try{
        for(const file of files){
            const source=fs.readFileSync(new URL(file,program),'utf8');
            const model=parseProgram(source,catalog);
            const expected=model.blocks.map(commandShape);
            bridge.load(model,ws);
            const saved=parseProgram(generateProgram(bridge.read(ws)),catalog);
            assert.deepEqual(saved.blocks.map(commandShape),expected,file);
        }
    }finally{ws.dispose();}
});

test('click and key events are hat blocks that round-trip to the same JavaScript',()=>{
    const bridge=installBlocks(Blockly,catalog),ws=new Blockly.Workspace();
    try{
        const source='whenClicked("ui-play", broadcast("Go"));\nwhenKeyPressed("space", changeVarBy("Jumps", 1));\nwhenStart(uiHealthBar("ui-hp", 0, 0, 260, 8, getVar("HP"), 100, "{value} / {max}", "#7ed957"), phaseInSprite("Player", 0.3));\n';
        bridge.load(parseProgram(source,catalog),ws);
        for(const type of ['js_whenClicked','js_whenKeyPressed']){const hat=ws.getAllBlocks(false).find(b=>b.type===type);assert.equal(hat.previousConnection,null);assert.ok(hat.getInput('BODY'));}
        const generated=generateProgram(bridge.read(ws));
        assert.match(generated,/whenClicked\(\s*"ui-play",\s*broadcast\("Go"\),\s*\)/);assert.match(generated,/uiHealthBar\("ui-hp", 0, 0, 260, 8, getVar\("HP"\), 100, "\{value\} \/ \{max\}", "#7ed957"\)/);
    }finally{ws.dispose();}
});

test('UI name pickers only offer ui- names and creating blocks require unique names',()=>{
    const find=name=>catalog.find(d=>d.name===name);
    assert.deepEqual(argumentPicker(find('uiHealthBar'),0,()=>null),{kind:'sprite',scope:'',ui:true,creates:true});
    assert.deepEqual(argumentPicker(find('uiSetValue'),0,()=>null),{kind:'sprite',scope:'',ui:true,creates:false});
    assert.equal(argumentPicker(find('whenClicked'),0,()=>null).kind,'sprite');assert.equal(argumentPicker(find('tween'),0,()=>null).kind,'sprite');
    assert.equal(uiName('hp'),'ui-hp');assert.equal(uiName('UI-hp'),'ui-hp');assert.equal(uiName('ui-hp'),'ui-hp');assert.equal(uiName(' '),'');
});

test('combat actor pickers accept explicit characters and track enemy sprite references',()=>{
    const damage=catalog.find(d=>d.name==='mlDealScaledDamage');
    assert.deepEqual(argumentPicker(damage,0,()=>null),{kind:'actor',allowEmpty:false,groups:['all party members','main party','support party','all enemies']});
    assert.deepEqual(argumentPicker(damage,1,()=>null),{kind:'actor',allowEmpty:true});
    const source='whenStart(mlDealScaledDamage("Training Dummy", "C10", 100));';
    const result=renameReferences([{name:'world.js',source}],catalog,{kind:'sprite',scope:''},'Training Dummy','Practice Dummy');
    assert.equal(result.changed[0].source,'whenStart(mlDealScaledDamage("Practice Dummy", "C10", 100));');
    const groups='whenStart(mlApplyEffect("burn", "all enemies", 3, "C10"));';
    assert.deepEqual(renameReferences([{name:'world.js',source:groups}],catalog,{kind:'sprite',scope:''},'all enemies','Other').changed,[]);
});

test('UI blocks keep extra formatting in a ⚙ style object that round-trips as one trailing argument',()=>{
    const bridge=installBlocks(Blockly,catalog),ws=new Blockly.Workspace();
    try{
        const source='whenStart(uiHealthBar("ui-hp", 0, 0, 240, 6, getVar("HP"), 100, "{value} / {max}", "#97d23c", "Lv.1", { border: 0, textOutline: 2, caption: getVar("Name") }), uiText("ui-t", "Hi", 0, 0, 24, "#fff", { textShadow: 0 }), uiGlassPanel("ui-p", 0, 0, 100, 50, 10));\n';
        bridge.load(parseProgram(source,catalog),ws);
        const bar=ws.getAllBlocks(false).find(b=>b.type==='js_uiHealthBar');
        assert.equal(bar.argumentCount,10);assert.deepEqual(bar.styleEntries,{border:'0',textOutline:'2',caption:'getVar("Name")'});assert.ok(bar.getField('STYLE_ICON'));
        assert.equal(ws.getAllBlocks(false).find(b=>b.type==='js_uiText').styleEntries.textShadow,'0');
        let generated=generateProgram(bridge.read(ws));
        assert.match(generated,/"Lv\.1", \{ border: 0, textOutline: 2, caption: getVar\("Name"\) \}\)/);assert.match(generated,/uiGlassPanel\("ui-p", 0, 0, 100, 50, 10\)/);
        bar.setStyleEntries({});generated=generateProgram(bridge.read(ws));assert.match(generated,/"#97d23c", "Lv\.1"\)/);
        const state=Blockly.serialization.workspaces.save(ws),copy=new Blockly.Workspace();
        try{Blockly.serialization.workspaces.load(state,copy);assert.equal(copy.getAllBlocks(false).find(b=>b.type==='js_uiText').styleEntries.textShadow,'0');}finally{copy.dispose();}
    }finally{ws.dispose();}
});

test('effect commands round-trip connected reporters and details without exporting the help control',()=>{
    const bridge=installBlocks(Blockly,catalog,{showHelp(){}}),ws=new Blockly.Workspace();
    try{
        const source='whenKeyPressed("e", mlApplyEffect("shield", getVar("P1"), 5, "C2", { amount: mlEffectiveStat("defense", "C2") }));';
        bridge.load(parseProgram(source,catalog),ws);
        const block=ws.getAllBlocks(false).find(b=>b.type==='js_mlApplyEffect');
        assert.ok(block.getField('HELP_ICON'));
        assert.equal(block.getInputTargetBlock('ARG1').type,'js_getVar_value');
        const generated=generateProgram(bridge.read(ws));
        assert.match(generated,/mlApplyEffect\("shield", getVar\("P1"\), 5, "C2", \{ amount: mlEffectiveStat\("defense", "C2"\) \}\)/);
        assert.doesNotMatch(generated,/HELP_ICON/);
    }finally{ws.dispose();}
});

test('catalog-driven fields edit the options object, preserve expressions and show live catalog defaults',()=>{
    const effects=JSON.parse(fs.readFileSync(new URL('../images/mlg-assets/data-effects.json',import.meta.url),'utf8'));
    const bridge=installBlocks(Blockly,catalog,{effectsCatalog:()=>effects}),ws=new Blockly.Workspace();
    try{
        bridge.load(parseProgram('mlApplyEffect("shield", "C1", 0, "C2", { amount: getVar("Old"), /* keep */ percent: 30 });',catalog),ws);
        const block=ws.getAllBlocks(false).find(b=>b.type==='js_mlApplyEffect');
        const field=key=>block.effectInputFields.get(key);
        assert.equal(field('stat').getValue(),'"health"');
        assert.equal(field('percent').getValue(),'30');
        block.getInputTargetBlock('ARG2').setFieldValue('I','VALUE');
        assert.equal(block.getInputTargetBlock('ARG2').getFieldValue('VALUE'),'"i"');
        field('stat').setValue('"defense"');
        field('basis').setValue('"source"');
        field('percent').setValue('45.5');
        let generated=generateProgram(bridge.read(ws));
        assert.match(generated,/"i", "C2", \(?\{\s*basis: "source", stat: "defense",\s+amount: getVar\("Old"\), \/\* keep \*\/ percent: 45\.5 \}/);
        block.getInputTargetBlock('ARG0').setFieldValue('"blind"','VALUE');
        block.refreshEffectInputs();
        assert.equal(field('percent'),undefined);
        assert.match(generateProgram(bridge.read(ws)),/percent: 45\.5/);

        bridge.load(parseProgram('mlApplyEffect("shield", "C1");',catalog),ws);
        const compact=ws.getAllBlocks(false).find(b=>b.type==='js_mlApplyEffect');
        effects.shield.jscratch.scale.percent=35;
        compact.refreshEffectInputs();
        assert.equal(compact.effectInputFields.get('percent').getValue(),'35');
        assert.equal(compact.argumentCount,2);
        compact.effectInputFields.get('percent').setValue('50');
        generated=generateProgram(bridge.read(ws));
        assert.match(generated,/mlApplyEffect\("shield", "C1", 0, "", \{percent: 50 \}\)/);
        const state=Blockly.serialization.workspaces.save(ws);
        Blockly.serialization.workspaces.load(state,ws);
        const restored=ws.getAllBlocks(false).find(b=>b.type==='js_mlApplyEffect');
        restored.refreshEffectInputs();
        assert.equal(restored.effectInputFields.get('percent').getValue(),'50');
    }finally{ws.dispose();}
});
