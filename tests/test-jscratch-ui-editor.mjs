import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {readBlockDefinitions,mergeDefinitions} from '../JScratch/editor/definitions.mjs';
import {installBlocks} from '../JScratch/editor/blocks.mjs';
import {parseProgram,generateProgram} from '../JScratch/editor/model.mjs';
import {argumentPicker,uiName} from '../JScratch/editor/symbols.mjs';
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
