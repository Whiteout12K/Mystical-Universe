import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {previewDamage} from '../webpages/apps/damage-test/scenario.mjs';

const elementColors=new Map([...fs.readFileSync(new URL('../assets/css/mlg.css',import.meta.url),'utf8')
    .matchAll(/(--mlg-element-[a-z]+):\s*(#[\da-f]+);/gi)].map(([,name,color])=>[name,color]));

function engine(overrides={}) {
    const stats={reads:0,resizes:0,draws:0,measures:0},events=new Map(),storage=new Map();
    function makeCanvas(){
        const context=new Proxy({
            getImageData(_x,_y,w,h){stats.reads++;if(context._source?.testPixels)return {data:context._source.testPixels.slice()};const data=new Uint8ClampedArray(w*h*4);for(let i=0;i<data.length;i+=4){data[i]=255;data[i+3]=255;}return {data};},
            drawImage(source,...args){context._source=source;context.lastDraw=args;stats.draws++;},createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)};},measureText:()=>{stats.measures++;return {width:20};},createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})
        },{get:(target,key)=>key in target?target[key]:()=>{}});
        return {style:{},_width:640,_height:360,get width(){return this._width;},set width(v){stats.resizes++;this._width=v;},get height(){return this._height;},set height(v){stats.resizes++;this._height=v;},getContext:()=>context,addEventListener(){},getBoundingClientRect:()=>({left:0,top:0,width:640,height:360})};
    }
    const canvas=makeCanvas(),hud=overrides.effectHudLayer?makeCanvas():null;
    const sandbox={console:{error(){},warn(){},log(){}},performance:{now:()=>0},setTimeout,clearTimeout,AbortController,
        URLSearchParams,Uint8ClampedArray,TextEncoder,crypto:webcrypto,location:{hostname:'game.test'},
        localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),
            removeItem:key=>storage.delete(key)},
        CustomEvent:class {constructor(type,{detail}){this.type=type;this.detail=detail;}},
        requestAnimationFrame:()=>1,Image:class {constructor(){this.complete=true;this.naturalWidth=10;this.naturalHeight=10;}set src(v){this.path=v;queueMicrotask(()=>this.onload?.());}addEventListener(){}},
        getComputedStyle:()=>({getPropertyValue:name=>elementColors.get(name)??''}),
        document:{getElementById:id=>id==='effect-hud-canvas'?hud:canvas,createElement:makeCanvas,addEventListener(){}},
        addEventListener(type,fn){events.set(type,fn);},dispatchEvent(){},innerWidth:640,innerHeight:360,devicePixelRatio:1,...overrides};
    canvas.parentElement={getBoundingClientRect:()=>sandbox.canvasRect??{left:0,top:0,width:sandbox.innerWidth,height:sandbox.innerHeight}};
    canvas.getBoundingClientRect=()=>{const p=canvas.parentElement.getBoundingClientRect(),w=parseFloat(canvas.style.width)||p.width,h=parseFloat(canvas.style.height)||p.height;return {left:p.left+(p.width-w)/2,top:p.top+(p.height-h)/2,width:w,height:h};};
    sandbox.window=sandbox;
    const context=vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(new URL('../JScratch/js/vendor/gifuct.js',import.meta.url),'utf8'),context);
    for(const file of ['block-api','back-process','media','camera','ui','player-store','data','json','canvas','sensing','lists','solid','control','sprite','sound','motion','operator','clone','combat','effects','skills','extensions'])
        vm.runInContext(fs.readFileSync(new URL(`../JScratch/js/${file}.js`,import.meta.url),'utf8'),context,{filename:file+'.js'});
    const run=source=>vm.runInContext(source,context);
    // Historical fixtures explicitly use 640x360; production startup defaults to 480x360.
    run(`setCanvasDimensions(${overrides.logicalWidth??640},${overrides.logicalHeight??360})`);
    let timestamp=0;
    const flush=()=>new Promise(resolve=>setImmediate(resolve));
    async function tick(ms=16){timestamp+=ms;run(`gameLoop(${timestamp})`);await flush();}
    async function settle(promise,maxFrames=500){
        let done=false,result,error;Promise.resolve(promise).then(v=>{done=true;result=v;},e=>{done=true;error=e;});
        await flush();for(let i=0;i<maxFrames&&!done;i++)await tick();
        assert.ok(done,'script must finish within test frame budget');if(error)throw error;return result;
    }
    return {run,tick,settle,flush,stats,events,sandbox};
}


// ML Game Specific blocks normally fetch the website's calculator and databases; tests supply them directly.
async function useMLGameData(e,data){
    const stats=await import('../data/character-stats.mjs'),{createInitialData}=await import('../data/player-registration.mjs');
    const dbs=Object.fromEntries(Object.entries(stats.DATA_PATHS).map(([key,path])=>[key,JSON.parse(fs.readFileSync(new URL('..'+path,import.meta.url),'utf8'))]));
    e.run('MLGame.ML').setLibrary(stats,dbs);
    const values=await import('../data/playable-skills.mjs');
    const kits=Object.fromEntries(['c1','c2','c10'].map(id=>[id,JSON.parse(fs.readFileSync(new URL('../images/mlg-assets/Characters/'+id.toUpperCase()+'/'+id+'.json',import.meta.url),'utf8'))]));
    e.sandbox.testSkillLibrary={values,kits,roster:dbs.character};
    e.run('mlSkillLibrary=testSkillLibrary');
    e.run('PLAYER').data=data??createInitialData();e.run('PLAYER.loaded=true');
    return {stats,dbs};
}

test('nested repeats, live reporters, branches, and endScript execute in order',async()=>{
    const e=engine();
    e.run(`setVar('count',0);repeat(2,repeat(3,changeVarBy('count',1)));ifBlock(equal(getVar('count'),6),setVar('branch',1),'else',setVar('branch',2));repeatUntil(gEqThan(getVar('count'),9),changeVarBy('count',1));repeat(5,ifBlock(true,endScript()),setVar('bad',1));setVar('bad',2);`);
    await e.settle(e.run('startRuntime()'));
    assert.equal(e.run('ENGINE.variables.count'),9);assert.equal(e.run('ENGINE.variables.branch'),1);assert.equal(e.run('ENGINE.variables.bad'),undefined);
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('same-name listeners and repeated broadcast invocations run concurrently',async()=>{
    const e=engine();
    e.run(`whenBroadcast('play',changeVarBy('started',1),wait(.1),changeVarBy('finished',1));whenBroadcast('play',changeVarBy('started',1),wait(.1),changeVarBy('finished',1));`);
    const tasks=e.run('broadcastMessage("play").concat(broadcastMessage("play"))');await e.flush();
    assert.equal(e.run('ENGINE.variables.started'),4);assert.equal(e.run('ENGINE.variables.finished'),undefined);
    assert.equal(e.run('ENGINE.activeScripts.size'),4);
    await e.settle(Promise.all(tasks));assert.equal(e.run('ENGINE.variables.finished'),4);assert.equal(e.run('ENGINE.activeScripts.size'),0);
});

test('broadcastAndWait awaits all listeners, ordinary broadcast continues',async()=>{
    const e=engine();e.run(`whenBroadcast('x',wait(.05),setVar('a',1));whenBroadcast('x',wait(.1),setVar('b',1));broadcastAndWait('x');setVar('after',1);`);
    const promise=e.run('startRuntime()');await e.flush();assert.equal(e.run('ENGINE.variables.after'),undefined);
    await e.settle(promise);assert.equal(e.run('ENGINE.variables.a+ENGINE.variables.b+ENGINE.variables.after'),3);
    e.run(`ENGINE.program=[];broadcast('x');setVar('continued',1);`);await e.flush();await e.settle(e.run('executeProgram()'));assert.equal(e.run('ENGINE.variables.continued'),1);
});

test('recursive broadcasts yield and can be stopped without a script cap',async()=>{
    const e=engine();e.run(`ENGINE.budgetLimit=20;whenBroadcast('again',changeVarBy('spawned',1),broadcast('again'));broadcastMessage('again');`);
    await e.flush();assert.ok(e.run('ENGINE.variables.spawned')>0);assert.ok(e.run('ENGINE.waiters.size')>0);
    e.run('stopRuntime()');await e.flush();assert.equal(e.run('ENGINE.activeScripts.size'),0);assert.equal(e.run('ENGINE.waiters.size'),0);
});

test('deep command nesting uses an explicit execution stack',async()=>{
    const e=engine();e.run(`let deep=createBlock('setVar',{name:'deep',value:1});for(let i=0;i<1500;i++)deep=createBlock('if',{condition:true,thenBlocks:[deep],elseBlocks:[]});ENGINE.program=[deep];`);
    await e.settle(e.run('startRuntime()'));assert.equal(e.run('ENGINE.variables.deep'),1);assert.equal(e.run('ENGINE.errors.length'),0);
});

test('break and continue affect only the nearest enclosing loop',async()=>{
    const e=engine();e.run(`setVar('outer',0);setVar('inner',0);repeat(3,changeVarBy('outer',1),repeat(5,changeVarBy('inner',1),ifBlock(true,breakLoop()),setVar('bad',1)));repeat(3,changeVarBy('continued',1),continueLoop(),setVar('bad',2));`);
    await e.settle(e.run('startRuntime()'));assert.equal(e.run('ENGINE.variables.outer'),3);assert.equal(e.run('ENGINE.variables.inner'),3);assert.equal(e.run('ENGINE.variables.continued'),3);assert.equal(e.run('ENGINE.variables.bad'),undefined);
});

test('malformed trees and unknown or cyclic reporters produce useful errors',async()=>{
    const e=engine();assert.match(e.run(`validateBlocks([{type:'repeat',times:1,blocks:[[{}]]}]).join(' ')`),/expected a command/);
    assert.match(e.run(`const cycle={type:'if',condition:true,thenBlocks:[],elseBlocks:[]};cycle.thenBlocks.push(cycle);validateBlocks([cycle]).join(' ')`),/cyclic/);
    e.run(`ENGINE.program=[{type:'setVar',name:'x',value:createReporter('missing')}];`);await e.settle(e.run('startRuntime()'));assert.match(e.run('ENGINE.errors[0].message'),/unknown reporter/);
    assert.throws(()=>e.run(`const r={type:'value'};r.value=r;resolveValue(r)`),/Cyclic reporter/);
});

test('UI commands are deferred, conditional, repeatable, and rendered once',async()=>{
    const e=engine();e.run(`ifBlock(false,uiText('hidden','bad'));uiText('score',0);repeat(3,changeVarBy('n',1),uiSetText('score',getVar('n')));`);
    assert.equal(e.run('Object.keys(ML_UI.elements).length'),0);
    await e.settle(e.run('startRuntime()'));assert.equal(e.run('ML_UI.elements["ui-hidden"]'),undefined);assert.equal(e.run('ML_UI.elements["ui-score"].text'),3);
    e.run(`let uiPaints=0;ENGINE.renderUI=()=>uiPaints++;render()`);assert.equal(e.run('uiPaints'),1);
});

test('dynamic variable names and clone-scoped JSON, sound and UI arguments stay live',async()=>{
    const e=engine();e.run(`const dynamic=getVar(getVar('key'));ENGINE.variables.key='a';ENGINE.variables.a=7;`);assert.equal(e.run('resolveValue(dynamic)'),7);e.run(`ENGINE.variables.key='b';ENGINE.variables.b=9`);assert.equal(e.run('resolveValue(dynamic)'),9);
    await e.settle(e.run(`(async()=>{const clone=new Sprite('c',true);clone.variables.path='field';clone.variables.pitch=12;clone.variables.label='hello';const c=createScriptContext(clone);JSON_DATA.test={field:42};ENGINE.variables.jsonResult=resolveValue(jsonValue('test',getSpriteVar('self','path')),c);await executeBlocks([createBlock('makeSound',{name:'s',path:'sound'}),createBlock('setPitch',{name:'s',value:getSpriteVar('self','pitch')}),createBlock('uiText',{id:'label',text:getSpriteVar('self','label')})],c);})()`));
    assert.equal(e.run('ENGINE.variables.jsonResult'),42);assert.equal(e.run('ENGINE.sounds.s.pitch'),12);assert.equal(e.run('ML_UI.elements["ui-label"].text'),'hello');
});

test('single stepping completes waits, glides, fades and then parks at next command',async()=>{
    const e=engine();e.run(`ENGINE.sprites.s=new Sprite('s');ENGINE.paused=true;const context=createScriptContext();const stepping=executeBlocks([createBlock('wait',{time:2}),createBlock('glideTo',{name:'s',x:20,y:30,time:2}),createBlock('phaseOut',{time:2}),createBlock('setVar',{name:'done',value:1})],context);`);
    await e.flush();
    e.run('stepRuntime()');await e.tick();assert.equal(e.run('context.lastBlock.type'),'wait');assert.equal(e.run('ENGINE.variables.done'),undefined);
    e.run('stepRuntime()');await e.tick();assert.equal(e.run('ENGINE.sprites.s.x'),20);
    e.run('stepRuntime()');await e.tick();assert.equal(e.run('ENGINE.sprites.s.effects.ghost'),100);assert.equal(e.run('ENGINE.variables.done'),undefined);
    e.run('stepRuntime()');await e.tick();await e.settle(e.run('stepping'));assert.equal(e.run('ENGINE.variables.done'),1);assert.equal(e.run('ENGINE.clock'),0);
});

test('stepping an already pending wait and nested loop does not hang',async()=>{
    const e=engine();e.run(`const context=createScriptContext();const pending=executeBlocks([createBlock('wait',{time:10}),createBlock('repeat',{times:2,blocks:[createBlock('changeVarBy',{name:'x',value:1})]})],context);`);await e.flush();
    e.run('stepRuntime()');await e.tick();assert.equal(e.run('ENGINE.variables.x'),undefined);
    for(let i=0;i<8&&e.run('ENGINE.variables.x!==2');i++){e.run('stepRuntime()');await e.tick();}
    assert.equal(e.run('ENGINE.variables.x'),2);e.run('resumeRuntime()');await e.settle(e.run('pending'));
});

test('paused scripts cannot all consume the same step token',async()=>{
    const e=engine();e.run(`whenBroadcast('x',changeVarBy('count',1));whenBroadcast('x',changeVarBy('count',1));ENGINE.paused=true;broadcastMessage('x')`);await e.flush();
    e.run('stepRuntime()');await e.tick();assert.equal(e.run('ENGINE.variables.count'),1);
    e.run('stepRuntime()');await e.tick();assert.equal(e.run('ENGINE.variables.count'),2);
});

test('phaseOut(0) hides sprites and fades follow elapsed runtime time',async()=>{
    const e=engine();e.run(`ENGINE.sprites.s=new Sprite('s');`);await e.settle(e.run(`executeBlock(createBlock('phaseOut',{time:0}),createScriptContext())`));assert.equal(e.run('ENGINE.sprites.s.effects.ghost'),100);
    const p=e.run(`executeBlock(createBlock('phaseIn',{time:.3}),createScriptContext())`);await e.flush();await e.tick(100);await e.tick(100);await e.tick(100);await e.tick(100);await e.settle(p);assert.equal(e.run('ENGINE.sprites.s.effects.ghost'),0);
});

test('effect pixels are reused across rendering, resizing, ghost changes and unchanged values',async()=>{
    const e=engine();e.run(`const s=new Sprite('s');s.image={naturalWidth:8,naturalHeight:8};s.loaded=true;s.effects.brightness=20;ENGINE.sprites.s=s;applySpriteEffects(s);`);const reads=e.stats.reads,resizes=e.stats.resizes;
    await e.settle(e.run(`executeBlocks([createBlock('spriteEffect',{name:'s',effect:'brightness',value:20}),createBlock('spriteEffect',{name:'s',effect:'ghost',value:50}),createBlock('spriteSetSize',{name:'s',scale:2})],createScriptContext())`));
    e.run('applySpriteEffects(s);applySpriteEffects(s)');assert.equal(e.stats.reads,reads);assert.equal(e.stats.resizes,resizes);
});

test('rotated hit tests ignore hidden and untouchable sprites; image color scans are cached',()=>{
    const e=engine();e.run(`const a=new Sprite('a'),b=new Sprite('b');for(const s of [a,b]){s.loaded=true;s.image={naturalWidth:4,naturalHeight:4};s.width=100;s.height=10;}a.rotation=90;b.x=60;ENGINE.sprites.a=a;ENGINE.sprites.b=b;`);
    assert.equal(e.run(`resolveValue(touchingSprite('a','b'))`),false);e.run('b.x=0');assert.equal(e.run(`resolveValue(touchingSprite('a','b'))`),true);
    e.run(`a.visible=false`);assert.equal(e.run(`resolveValue(touchingSprite('a','b'))`),false);e.run('a.visible=true;a.touchable=false');assert.equal(e.run(`resolveValue(touchingSprite('a','b'))`),false);
    e.run('a.touchable=true');assert.equal(e.run(`resolveValue(touchingColor('a','#ff0000'))`),true);const reads=e.stats.reads;e.run(`resolveValue(touchingColor('a','#ff0000'))`);assert.equal(e.stats.reads,reads);
});

test('JSON requests abort on stop and stale completions cannot modify a new run',async()=>{
    let complete,signal;const e=engine({fetch:async(_url,options)=>{signal=options.signal;return {ok:true,json:()=>new Promise(r=>complete=r)};}});
    const p=e.run(`loadJsonFile('old','/data',createScriptContext())`);await e.flush();e.run('stopRuntime();ENGINE.running=true');assert.equal(signal.aborted,true);complete({field:1});await e.settle(p);assert.equal(e.run(`Object.hasOwn(JSON_DATA,'old')`),false);
});

test('player-data load snapshots cannot overwrite restarted state',async()=>{
    let complete;const e=engine({fetch:async()=>({ok:true,json:()=>new Promise(r=>complete=r)})});
    const p=e.run('_loadPlayerData(createScriptContext())');await e.flush();e.run(`stopRuntime();ENGINE.running=true;PLAYER.username='new';`);complete({authenticated:true,user:{username:'old',data:{score:1}}});await e.settle(p);assert.equal(e.run('PLAYER.username'),'new');
});

test('stopping sound during buffer loading prevents delayed playback',async()=>{
    let complete,starts=0;const audio={state:'running',createBufferSource(){starts++;return {};}};
    const e=engine();e.sandbox.audioStub=audio;e.sandbox.loadBuffer=()=>new Promise(r=>complete=r);
    e.run(`ENGINE.audioContext=audioStub;loadSoundBuffer=loadBuffer;ENGINE.sounds.s={name:'s',path:'s',instances:[]};const soundPending=playSoundInternal(ENGINE.sounds.s);`);await e.flush();
    await e.settle(e.run(`executeBlock(createBlock('stopSound',{name:'s'}),createScriptContext())`));complete({});await e.settle(e.run('soundPending'));assert.equal(starts,0);
});

test('named cancellation interrupts nested waits and leaves other scripts running',async()=>{
    const e=engine();e.run(`whenBroadcast('scene',repeat(10,wait(10),changeVarBy('bad',1)));whenBroadcast('other',wait(.1),setVar('ok',1));broadcastMessage('scene');broadcastMessage('other');`);await e.flush();e.run(`cancelScripts('scene')`);await e.flush();await e.tick(100);await e.tick(100);assert.equal(e.run('ENGINE.variables.bad'),undefined);assert.equal(e.run('ENGINE.variables.ok'),1);
});

test('clone IDs scale without reuse; deleting a clone ends all its waiting scripts',async()=>{
    const e=engine();e.run(`whenClone('source',wait(10),setVar('bad',1));const source=new Sprite('source');ENGINE.sprites.source=source;for(let i=0;i<11000;i++)createClone(source);`);await e.flush();assert.equal(e.run('ENGINE.clones.length'),11000);assert.equal(e.run('ENGINE.clones.at(-1).cloneId'),11000);
    await e.settle(e.run(`executeBlock(createBlock('deleteClonesOf',{name:'all'}),createScriptContext())`));await e.flush();assert.equal(e.run('ENGINE.activeScripts.size'),0);assert.equal(e.run('ENGINE.variables.bad'),undefined);
});

test('ready concurrent scripts share the per-frame execution budget fairly',async()=>{
    const e=engine();e.run(`ENGINE.budgetLimit=5;whenBroadcast('many',changeVarBy('count',1));let many=[];for(let i=0;i<30;i++)many.push(...broadcastMessage('many'));`);await e.flush();assert.ok(e.run('ENGINE.variables.count')<=5);
    await e.tick();assert.ok(e.run('ENGINE.variables.count')<=10);
    await e.settle(Promise.all(e.run('many')));assert.equal(e.run('ENGINE.variables.count'),30);
});

test('waitUntil stays responsive while stepping and completes when its reporter changes',async()=>{
    const e=engine();e.run(`ENGINE.paused=true;const conditional=executeBlocks([createBlock('waitUntil',{condition:getVar('ready')}),createBlock('setVar',{name:'afterWait',value:1})],createScriptContext());`);await e.flush();
    e.run('stepRuntime()');await e.tick();assert.equal(e.run('ENGINE.variables.afterWait'),undefined);
    e.run(`ENGINE.variables.ready=true;stepRuntime()`);await e.tick();assert.equal(e.run('ENGINE.variables.afterWait'),undefined);
    e.run('stepRuntime()');await e.tick();await e.settle(e.run('conditional'));assert.equal(e.run('ENGINE.variables.afterWait'),1);
});

test('pause freezes game time and resume preserves wait duration',async()=>{
    const e=engine();e.run(`const timing=executeBlocks([createBlock('wait',{time:.1}),createBlock('setVar',{name:'finished',value:1})],createScriptContext());`);await e.flush();await e.tick(16);e.run('pauseRuntime()');const clock=e.run('ENGINE.clock');await e.tick(100);assert.equal(e.run('ENGINE.clock'),clock);assert.equal(e.run('ENGINE.variables.finished'),undefined);e.run('resumeRuntime()');await e.settle(e.run('timing'));assert.equal(e.run('ENGINE.variables.finished'),1);
});

test('JSON loading has a configurable timeout covering the response body',async()=>{
    const e=engine({fetch:async(_url,{signal})=>({ok:true,json:()=>new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(new Error('aborted'))))})});
    e.run('ENGINE.requestTimeout=5');assert.equal(await e.run(`loadJsonFile('timeout','/slow',createScriptContext())`),false);assert.equal(e.run('ENGINE.requests.size'),0);
});

test('reserved JavaScript property names are usable as broadcast and variable names',async()=>{
    const e=engine();e.run(`whenBroadcast('__proto__',setVar('constructor',7));whenBroadcast('constructor',setVar('__proto__',9));`);await e.settle(e.run(`Promise.all([broadcastAndWaitMessage('__proto__'),broadcastAndWaitMessage('constructor')])`));assert.equal(e.run(`ENGINE.variables.constructor`),7);assert.equal(e.run(`ENGINE.variables.__proto__`),9);
});

test('withoutScreenRefresh accelerates computation while sharing the frame budget',async()=>{
    const e=engine();e.run(`ENGINE.budgetLimit=50;withoutScreenRefresh(repeat(1000,changeVarBy('fast',1)));`);
    await e.settle(e.run('startRuntime()'),100);assert.equal(e.run('ENGINE.variables.fast'),1000);assert.equal(e.run('ENGINE.errors.length'),0);
});

test('cached D1 accounts isolate offline saves and accept the original credentials',async()=>{
    const e=engine({location:{hostname:'localhost'},fetch:()=>{throw Error('D1 unavailable');}});
    await e.run(`PlayerStore.rememberCloudLogin({authenticated:true,username:"one",userId:1,data:{},revision:"one"},"1234")`);
    await e.settle(e.run('executeBlock(loadPlayerData(),createScriptContext())'));
    await e.settle(e.run(`Promise.all([1,1].map(amount=>executeBlock(changeDataBy("coins",amount),createScriptContext())))`));
    assert.equal(e.run('resolveValue(getData("coins"))'),2);
    e.run('PlayerStore.stage(PlayerStore.localAccount(),{coins:3})');
    assert.equal(e.run('resolveValue(getData("coins"))'),3);

    await e.run(`PlayerStore.rememberCloudLogin({authenticated:true,username:"two",userId:2,data:{},revision:"two"},"5678")`);
    assert.equal(e.run('resolveValue(getLoggedIn())'),false);
    await e.settle(e.run('executeBlock(refreshPlayerData(),createScriptContext())'));
    assert.equal(e.run('resolveValue(getData("coins"))'),0);
    await assert.rejects(e.run(`PlayerStore.signInOffline("one","wrong")`),/Incorrect/);
    await e.run(`PlayerStore.signInOffline("one","1234")`);
    await e.settle(e.run('executeBlock(refreshPlayerData(),createScriptContext())'));
    assert.equal(e.run('resolveValue(getData("coins"))'),3);
});

test('hosted saves keep pending browser progress through refresh and D1 failure',async()=>{
    let status=409;
    const posts=[];
    let remote={authenticated:true,username:'online',userId:7,data:{active_team:{main:["c1","c2","c3"],support:["c5"]},coins:10},revision:'old'};
    const e=engine({fetch:async(url,options)=>{
        assert.equal(url,'/api/save');
        if(options.method!=='POST')return {ok:true,json:async()=>remote};
        const body=JSON.parse(options.body);posts.push(body);
        if(status!==200)return {ok:false,status};
        remote={...remote,data:body.data,revision:'new'};
        return {ok:true,json:async()=>({success:true,revision:'new'})};
    }});
    const execute=code=>e.settle(e.run(`executeBlock(${code},createScriptContext())`));
    await execute('loadPlayerData()');
    await execute('changeDataBy("coins",2)');
    assert.equal(posts.length,0);
    await execute('refreshPlayerData()');
    assert.equal(e.run('resolveValue(getData("coins"))'),12);
    await execute('saveToD1()');
    assert.deepEqual(posts,[{userId:7,revision:'old',data:{active_team:{main:["c1","c2","c3"],support:["c5"]},coins:12}}]);
    assert.equal(e.run('PlayerStore.record(PLAYER.account).dirty'),true);
    status=200;
    await execute('saveToD1()');
    assert.equal(e.run('PlayerStore.record(PLAYER.account).dirty'),false);
    assert.equal(remote.data.coins,12);
});

test('a localhost upload requires a matching D1 account and only posts on explicit save',async()=>{
    let username='different';
    const posts=[];
    const e=engine({location:{hostname:'localhost'},fetch:async(_url,options)=>{
        if(options.method==='POST'){
            posts.push(JSON.parse(options.body));
            return {ok:true,json:async()=>({success:true,revision:'after'})};
        }
        return {ok:true,json:async()=>({authenticated:true,userId:2,username,data:{active_team:{main:["c1","c2","c3"],support:["c5"]}},revision:'before'})};
    }});
    await e.run('PlayerStore.rememberCloudLogin({authenticated:true,userId:2,username:"offline",data:{active_team:{main:["c1","c2","c3"],support:["c5"]}},revision:"before"},"1234")');
    const execute=code=>e.settle(e.run(`executeBlock(${code},createScriptContext())`));
    await execute('loadPlayerData()');
    await execute('updateData("coins",25)');
    await execute('saveToD1()');
    assert.equal(posts.length,0);
    username='offline';
    await execute('saveToD1()');
    assert.deepEqual(posts,[{userId:2,revision:'before',data:{active_team:{main:["c1","c2","c3"],support:["c5"]},coins:25}}]);
    assert.equal(e.run('PlayerStore.record(PLAYER.account).revision'),'after');
});

test('validation permits ordinary data objects with block-like field names',async()=>{
    const e=engine();e.run(`setVar('object',{blocks:42,thenBlocks:'data',elseBlocks:99});`);await e.settle(e.run('startRuntime()'));assert.equal(e.run('ENGINE.variables.object.blocks'),42);assert.equal(e.run('ENGINE.errors.length'),0);
});

test('a debugger step across loop-frame boundaries still runs only one command',async()=>{
    const e=engine();e.run(`ENGINE.paused=true;const loopSteps=executeBlocks([createBlock('repeat',{times:2,blocks:[createBlock('changeVarBy',{name:'steps',value:1})]}),createBlock('changeVarBy',{name:'steps',value:1}),createBlock('changeVarBy',{name:'steps',value:1})],createScriptContext());`);await e.flush();
    let before=0;
    for(let i=0;i<10&&before<4;i++){
        e.run('stepRuntime()');await e.tick();const after=e.run('ENGINE.variables.steps||0');assert.ok(after-before<=1,'one step must not execute two commands');before=after;
    }
    assert.equal(before,4);await e.settle(e.run('loopSteps'));
});

test('the executable World manifest registers custom blocks and starts without duplicates',async()=>{
    const e=effectsEngine();
    await useMLGameData(e);
    e.run('_loadPlayerData=async()=>PLAYER;ENGINE.resetHooks.push(()=>{mlSkillLibrary=testSkillLibrary;})');
    for(const file of PROGRAM_FILES)e.run(fs.readFileSync(new URL('../JScratch/program/'+file,import.meta.url),'utf8'));
    await e.settle(e.run('startRuntime({broadcast:"World"})'));
    for(let i=0;i<20;i++)await e.tick();
    assert.deepEqual(Array.from(e.run('ENGINE.errors'),error=>error.message),[]);
    assert.equal(e.run('ENGINE.variables.Scene'),'World');
    assert.equal(e.run('ENGINE.variables["Active Character"]'),'C1');
});

test('World uses c1 costume and supports normalized WASD/arrow movement off stage',async()=>{
    const e=effectsEngine();for(const file of PROGRAM_FILES)e.run(fs.readFileSync(new URL('../JScratch/program/'+file,import.meta.url),'utf8'));
    // Register custom blocks (such as "Game Setup: UI") the way startup does before the broadcast.
    e.run('ENGINE.functions=new Map(ENGINE.program.filter(b=>b.type==="defineFunction").map(b=>[b.name,b]))');
    const ml=await useMLGameData(e);
    e.run('broadcastMessage("World")');await e.flush();for(let i=0;i<25;i++)await e.tick();
    // Avery's top-down animator replaces the character costume with directional frames.
    assert.match(e.run('ENGINE.sprites.Player.costume'),/^images\/world\/avery\/idle_down_\d\.png$/);
    assert.equal(e.run('ENGINE.sprites["Training Dummy"].costume'),'images/world/training-dummy.png');
    const c1=ml.stats.computeCharacterStats(ml.dbs,e.run('PLAYER').data,'C1');
    assert.equal(e.run('ENGINE.variables.P1'),'C1');assert.equal(e.run('ENGINE.variables["C1 health"]'),c1.stats.health);
    assert.equal(e.run('ENGINE.sprites["ui-hp"]._uiSnapshot.values._text'),`${Math.round(c1.stats.health)} / ${Math.round(c1.stats.health)}`);assert.equal(e.run('ENGINE.sprites["ui-hp"]._uiSnapshot.values.label'),'Lv.'+c1.level);
    assert.equal(e.run('ENGINE.sprites["ui-hp"].coordinateMode'),'screen');assert.equal(e.run('ENGINE.sprites["ui-hp"].x'),0);assert.equal(e.run('ENGINE.sprites["ui-hp"].coordinateHorizontal'),'middle');
    const hp=()=>e.run('resolveValue(mlEnemyInfo(1,"current.health"))');
    const bar=e.run('ENGINE.sprites["ui-enemy-hp-Training Dummy"]');
    await e.settle(e.run('executeBlock(mlEnemyHealthBar("Training Dummy","above"),createScriptContext())'));
    e.run('render()');
    assert.equal(hp(),1000000);
    assert.equal(e.run('resolveValue(mlEnemyInfo(listItem("Active Enemies",1),"stats.defense"))'),1500);
    assert.equal(e.run('resolveValue(mlEnemyInfo(1,"base.mana"))'),enemyCatalog['training-dummy'].stats.mana);
    assert.equal(e.run('resolveValue(mlEnemyInfo(1,"id"))'),'training-dummy');
    assert.equal(bar.coordinateMode,'world');
    assert.equal(bar._uiSnapshot.values.width,57);
    assert.equal(bar._uiSnapshot.values._text,'');
    assert.ok(bar.y>e.run('ENGINE.sprites["Training Dummy"].y'));
    await e.settle(e.run('executeBlock(mlEnemyHealthBar("Training Dummy","boss"),createScriptContext())'));
    assert.equal(bar.coordinateMode,'screen');
    assert.equal(bar.coordinateHorizontal,'middle');
    assert.equal(bar.coordinateVertical,'top');
    assert.equal(bar.x,0);
    assert.equal(bar.y,24);
    assert.equal(bar._uiSnapshot.values._text,'1000000 / 1000000');
    assert.ok(e.run(`(()=>{
        const draws=[],original=ctx.fillText;
        try{
            ctx.fillText=(...args)=>draws.push(args);
            mlDrawEffectIcons(ENGINE.sprites["ui-enemy-hp-Training Dummy"],ctx,1);
        }finally{ctx.fillText=original;}
        return draws.some(([text,x,y])=>text==="Training Dummy"&&x===0&&y< -4);
    })()`));
    await e.settle(e.run(`executeBlocks([
        mlApplyEffect("shield","Training Dummy","i","C1",{amount:1000}),
        mlApplyEffect("super-shield","Training Dummy","i","C1",{amount:1000})
    ],createScriptContext())`));
    e.run('render()');
    assert.equal(e.run('mlEffectBindings.get(ENGINE.sprites["ui-enemy-hp-Training Dummy"]).iconsBelow'),true);
    assert.ok(e.run('mlEffectIconLayout(82,5,12,true).at(-1).y>mlEffectIconLayout(82,5,12,true)[0].y'));
    assert.ok(bar._uiSnapshot.values._breakFill>0);
    assert.ok(bar._uiSnapshot.values._shieldFill>0);
    const paintsSmallBlueShield=()=>e.run(`(()=>{
        const {values,width,height}=ENGINE.sprites["ui-enemy-hp-Training Dummy"]._uiSnapshot;
        const original=ctx.fillRect,blue=[];
        try{
            ctx.fillRect=(x,y,w,h)=>{if(ctx.fillStyle===UI_SHIELD_COLOR)blue.push([w,h]);};
            uiPaintBar(ctx,values,width,height);
        }finally{ctx.fillRect=original;}
        return blue.some(([w,h])=>w===3&&h===values.height);
    })()`);
    assert.ok(paintsSmallBlueShield());
    await e.settle(e.run('executeBlock(mlEnemyHealthBar("Training Dummy","above"),createScriptContext())'));
    e.run('render()');
    assert.equal(bar.coordinateMode,'world');
    assert.ok(paintsSmallBlueShield());
    e.run('Math.random=()=>.99');
    await e.settle(e.run('executeBlock(mlDealScaledDamage("Training Dummy",getVar("P1"),100,"attack","light","basic",{empowered:true}),createScriptContext())'));
    assert.equal(hp(),1000000);
    assert.ok(e.run('resolveValue(mlEnemyInfo(1,"super_shield"))')<1000);
    assert.ok(e.run('mlEnemies.get(ENGINE.sprites["Training Dummy"]).flashUntil>ENGINE.clock'));
    assert.equal(e.run('resolveValue(mlEnemyInfo(1,"effects.0.id"))'),'shield');
    e.run('for(const name of ["Training Dummy","Training Dummy 2","Training Dummy 3"])ENGINE.sprites[name].variables.health=0;render()');
    assert.equal(e.run('resolveValue(listLength("Active Enemies"))'),0);
    assert.equal(bar.visible,false);
    for(let i=0;i<50;i++)await e.tick(100);
    // The World demo applies a high Fatigue stack count. Exercise plain movement
    // after clearing it while leaving the authored demo intact.
    await e.settle(e.run('executeBlock(mlRemoveEffect("fatigue",getVar("P1")),createScriptContext())'));
    e.run(`SENSING.keys={d:true}`);for(let i=0;i<10;i++)await e.tick();const straight=e.run('ENGINE.sprites.Player.x');assert.ok(straight>0);
    e.run(`ENGINE.sprites.Player.x=0;ENGINE.sprites.Player.y=0;Object.assign(ENGINE.sprites.Player.variables,{"Vel X":0,"Vel Y":0});SENSING.keys={w:true,d:true}`);for(let i=0;i<10;i++)await e.tick();const diagonal=e.run('Math.hypot(ENGINE.sprites.Player.x,ENGINE.sprites.Player.y)');assert.ok(Math.abs(straight-diagonal)<.001);
    // Opposite keys cancel: the player glides to a stop (smooth braking), then stays put.
    e.run(`SENSING.keys={a:true,d:true,w:true,s:true}`);for(let i=0;i<30;i++)await e.tick();const x=e.run('ENGINE.sprites.Player.x'),y=e.run('ENGINE.sprites.Player.y');for(let i=0;i<5;i++)await e.tick();assert.equal(e.run('ENGINE.sprites.Player.x'),x);assert.equal(e.run('ENGINE.sprites.Player.y'),y);
    e.run(`SENSING.keys={arrowleft:true,arrowdown:true}`);for(let i=0;i<10;i++)await e.tick();assert.ok(e.run('ENGINE.sprites.Player.x')<x);assert.ok(e.run('ENGINE.sprites.Player.y')<y);
    e.run(`SENSING.keys={arrowright:true}`);for(let i=0;i<200;i++)await e.tick();assert.ok(e.run('ENGINE.sprites.Player.x-ENGINE.sprites.Player.width/2>ENGINE.width/2'));
    e.run(`SENSING.keys={arrowup:true}`);for(let i=0;i<200;i++)await e.tick();assert.ok(e.run('ENGINE.sprites.Player.y-ENGINE.sprites.Player.height/2>ENGINE.height/2'));
    const offstageX=e.run('ENGINE.sprites.Player.x'),offstageY=e.run('ENGINE.sprites.Player.y');e.run('resizeGame()');assert.equal(e.run('ENGINE.sprites.Player.x'),offstageX);assert.equal(e.run('ENGINE.sprites.Player.y'),offstageY);
    e.run(`SENSING.keys={arrowleft:true}`);for(let i=0;i<400;i++)await e.tick();assert.ok(e.run('ENGINE.sprites.Player.x+ENGINE.sprites.Player.width/2<-ENGINE.width/2'));
    e.run(`SENSING.keys={arrowdown:true}`);for(let i=0;i<400;i++)await e.tick();assert.ok(e.run('ENGINE.sprites.Player.y+ENGINE.sprites.Player.height/2<-ENGINE.height/2'));
    e.run(`ENGINE.variables.Scene='Elsewhere'`);await e.tick();await e.tick();
    assert.equal(e.run('[...ENGINE.activeScripts].some(context=>!context.scriptName.endsWith("(animation)"))'),false);
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('World party portraits switch main characters and keep each character’s live resources',async()=>{
    const e=effectsEngine();
    const save=(await import('../data/player-registration.mjs')).createInitialData();
    save.active_team={main:['c1','c2','c3'],support:['c5']};
    const {dbs}=await useMLGameData(e,save);
    for(const file of PROGRAM_FILES)e.run(fs.readFileSync(new URL('../JScratch/program/'+file,import.meta.url),'utf8'));
    e.run('ENGINE.functions=new Map(ENGINE.program.filter(b=>b.type==="defineFunction").map(b=>[b.name,b]));broadcastMessage("World")');
    for(let i=0;i<25;i++)await e.tick();
    const portraits=e.run('Object.values(ENGINE.sprites).filter(sprite=>sprite.name.startsWith("ui-party-"))');
    assert.equal(portraits.length,3);
    for(const [index,key] of ['c1','c2','c10'].entries()){
        assert.equal(portraits[index]._uiSnapshot.values.icon,dbs.character[key].profile_image);
        assert.equal(portraits[index]._uiSnapshot.values.portrait,true);
        assert.equal(portraits[index].coordinateMode,'screen');
        assert.equal(portraits[index].coordinateHorizontal,'right');
    }
    assert.ok(portraits[0].y>portraits[1].y&&portraits[1].y>portraits[2].y);
    assert.ok(portraits[0]._uiSnapshot.values._portraitOpacity>portraits[2]._uiSnapshot.values._portraitOpacity);
    assert.equal(e.run('resolveValue(activeTeamCharacter("support 1"))'),'C3');
    e.run('ENGINE.variables["C1 health"]=800;ENGINE.variables["C2 health"]=600;ENGINE.variables["C10 mana"]=70');
    const click=async(index,key)=>{
        e.run(`(()=>{
            const point=spriteCanvasPosition(ENGINE.sprites["ui-party-${index}"]);
            const rect=canvas.getBoundingClientRect();
            getMousePosition({clientX:rect.left+point.x*ENGINE.displayScale,clientY:rect.top+point.y*ENGINE.displayScale});
            uiPress({pointerType:"touch"});
        })()`);
        for(let i=0;i<3;i++)await e.tick();
        assert.equal(e.run('resolveValue(getVar("Active Character"))'),key.toUpperCase());
        assert.equal(e.run('ENGINE.variables.P1'),key.toUpperCase());
        // Avery (C1) uses the top-down animator; the others keep their character costume.
        if(key==='c1')assert.match(e.run('ENGINE.sprites.Player.costume'),/^images\/world\/avery\//);
        else assert.equal(e.run('ENGINE.sprites.Player.costume'),dbs.character[key].costume_1.preview_path);
        assert.deepEqual(Array.from(portraits,sprite=>sprite._uiSnapshot.values.selected),[1,2,3].map(slot=>slot===index));
    };
    await click(2,'c2');
    assert.equal(e.run('ENGINE.sprites["ui-hp"]._uiSnapshot.values.value'),600);
    await click(3,'c10');
    assert.ok(e.run('ENGINE.sprites["ui-mp"]._uiSnapshot.values.value')>=70);
    const attack=e.run('resolveValue(mlEffectiveStat("attack","C10"))');
    const defense=e.run('resolveValue(mlEffectiveStat("defense","Training Dummy"))');
    const piercing=e.run('resolveValue(mlEffectiveStat("piercing","C10"))');
    const effectiveDefense=defense*(1-piercing*.005);
    const dummyHP=e.run('resolveValue(mlEnemyInfo("Training Dummy","current.health"))');
    // Tapping a dummy swings the active character's basic attack instead of dealing free click damage.
    // Kiara's claws reach about 22 units in front: stand below the dummy, facing it.
    e.run('ENGINE.sprites.Player.x=0;ENGINE.sprites.Player.y=40;ENGINE.sprites.Player.variables.Facing="up";Math.random=()=>.99;uiRunClickHats(ENGINE.sprites["Training Dummy"])');
    await e.flush();for(let i=0;i<6;i++)await e.tick();
    assert.ok(e.run('resolveValue(mlEnemyInfo("Training Dummy","current.health"))')<dummyHP);
    void attack,effectiveDefense;
    const kiaraHP=e.run('ENGINE.variables["C10 health"]');
    e.run('uiRunClickHats(ENGINE.sprites.Player)');
    await e.flush();
    assert.equal(e.run('ENGINE.variables["C10 health"]'),kiaraHP-attack);
    assert.equal(e.run('ENGINE.variables["C1 health"]'),800);
    await click(1,'c1');
    assert.equal(e.run('ENGINE.sprites["ui-hp"]._uiSnapshot.values.value'),800);
    await e.settle(e.run(`executeBlocks([
        mlApplyEffect("attack-up","C2",20,"C10"),
        setVar("Off-field attack",mlEffectiveStat("attack","C2")),
        setVar("Dummy HP",mlEnemyInfo(1,"current.health")),
        mlDealScaledDamage(listItem("Active Enemies",1),"C2",100,"attack","physical","indirect",{canCrit:false}),
        mlApplyEffect("enlightened","C10",20,listItem("Active Enemies",1)),
    ],createScriptContext())`));
    assert.equal(e.run('ENGINE.variables.P1'),'C1');
    assert.ok(e.run('ENGINE.variables["Off-field attack"]>ENGINE.variables["C2 attack"]'));
    assert.ok(e.run('Math.abs(ENGINE.variables["Dummy HP"]-resolveValue(mlEnemyInfo(1,"current.health"))-ENGINE.variables["Off-field attack"])')<1e-8);
    assert.equal(e.run('resolveValue(mlEffectStacks("enlightened","C10"))'),1);
    await e.settle(e.run('executeBlock(mlSpawnEnemyWave([{enemy:"training-dummy",sprite:"Second Dummy",bar:"boss"}]),createScriptContext())'));
    assert.equal(e.run('resolveValue(targetsInRange("Active Enemies","Player",1000))'),4);
    e.run(`for(const name of ["Training Dummy","Training Dummy 2","Training Dummy 3","Second Dummy"])ENGINE.sprites[name].variables.health=0;
        ENGINE.variables["C1 health"]=0;ENGINE.variables["C2 health"]=0;`);
    // Defeated dummies fade for 0.3 s before removal and respawn after 3 s.
    for(let i=0;i<6;i++)await e.tick(100);
    assert.equal(e.run('resolveValue(listLength("Active Enemies"))'),0);
    assert.equal(e.run('Object.keys(ENGINE.sprites).some(name=>name.includes("Dummy"))'),false);
    assert.equal(e.run('ENGINE.variables["Active Character"]'),'C10');
    assert.equal(portraits[0].touchable,false);
    assert.equal(portraits[1].opacity,.3);
    e.run('uiRunClickHats(ENGINE.sprites["ui-party-1"])');
    await e.tick();
    assert.equal(e.run('ENGINE.variables["Active Character"]'),'C10');
    e.run('ENGINE.variables["C10 health"]=0');
    for(let i=0;i<3;i++)await e.tick();
    assert.equal(e.run('ENGINE.variables["Active Character"]'),'');
    assert.equal(e.run('ENGINE.sprites.Player.visible'),false);
    e.run('ENGINE.variables["C2 health"]=100');
    for(let i=0;i<3;i++)await e.tick();
    assert.equal(e.run('ENGINE.variables["Active Character"]'),'C2');
    assert.equal(e.run('ENGINE.sprites.Player.visible'),true);
    for(let i=0;i<35;i++)await e.tick(100);
    assert.equal(e.run('resolveValue(listLength("Active Enemies"))'),3);
    assert.equal(e.run('Object.hasOwn(ENGINE.sprites,"Second Dummy")'),false);
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('World skill pages share Basic and Dash, use JSON stages and costs, and show a dual-element hit',async()=>{
    const e=effectsEngine();
    const {dbs}=await useMLGameData(e);
    for(const file of PROGRAM_FILES)e.run(fs.readFileSync(new URL('../JScratch/program/'+file,import.meta.url),'utf8'));
    // Touch layout: two pages of skills behind the ⇄ button.
    e.run('touchScreen=()=>true;ENGINE.functions=new Map(ENGINE.program.filter(b=>b.type==="defineFunction").map(b=>[b.name,b]));Math.random=()=>.99;broadcastMessage("World")');
    for(let i=0;i<12;i++)await e.tick();
    const click=async button=>{
        e.run(`uiRunClickHats(ENGINE.sprites["ui-${button}"])`);
        await e.tick();
        e.run('render()');
    };
    const skill=id=>e.run(`ENGINE.sprites["ui-skill-${id}"]`);
    const last=()=>e.run('Object.values(ENGINE.sprites).filter(sprite=>sprite.uiCombatNumber).at(-1)');
    assert.equal(skill('basic')._uiSnapshot.values.icon,dbs.character.c1.skills_path+'/skill_b/b1.svg');
    assert.equal(e.run('ENGINE.variables.Device'),'mobile');assert.equal(e.run('TOUCH_CONTROLS.mode'),'dpad');
    assert.equal(skill('special1').visible,true);
    assert.equal(skill('ultimate').visible,false);
    assert.ok(skill('page').y<skill('special1').y);
    assert.ok(skill('page').x>skill('basic').x);
    assert.ok(skill('dash').y>skill('special1').y);
    assert.equal(skill('special1').y,skill('special2').y);
    assert.ok(skill('special1').y>skill('basic').y);
    // Attacks only land when their effect touches the enemy: stand below the dummy, facing it.
    e.run('ENGINE.sprites.Player.x=0;ENGINE.sprites.Player.y=40;ENGINE.sprites.Player.variables.Facing="up"');
    const before=e.run('Object.values(ENGINE.sprites).filter(sprite=>sprite.uiCombatNumber).length');
    e.run('ENGINE.sprites.Player.y=-200');
    await click('skill-basic');for(let i=0;i<6;i++)await e.tick();
    assert.equal(e.run('Object.values(ENGINE.sprites).filter(sprite=>sprite.uiCombatNumber).length'),before,'a swing out of reach deals no damage');
    assert.equal(e.run('resolveValue(activeTeamStats("energy","C1"))'),0);
    for(let i=0;i<30;i++)await e.tick(100); // let the combo reset
    e.run('ENGINE.sprites.Player.y=40');
    await click('skill-basic');for(let i=0;i<6;i++)await e.tick();
    const first=Number(last().text);
    // A tap during the swing is queued and swung once the basic interval has passed.
    await click('skill-basic');
    assert.equal(e.run('ENGINE.variables["Basic: Queued"]'),true);
    for(let i=0;i<5;i++)await e.tick(100);
    assert.equal(e.run('ENGINE.variables["Basic: Queued"]'),false);
    assert.ok(Number(last().text)>first);
    assert.equal(e.run('resolveValue(activeTeamStats("energy","C1"))'),16);
    const mana=e.run('ENGINE.variables["C1 mana"]');
    await click('skill-special1');
    assert.equal(e.run('ENGINE.variables["C1 mana"]'),mana-120);
    assert.ok(e.run('ENGINE.clones.some(clone=>clone.cloneName==="Skill Effect"&&clone.variables.Script==="Avery: Searching Sphere"&&!clone.deleted)'));
    assert.ok(skill('special1')._uiSnapshot.values.cooldown>13);
    await click('skill-special1');
    assert.equal(e.run('ENGINE.variables["C1 mana"]'),mana-120);
    for(let i=0;i<40;i++)await e.tick(100); // orbs home in, implode and finish
    assert.equal(e.run('ENGINE.clones.some(clone=>clone.variables.Script==="Avery: Searching Sphere"&&!clone.deleted)'),false);
    await click('skill-page');
    assert.equal(skill('basic').visible,true);
    assert.equal(skill('dash').visible,true);
    assert.equal(skill('special1').visible,false);
    assert.equal(skill('technical').visible,true);
    assert.equal(skill('ultimate').visible,true);
    assert.deepEqual([skill('technical').x,skill('technical').y],[skill('special1').x,skill('special1').y]);
    assert.deepEqual([skill('ultimate').x,skill('ultimate').y],[skill('special2').x,skill('special2').y]);
    const painting=e.run(`(()=>{
        const {values,width,height}=ENGINE.sprites["ui-skill-ultimate"]._uiSnapshot;
        const drawn={};
        const context={
            globalAlpha:1, translate(){}, scale(){}, save(){}, restore(){}, beginPath(){}, fill(){},
            arc(x,y,radius){this.radius=radius;}, clip(){drawn.clipDiameter=2*this.radius;},
            drawImage(image,x,y,w){drawn.iconWidth=w;drawn.iconOpacity=this.globalAlpha;},
            stroke(){drawn.ringWidth=this.lineWidth;},
        };
        UI_PAINTERS.skill(context,values,width,height,{source:{},width:20,height:20});
        return drawn;
    })()`);
    assert.equal(painting.iconWidth,painting.clipDiameter);
    assert.ok(Math.abs(painting.iconOpacity-.56)<1e-8);
    assert.equal(painting.ringWidth,1.2);
    await click('party-2');
    assert.equal(e.run('ENGINE.variables["HUD: Skill Page"]'),1);
    assert.equal(skill('special1').visible,true);
    await click('party-1');
    const shortcut=e.run('ENGINE.sprites["ui-ultimate-party-2"]');
    assert.equal(shortcut.y,e.run('ENGINE.sprites["ui-party-2"].y'));
    assert.equal(shortcut.visible,false);
    assert.equal(shortcut._uiSnapshot.values.selected,false);
    for(const [index,element] of ['Light','Water','Wind'].entries()){
        assert.equal(e.run(`ENGINE.sprites["ui-ultimate-party-${index+1}"]._uiSnapshot.values.glowElement`),element);
    }
    await click('ultimate-party-2');
    assert.equal(e.run('ENGINE.variables["Active Character"]'),'C1');
    e.run('PLAYER.data.character_builds.c2.loadout.ultimate=["U2"];ENGINE.variables["C2 energy"]=100');
    e.run('render()');
    assert.equal(shortcut._uiSnapshot.values.icon,dbs.character.c2.skills_path+'/skill_b/u2.svg');
    assert.equal(shortcut.visible,true);
    assert.equal(shortcut._uiSnapshot.values.selected,true);
    await click('skill-page');
    await click('ultimate-party-2');
    assert.equal(e.run('ENGINE.variables["Active Character"]'),'C2');
    assert.equal(e.run('ENGINE.variables["HUD: Skill Page"]'),1);
    assert.equal(shortcut.visible,false);
    assert.equal(shortcut._uiSnapshot.values.selected,false);
    assert.equal(e.run('ENGINE.variables["C2 energy"]'),0);
    assert.deepEqual(Array.from(last()._uiSnapshot.values.asteriskColors),[elementColors.get('--mlg-element-dark')]);
    assert.equal(last().color,elementColors.get('--mlg-element-water'));
    e.run('ENGINE.sprites.Player.variables.Facing="right"');
    const x=e.run('ENGINE.sprites.Player.x');
    await click('skill-dash');
    assert.ok(e.run('ENGINE.sprites.Player.x')>x);
    assert.deepEqual(Array.from(e.run('ENGINE.errors'),error=>error.message),[]);
});

test('World switches to the compact skill pages when the desktop row reaches the HP bar',async()=>{
    const e=effectsEngine();
    await useMLGameData(e);
    for(const file of PROGRAM_FILES)e.run(fs.readFileSync(new URL('../JScratch/program/'+file,import.meta.url),'utf8'));
    e.run('touchScreen=()=>false;ENGINE.functions=new Map(ENGINE.program.filter(b=>b.type==="defineFunction").map(b=>[b.name,b]));broadcastMessage("World")');
    for(let i=0;i<20;i++)await e.tick();
    const readUI=(id,key)=>e.run(`ENGINE.sprites["ui-${id}"].${key}`);
    const resize=async width=>{
        e.sandbox.innerWidth=width;
        e.run('resizeGame()');
        await e.tick();await e.tick();
    };
    // At 387 stage units the leftmost button still has half a unit of clearance.
    await resize(387);
    assert.equal(readUI('skill-page','visible'),false);
    assert.equal(readUI('skill-ultimate','visible'),true);
    assert.equal(readUI('hp','y'),30);
    await resize(386);
    assert.equal(readUI('skill-page','visible'),true);
    assert.equal(readUI('skill-ultimate','visible'),false);
    assert.equal(readUI('skill-special1','visible'),true);
    assert.equal(readUI('key-ultimate','visible'),false);
    assert.equal(readUI('hp','y'),30);
    assert.equal(e.run('TOUCH_CONTROLS.mode'),'off');
    e.run('uiRunClickHats(ENGINE.sprites["ui-skill-page"])');
    await e.tick();
    e.run('render()');
    assert.equal(readUI('skill-ultimate','visible'),true);
    assert.equal(readUI('skill-special1','visible'),false);
    // The bars never move: bottom middle even on the narrowest screens, with the camera centered on the player.
    await resize(225);
    assert.equal(readUI('hp','y'),30);assert.equal(readUI('mp','y'),24);assert.equal(readUI('hp','x'),0);
    assert.equal(e.run('ENGINE.variables["Camera: Offset Y"]'),0);
    await resize(600);
    assert.equal(readUI('skill-page','visible'),false);
    assert.equal(readUI('key-ultimate','visible'),true);
    assert.equal(readUI('hp','y'),30);
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('ML group targets cover the whole roster once and use each living enemy’s own stats',async()=>{
    const e=effectsEngine();
    await useMLGameData(e);
    const run=blocks=>e.settle(e.run(`executeBlocks([${blocks}],createScriptContext())`));
    const read=block=>e.run(`resolveValue(${block})`);
    e.run('PLAYER.data.active_team={main:["c1","c2","c10"],support:["c1","c3"]}');
    await run(`loadActiveTeamStats(),
        mlApplyEffect("angel-touch", "all party members", "i", "C1"),
        mlRemoveEffect("angel-touch", "main party"),
        mlApplyEffect("angel-touch", "all party members", "i", "C1")`);
    assert.equal(read('mlEffectStacks("angel-touch","C1")'),1,'duplicate party slots still get one stack');
    assert.equal(read('mlEffectStacks("angel-touch","C3")'),2,'main-only removal leaves support alone');
    await run(`mlSpawnEnemyWave([
        {enemy:"training-dummy",sprite:"Near",stats:{health:1000}},
        {enemy:"training-dummy",sprite:"Far",x:20000,stats:{health:2000}},
        {enemy:"training-dummy",sprite:"Defeated",stats:{health:1000}},
    ])`);
    e.run('ENGINE.sprites.Defeated.variables.health=0');
    await run(`mlApplyEffect("shield", "all enemies", "i", "C1", {stat:"health",percent:10}),
        mlSpendShield("shield", "all enemies", 40),
        mlForEachActor("all enemies",
            mlChangeResource("health", mlCurrentActor(), mult(activeTeamStats("max_health",mlCurrentActor()),-.1)),
        ),
        mlDealDamage(50, "all enemies", "C1", {indirect:true,healthOnly:true,canCrit:false}),
        setVar("Group Hit", mlHitLanded()),
        setVar("Actor Outside Group", mlCurrentActor())`);
    assert.equal(read('mlShieldCapacity("shield","Near")'),60);
    assert.equal(read('mlShieldCapacity("shield","Far")'),160);
    assert.equal(read('mlShieldCapacity("shield","Defeated")'),0);
    assert.equal(read('activeTeamStats("health","Near")'),850);
    assert.equal(read('activeTeamStats("health","Far")'),1750);
    assert.equal(read('activeTeamStats("health","Defeated")'),0);
    assert.equal(read('getVar("Group Hit")'),true);
    assert.equal(read('getVar("Actor Outside Group")'),'');
    assert.deepEqual(Array.from(e.run('ENGINE.errors'),error=>error.message),[]);
});

test('World Aqua Mode blocks spend shield off-field and remove the party buff when toggled off',async()=>{
    const e=effectsEngine();
    await useMLGameData(e);
    for(const file of PROGRAM_FILES)e.run(fs.readFileSync(new URL('../JScratch/program/'+file,import.meta.url),'utf8'));
    e.run('ENGINE.functions=new Map(ENGINE.program.filter(b=>b.type==="defineFunction").map(b=>[b.name,b]));broadcastMessage("World")');
    for(let i=0;i<12;i++)await e.tick();
    const run=blocks=>e.settle(e.run(`executeBlocks([${blocks}],createScriptContext())`));
    const read=block=>e.run(`resolveValue(${block})`);
    e.run('PLAYER.data.character_builds.c1.loadout.technical=["T1"]');
    await run('mlApplyEffect("shield","C1","i","C1",{amount:250}),callFunction("Skills: Cast","C1","technical"),callFunction("Game: Switch Party Character","C2")');
    assert.equal(read('getVar("Active Character")'),'C2');
    assert.equal(read('mlEffectStacks("aqua-form","C1")'),1);
    assert.equal(read('mlShieldCapacity("shield","C1")'),250);
    for(let i=0;i<11;i++)await e.tick(100);
    const drain=read('teamStats("health","C1")')*.01;
    assert.equal(read('mlShieldCapacity("shield","C1")'),250-drain);
    assert.equal(read('mlEffectStacks("aqua-guard","C2")'),1);
    await run('callFunction("Game: Switch Party Character","C1"),callFunction("Skills: Cast","C1","technical")');
    assert.equal(read('mlEffectStacks("aqua-form","C1")'),0);
    assert.equal(read('mlEffectStacks("aqua-guard","C2")'),0);
    assert.deepEqual(Array.from(e.run('ENGINE.errors'),error=>error.message),[]);
});

test('World depth sorting changes as the player crosses the enemy feet and attaches the overhead bar',async()=>{
    const e=effectsEngine(effectCatalog,{effectHudLayer:true});
    await useMLGameData(e);
    for(const file of PROGRAM_FILES)e.run(fs.readFileSync(new URL('../JScratch/program/'+file,import.meta.url),'utf8'));
    e.run('ENGINE.functions=new Map(ENGINE.program.filter(b=>b.type==="defineFunction").map(b=>[b.name,b]));broadcastMessage("World")');
    await e.flush();for(let i=0;i<25;i++)await e.tick();
    await e.settle(e.run('executeBlock(mlEnemyHealthBar("Training Dummy","above"),createScriptContext())'));
    // Only the first dummy takes part: the extra arena dummies' overhead bars would also mask the player.
    await e.settle(e.run('executeBlocks([deleteSprite("Training Dummy 2"),deleteSprite("Training Dummy 3")],createScriptContext())'));
    e.run('ENGINE.sprites["Training Dummy"].y=45;Object.assign(ENGINE.camera,{x:0,y:0,follow:null})');
    e.run(`const trackedDepth=[];
        for(const name of ["Player","Training Dummy","ui-enemy-hp-Training Dummy"]){
            const s=ENGINE.sprites[name],original=s.draw;
            s.draw=function(context=ctx,mask=false){
                trackedDepth.push([name,mask?"mask":context===ctx?"stage":"hud"]);
                return original.call(this,context,mask);
            };
        }`);
    const cross=async y=>{
        e.run(`ENGINE.sprites.Player.y=${y}`);
        await e.tick();await e.tick();
        return JSON.parse(e.run('trackedDepth.length=0;render();JSON.stringify(trackedDepth)'));
    };
    const enemy='Training Dummy',bar='ui-enemy-hp-Training Dummy';
    assert.deepEqual(await cross(50),[['Player','stage'],[enemy,'stage'],[bar,'hud']]);
    assert.deepEqual(await cross(-60),[[enemy,'stage'],[bar,'hud'],['Player','stage'],['Player','mask']]);
    assert.equal(e.run('ENGINE.sprites["ui-enemy-hp-Training Dummy"].layer'),e.run('ENGINE.sprites["Training Dummy"].layer'));
    await e.settle(e.run('executeBlock(mlEnemyHealthBar("Training Dummy","boss"),createScriptContext())'));
    assert.deepEqual(await cross(-60),[[enemy,'stage'],['Player','stage'],[bar,'hud']]);
    // Walk through the narrow crossing while using a costume of a different height.
    // The body, shadow and hitbox all move with the same ground point.
    await e.settle(e.run('executeBlock(spriteSetSize("Player",1.2),createScriptContext())'));
    await cross(35);
    const foreground=()=>e.run('ENGINE.sprites.Player.layer>ENGINE.sprites["Training Dummy"].layer');
    assert.equal(foreground(),true);
    e.run('SENSING.keys={w:true}');
    for(let i=0;i<20;i++)await e.tick(16);
    assert.equal(foreground(),false);
    e.run('SENSING.keys={s:true}');
    for(let i=0;i<28;i++)await e.tick(16);
    assert.equal(foreground(),true);
    assert.equal(e.run('ENGINE.sprites["Player Shadow"].layer'),e.run('ENGINE.sprites.Player.layer-.4'));
    assert.equal(e.run('ENGINE.sprites["Player Shadow"].y'),e.run('ENGINE.sprites.Player.y-48'));
    assert.equal(e.run('ENGINE.sprites["Player Hitbox"].y'),e.run('ENGINE.sprites.Player.y-6'));
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('crisp pixels and GIF autoplay stay enabled through legacy settings, resize, and restart',async()=>{
    const e=engine();assert.equal(e.run('ENGINE.pixelCrisp'),true);assert.equal(e.run('ENGINE.gifAutoPlay'),true);
    e.run('MLGame.configure({pixelCrisp:false,gifAutoPlay:false});resizeGame();render()');
    assert.equal(e.run('ctx.imageSmoothingEnabled'),false);assert.equal(e.run('canvas.style.imageRendering'),'pixelated');
    await e.settle(e.run('startRuntime()'));assert.equal(e.run('ENGINE.pixelCrisp'),true);assert.equal(e.run('ENGINE.gifAutoPlay'),true);
    e.run('ENGINE.program=[];setPixelCrisp(false);setGifAutoPlay(false)');await e.settle(e.run('executeProgram()'));
    assert.equal(e.run('ctx.imageSmoothingEnabled'),false);assert.equal(e.run('ENGINE.gifAutoPlay'),true);
    const html=fs.readFileSync(new URL('../JScratch/canvas.html',import.meta.url),'utf8');
    assert.ok(!html.includes('game-settings'));assert.ok(!html.includes('jscratch-media-settings'));
});

test('GIF clock freezes only while paused and resumes automatically',async()=>{
    const e=engine();await e.tick();await e.tick();const start=e.run('ENGINE.animationClock');assert.ok(start>0);
    e.run('pauseRuntime()');await e.tick(100);assert.equal(e.run('ENGINE.animationClock'),start);
    e.run('resumeRuntime();MLGame.configure({gifAutoPlay:false})');await e.tick(100);assert.equal(e.run('ENGINE.animationClock'),start+100);
});

test('mouse collision uses source alpha, including partially opaque pixels, rotation, flips and full ghost',()=>{
    const e=engine();e.run(`const maskedSprite=new Sprite('masked');maskedSprite.width=maskedSprite.height=4;maskedSprite.loaded=true;const pixels=new Uint8ClampedArray(4*4*4);pixels[3]=255;pixels[63]=1;maskedSprite.image={naturalWidth:4,naturalHeight:4,testPixels:pixels};ENGINE.sprites.masked=maskedSprite;function pointAt(x,y){SENSING.mouseX=x+canvas.width/2;SENSING.mouseY=-y+canvas.height/2;return resolveValue(touchingMouse('masked'));}`);
    assert.equal(e.run('pointAt(-1.5,1.5)'),true);assert.equal(e.run('pointAt(.5,.5)'),false);assert.equal(e.run('pointAt(1.5,-1.5)'),true);
    e.run('maskedSprite.effects.ghost=100');assert.equal(e.run('pointAt(-1.5,1.5)'),true);assert.equal(e.run('pointAt(.5,.5)'),false);
    e.run('maskedSprite.rotation=90');assert.equal(e.run('pointAt(1.5,1.5)'),true);assert.equal(e.run('pointAt(-1.5,1.5)'),false);
    e.run('maskedSprite.rotation=0;maskedSprite.flipX=-1');assert.equal(e.run('pointAt(1.5,1.5)'),true);
});

test('sprite collision rejects transparent margins and holes, and ignores ghost effects',()=>{
    const e=engine();e.run(`const a=new Sprite('a'),b=new Sprite('b');for(const s of [a,b]){s.width=s.height=4;s.loaded=true;}const pa=new Uint8ClampedArray(64),pb=new Uint8ClampedArray(64);pa[3]=255;pb[15]=1;a.image={naturalWidth:4,naturalHeight:4,testPixels:pa};b.image={naturalWidth:4,naturalHeight:4,testPixels:pb};ENGINE.sprites.a=a;ENGINE.sprites.b=b;`);
    assert.equal(e.run(`resolveValue(touchingSprite('a','b'))`),false);
    e.run('b.x=-3');assert.equal(e.run(`resolveValue(touchingSprite('a','b'))`),true);
    e.run('a.effects.ghost=b.effects.ghost=100');assert.equal(e.run(`resolveValue(touchingSprite('a','b'))`),true);
    const reads=e.stats.reads;e.run(`resolveValue(touchingSprite('a','b'))`);assert.equal(e.stats.reads,reads);
    e.run('b.visible=false');assert.equal(e.run(`resolveValue(touchingSprite('a','b'))`),false);
});

test('GIF frame timing, looping and restart use the decoded costume timeline',()=>{
    const e=engine(),bytes=fs.readFileSync(new URL('../JScratch/images/world/costume1_idle1.gif',import.meta.url));
    e.sandbox.gifBytes=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
    e.run(`const animation=createGifAnimation(JScratchGIF.parseGIF(gifBytes));animation.frame(0)`);assert.equal(e.run('animation.index'),0);
    e.run('animation.frame(499)');assert.equal(e.run('animation.index'),0);e.run('animation.frame(500)');assert.equal(e.run('animation.index'),1);e.run('animation.frame(3000)');assert.equal(e.run('animation.index'),0);
    e.run('animation.frame(3500)');assert.equal(e.run('animation.index'),1);e.run('ENGINE.animationEpoch++;animation.frame(3500)');assert.equal(e.run('animation.index'),0);
});

test('animated alpha masks and effects refresh only when the decoded frame changes',()=>{
    const e=engine();e.run(`const actor=new Sprite('animated');actor.width=actor.height=4;actor.loaded=true;actor.image={naturalWidth:4,naturalHeight:4};ENGINE.sprites.animated=actor;const leftPixels=new Uint8ClampedArray(64),rightPixels=new Uint8ClampedArray(64);leftPixels[3]=255;rightPixels[15]=255;const leftFrame={naturalWidth:4,naturalHeight:4,testPixels:leftPixels},rightFrame={naturalWidth:4,naturalHeight:4,testPixels:rightPixels};imageMedia.set(actor.image,{animation:{frame(clock){return {source:clock<50?leftFrame:rightFrame,width:4,height:4,version:clock<50?1:2};}}});SENSING.mouseX=canvas.width/2-1.5;SENSING.mouseY=canvas.height/2-1.5;`);
    assert.equal(e.run(`resolveValue(touchingMouse('animated'))`),true);const reads=e.stats.reads;
    assert.equal(e.run(`resolveValue(touchingMouse('animated'))`),true);assert.equal(e.stats.reads,reads);
    e.run('ENGINE.animationClock=50');assert.equal(e.run(`resolveValue(touchingMouse('animated'))`),false);assert.equal(e.stats.reads,reads+1);
    e.run('SENSING.mouseX=canvas.width/2+1.5');assert.equal(e.run(`resolveValue(touchingMouse('animated'))`),true);
    e.run('actor.effects.brightness=20;applySpriteEffects(actor)');const effectReads=e.stats.reads;e.run('applySpriteEffects(actor)');assert.equal(e.stats.reads,effectReads);
    e.run('ENGINE.animationClock=0;applySpriteEffects(actor)');assert.equal(e.stats.reads,effectReads+1);
});

test('GIF frame boundaries tolerate fractional game-clock values',()=>{
    const e=engine(),bytes=fs.readFileSync(new URL('../JScratch/images/world/costume1_idle1.gif',import.meta.url));
    e.sandbox.gifBytes=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
    e.run(`ENGINE.animationClock=56.400000000000006;const parsed=JScratchGIF.parseGIF(gifBytes);for(const f of parsed.frames)if(f.gce)f.gce.delay=10;const timed=createGifAnimation(parsed);timed.frame(ENGINE.animationClock+200)`);assert.equal(e.run('timed.index'),2);
});

test('camera blocks accept live coordinates and zoom without changing sprite size or HUD scale',async()=>{
    const e=engine();e.run(`const target=new Sprite('target');target.x=120;target.y=-40;target.scale=.3;target.width=48;target.height=96;ENGINE.sprites.target=target;`);
    await e.settle(e.run(`executeBlocks([cameraTo(spriteX('target'),spriteY('target')),cameraZoom(2)],createScriptContext())`));
    assert.equal(e.run('ENGINE.camera.x'),120);assert.equal(e.run('ENGINE.camera.y'),-40);assert.equal(e.run('resolveValue(cameraZoom())'),2);
    assert.equal(e.run('ENGINE.unitScale'),2);assert.equal(e.run('ENGINE.viewWidth'),320);assert.equal(e.run('ENGINE.sprites.target.width'),48);assert.equal(e.run('ENGINE.sprites.target.scale'),.3);assert.equal(e.run('uiScale()'),1);
    e.run('SENSING.mouseX=canvas.width/2+40;SENSING.mouseY=canvas.height/2-20');assert.equal(e.run('getCanvasPoint().x'),140);assert.equal(e.run('getCanvasPoint().y'),-30);
    await e.settle(e.run(`executeBlock(cameraBy(5,6),createScriptContext())`));assert.equal(e.run('ENGINE.camera.x'),125);assert.equal(e.run('ENGINE.camera.y'),-34);
});

test('camera follows sprites and clones with offsets, can stop, and can jump once',async()=>{
    const e=engine();e.run(`ENGINE.sprites.player=new Sprite('player');ENGINE.sprites.player.x=100;ENGINE.sprites.player.y=20;`);
    await e.settle(e.run(`executeBlock(cameraFollow('player',10,-5),createScriptContext())`));e.run('ENGINE.sprites.player.x=200;render()');assert.equal(e.run('ENGINE.camera.x'),210);assert.equal(e.run('ENGINE.camera.y'),15);
    await e.settle(e.run(`executeBlock(cameraStopFollowing(),createScriptContext())`));e.run('ENGINE.sprites.player.x=300;render()');assert.equal(e.run('ENGINE.camera.x'),210);
    await e.settle(e.run(`executeBlock(cameraToSprite('player'),createScriptContext())`));assert.equal(e.run('ENGINE.camera.x'),300);e.run('ENGINE.sprites.player.x=400;render()');assert.equal(e.run('ENGINE.camera.x'),300);
    e.run(`const followedClone=new Sprite('player',true);followedClone.x=55;followedClone.y=66;const cloneCamera=createScriptContext(followedClone);`);
    await e.settle(e.run(`executeBlock(cameraFollow('self'),cloneCamera)`));assert.equal(e.run('ENGINE.camera.x'),55);e.run('followedClone.deleted=true;render()');assert.equal(e.run('ENGINE.camera.follow'),null);assert.equal(e.run('ENGINE.errors.length'),0);
});

test('camera JSON loads defaults for startup and reset, with safe fallback for invalid input',async()=>{
    const config={x:35,y:-60,zoom:1.5,follow:null,offsetX:0,offsetY:0,offscreenCulling:true};let url;
    const e=engine({fetch:async path=>{url=path;return {ok:true,json:async()=>config};}});
    await e.settle(e.run('startRuntime()'));assert.equal(url,'camera.json');assert.equal(e.run('ENGINE.camera.x'),35);assert.equal(e.run('ENGINE.camera.zoom'),1.5);
    await e.settle(e.run(`executeBlocks([cameraTo(800,900),cameraZoom(.5),cameraReset()],createScriptContext())`));assert.equal(e.run('ENGINE.camera.x'),35);assert.equal(e.run('ENGINE.camera.zoom'),1.5);
    assert.throws(()=>e.run('validateCameraConfig({zoom:0})'),/Invalid/);assert.throws(()=>e.run('validateCameraConfig({x:Infinity})'),/Invalid/);
    const bad=engine({fetch:async()=>({ok:true,json:async()=>({zoom:-1})})});await bad.settle(bad.run('startRuntime()'));assert.equal(bad.run('ENGINE.camera.x'),0);assert.equal(bad.run('ENGINE.camera.zoom'),1);
});

test('camera zoom persists through resize and rejects invalid values',async()=>{
    const e=engine();await e.settle(e.run(`executeBlock(cameraZoom(2),createScriptContext())`));e.run('resizeGame()');assert.equal(e.run('ENGINE.unitScale'),e.run('ENGINE.baseUnitScale*2'));assert.equal(e.run('ENGINE.viewWidth'),e.run('ENGINE.baseViewWidth/2'));
    await e.settle(e.run(`executeBlock(cameraZoom(0),createScriptContext())`));assert.equal(e.run('ENGINE.camera.zoom'),2);assert.match(e.run('ENGINE.errors.at(-1).message'),/greater than zero/);
});

test('offscreen culling skips effects and draw calls while leaving scripts and collisions active',async()=>{
    const e=engine();e.run(`const off=new Sprite('off');off.image={naturalWidth:10,naturalHeight:10};off.loaded=true;off.x=10000;off.effects.brightness=20;ENGINE.sprites.off=off;ENGINE.spriteOrderDirty=true;render()`);
    assert.equal(e.run('ENGINE.renderStats.culled'),1);assert.equal(e.run('ENGINE.renderStats.drawn'),0);assert.equal(e.stats.reads,0);assert.equal(e.stats.draws,0);
    await e.settle(e.run(`executeBlock(changeSpriteVarBy('off','ticks',1),createScriptContext())`));assert.equal(e.run('ENGINE.sprites.off.variables.ticks'),1);
    e.run(`const other=new Sprite('other');other.image=off.image;other.loaded=true;other.x=10000;ENGINE.sprites.other=other;`);assert.equal(e.run(`resolveValue(touchingSprite('off','other'))`),true);
    await e.settle(e.run(`executeBlock(cameraTo(10000,0),createScriptContext())`));e.run('ENGINE.spriteOrderDirty=true;render()');assert.equal(e.run('ENGINE.renderStats.drawn'),2);assert.equal(e.run('ENGINE.renderStats.culled'),0);
});

test('culling includes rotated edge-visible sprites and responds to zoom and camera changes',async()=>{
    const e=engine();e.run(`const edge=new Sprite('edge');edge.image={naturalWidth:10,naturalHeight:10};edge.loaded=true;edge.width=10;edge.height=100;edge.rotation=90;edge.x=350;ENGINE.sprites.edge=edge;ENGINE.spriteOrderDirty=true;render()`);assert.equal(e.run('ENGINE.renderStats.drawn'),1);
    await e.settle(e.run(`executeBlock(cameraZoom(2),createScriptContext())`));e.run('render()');assert.equal(e.run('ENGINE.renderStats.culled'),1);
    await e.settle(e.run(`executeBlock(cameraTo(350,0),createScriptContext())`));e.run('render()');assert.equal(e.run('ENGINE.renderStats.drawn'),1);
    e.run('ENGINE.camera.offscreenCulling=false;edge.x=10000;render()');assert.equal(e.run('ENGINE.renderStats.drawn'),1);
});

test('stopping during camera-config loading cannot start a stale program',async()=>{
    let complete;const e=engine({fetch:async()=>({ok:true,json:()=>new Promise(resolve=>complete=resolve)})});
    const pending=e.run('startRuntime()');await e.flush();e.run('stopRuntime()');complete({x:0,y:0,zoom:1});await e.settle(pending);
    assert.equal(e.run('ENGINE.running'),false);assert.equal(e.run('ENGINE.executedBlocks'),0);
});

test('background costumes pan and zoom in world space, and are culled offscreen',async()=>{
    const e=engine();e.run(`ENGINE.backgroundImage={naturalWidth:640,naturalHeight:360};ENGINE.backgroundLoaded=true;`);
    await e.settle(e.run(`executeBlock(cameraTo(100,50),createScriptContext())`));e.run('render()');assert.equal(e.run('ctx.lastDraw[0]'),-100);assert.equal(e.run('ctx.lastDraw[1]'),50);
    await e.settle(e.run(`executeBlock(cameraZoom(2),createScriptContext())`));e.run('render()');assert.equal(e.run('ctx.lastDraw[0]'),-520);assert.equal(e.run('ctx.lastDraw[1]'),-80);assert.equal(e.run('ctx.lastDraw[2]'),1280);
    await e.settle(e.run(`executeBlock(cameraTo(10000,10000),createScriptContext())`));const before=e.stats.draws;e.run('render()');assert.equal(e.stats.draws,before);
});

function solidFixture(){
    const e=engine();e.run(`const actor=new Sprite('Actor'),wall=new Sprite('Wall');actor.width=actor.height=2;wall.width=2;wall.height=100;wall.x=10;for(const body of [actor,wall]){body.image={naturalWidth:2,naturalHeight:2};body.loaded=true;ENGINE.sprites[body.name]=body;}`);return e;
}

test('lists use one-based indexes and can be modified through nested blocks',async()=>{
    const e=engine();e.run(`makeList('names',['A']);repeat(2,addToList('names','B'));insertInList('names',2,'C');replaceInList('names','last','D');deleteFromList('names',1);`);await e.settle(e.run('executeProgram()'));
    assert.equal(e.run(`resolveValue(listLength('names'))`),3);assert.equal(e.run(`resolveValue(listItem('names',1))`),'C');assert.equal(e.run(`resolveValue(listItem('names','last'))`),'D');assert.equal(e.run(`resolveValue(listContains('names','B'))`),true);
    await e.settle(e.run(`executeBlocks([setList('copy',getList('names')),deleteFromList('names','all')],createScriptContext())`));assert.equal(e.run(`resolveValue(listLength('names'))`),0);assert.equal(e.run(`resolveValue(listLength('copy'))`),3);
    await e.settle(e.run(`executeBlocks([clearList('copy'),deleteList('copy')],createScriptContext())`));assert.equal(e.run(`Object.hasOwn(ENGINE.lists,'copy')`),false);
});

test('solid movement is directional, opt-in, and sweeps through large distances without tunneling',async()=>{
    const e=solidFixture();await e.settle(e.run(`executeBlocks([spriteCollisionTargets('Actor',['Wall']),spriteSolid('Actor',true),moveBy('Actor',100,0)],createScriptContext())`));
    assert.ok(e.run('actor.x')<8);assert.ok(e.run('actor.x')>7.99999);assert.equal(e.run(`resolveValue(solidBlocked('Actor'))`),true);assert.equal(e.run(`resolveValue(solidContacts('Actor'))[0]`),'Wall');assert.equal(e.run(`resolveValue(touchingSprite('Actor','Wall'))`),false);
    await e.settle(e.run(`executeBlocks([spriteSolid('Wall',true),spriteCollisionTargets('Wall',['Someone Else']),moveBy('Wall',-20,0)],createScriptContext())`));assert.equal(e.run('wall.x'),-10);assert.equal(e.run(`resolveValue(solidBlocked('Wall'))`),false);
    await e.settle(e.run(`executeBlocks([spriteSolid('Actor',false),moveTo('Actor',-20,0)],createScriptContext())`));assert.equal(e.run('actor.x'),-20);assert.equal(e.run(`resolveValue(solidBlocked('Actor'))`),false);
});

test('collision targets can be stored in a live list and changed without reassigning the sprite',async()=>{
    const e=solidFixture();await e.settle(e.run(`executeBlocks([makeList('walls',['Wall']),spriteCollisionTargets('Actor',getList('walls')),spriteSolid('Actor',true),moveBy('Actor',100,0)],createScriptContext())`));assert.ok(e.run('actor.x')<8);
    await e.settle(e.run(`executeBlocks([clearList('walls'),moveBy('Actor',100,0)],createScriptContext())`));assert.ok(e.run('actor.x')>100);
    await e.settle(e.run(`executeBlocks([setList('walls',['Wall']),moveTo('Actor',0,0)],createScriptContext())`));assert.ok(e.run('actor.x')>12);assert.equal(e.run(`resolveValue(solidTargets('Actor'))[0]`),'Wall');
});

test('solid motion slides along walls and stops safely at a second wall',async()=>{
    const e=solidFixture();await e.settle(e.run(`executeBlocks([spriteSolid('Actor',true),spriteCollisionTargets('Actor',['Wall']),moveBy('Actor',20,20)],createScriptContext())`));assert.ok(Math.abs(e.run('actor.x')-8)<1e-5);assert.ok(Math.abs(e.run('actor.y')-20)<1e-5);
    e.run(`actor.x=actor.y=0;const ceiling=new Sprite('Ceiling');ceiling.width=100;ceiling.height=2;ceiling.y=15;ceiling.image={naturalWidth:2,naturalHeight:2};ceiling.loaded=true;ENGINE.sprites.Ceiling=ceiling;`);
    await e.settle(e.run(`executeBlocks([spriteCollisionTargets('Actor',['Wall','Ceiling']),moveBy('Actor',20,20)],createScriptContext())`));assert.ok(e.run('actor.y')<13);assert.ok(e.run('actor.y')>12.99999);assert.equal(e.run('actor.solidCollision.contacts.length'),2);
});

test('solids use costume alpha including ghosted sprites and let movement pass through holes',async()=>{
    const e=solidFixture();e.run(`const pixels=new Uint8ClampedArray(4*4*4);for(let y=0;y<4;y++)pixels[(y*4)*4+3]=255;wall.image={naturalWidth:4,naturalHeight:4,testPixels:pixels};wall.width=wall.height=4;wall.effects.ghost=100;`);
    await e.settle(e.run(`executeBlocks([spriteSolid('Actor',true),spriteCollisionTargets('Actor',['Wall']),moveBy('Actor',100,0)],createScriptContext())`));assert.ok(Math.abs(e.run('actor.x')-7)<1e-5);
    e.run(`actor.x=actor.y=0;const hole=new Uint8ClampedArray(4*4*4);for(let x=0;x<4;x++){hole[x*4+3]=255;hole[(12+x)*4+3]=255;}wall.image={naturalWidth:4,naturalHeight:4,testPixels:hole};wall.width=4;wall.height=10;`);
    await e.settle(e.run(`executeBlock(moveBy('Actor',100,0),createScriptContext())`));assert.equal(e.run('actor.x'),100);assert.equal(e.run(`resolveValue(solidBlocked('Actor'))`),false);
});

test('glides, target moves and off-stage motion respect solids; existing overlaps can escape',async()=>{
    const e=solidFixture();await e.settle(e.run(`executeBlocks([spriteSolid('Actor',true),spriteCollisionTargets('Actor',['Wall']),glideTo('Actor',100,0,.1)],createScriptContext())`));assert.ok(e.run('actor.x')<8);assert.ok(e.run('actor.x')>7.99999);
    e.run('actor.x=9');await e.settle(e.run(`executeBlock(moveTo('Actor',0,0),createScriptContext())`));assert.equal(e.run('actor.x'),0);
    await e.settle(e.run(`executeBlock(moveToSprite('Actor','Wall'),createScriptContext())`));assert.ok(Math.abs(e.run('actor.x')-8)<1e-5);
    e.run('actor.x=10000;wall.x=10010');await e.settle(e.run(`executeBlock(glideToSprite('Actor','Wall',0),createScriptContext())`));assert.ok(Math.abs(e.run('actor.x')-10008)<1e-5);
});

test('clones inherit solid settings and target lists can select clone families or individual IDs',async()=>{
    const e=solidFixture();await e.settle(e.run(`executeBlocks([spriteSolid('Actor',true),spriteCollisionTargets('Actor',['Wall'])],createScriptContext())`));
    e.run(`actor.costume='actor-test.png';wall.costume='wall-test.png';actor.image.complete=wall.image.complete=true;actor.scale=wall.scale=2/160;const copy=createClone(actor);copy.x=0;const obstacle=createClone(wall);obstacle.x=20;wall.x=1000;`);assert.equal(e.run('copy.solidCollision.enabled'),true);
    await e.settle(e.run(`executeBlock(moveBy('Actor',100,0),createScriptContext(copy))`));assert.ok(Math.abs(e.run('copy.x')-18)<1e-5);
    e.run('copy.x=0');await e.settle(e.run(`executeBlocks([spriteCollisionTargets('self',[obstacle.cloneIdName]),moveBy('self',100,0)],createScriptContext(copy))`));assert.ok(Math.abs(e.run('copy.x')-18)<1e-5);
    assert.equal(e.run('actor.solidCollision.targets[0]'),'Wall');
});

test('rotated solid surfaces slide without overlap and camera zoom does not change physics',async()=>{
    const e=solidFixture();e.run('wall.width=2;wall.height=20;wall.rotation=45');await e.settle(e.run(`executeBlocks([spriteSolid('Actor',true),spriteCollisionTargets('Actor',['Wall']),cameraZoom(3),moveBy('Actor',20,0)],createScriptContext())`));assert.ok(e.run('actor.y')>0);assert.equal(e.run(`resolveValue(touchingSprite('Actor','Wall'))`),false);assert.equal(e.run('ENGINE.errors.length'),0);
});

test('flat sample.js constructs examples for every registered command and reporter',()=>{
    const e=engine(),source=fs.readFileSync(new URL('../JScratch/program/sample.js',import.meta.url),'utf8');
    assert.ok(!source.includes('JSCRATCH_SAMPLES'));assert.ok(source.includes('// <----- Solid Collision Blocks ----->'));
    e.run(`const sampleExpected=Object.entries(ENGINE.blocks).map(([type,block])=>({type,command:!!block.execute,reporter:!!block.reporter}));
        const sampleCommands=new Set(),sampleReporters=new Set(),sampleOriginalCreate=createBlock;
        createBlock=(type,data)=>{sampleCommands.add(type);return sampleOriginalCreate(type,data);};
        for(const {type,reporter} of sampleExpected){
            if(!reporter)continue;
            const name=({spriteVariable:'getSpriteVar',cameraZoomValue:'cameraZoom'})[type]||type,original=window[name];
            if(typeof original!=='function')continue;
            window[name]=(...args)=>{const value=original(...args);if(value?.type==='operator')sampleReporters.add(value.operator);else if(value?.type)sampleReporters.add(value.type);return value;};
        }`);
    e.run(source);
    const missing=e.run(`sampleExpected.flatMap(({type,command,reporter})=>[...(command&&!sampleCommands.has(type)?['command '+type]:[]),...(reporter&&!sampleReporters.has(type)?['reporter '+type]:[])]).join(', ')`);
    assert.equal(missing,'');assert.equal(e.run('validateBlocks(ENGINE.program).join("\\n")'),'');
    assert.equal(e.run('ENGINE.executedBlocks'),0);assert.equal(e.run('Object.keys(ENGINE.variables).length'),0);
});

test('existing overlaps cannot be used to move deeper through an obstacle',async()=>{
    const e=solidFixture();e.run('actor.x=8.2');await e.settle(e.run(`executeBlocks([spriteSolid('Actor',true),spriteCollisionTargets('Actor',['Wall']),moveBy('Actor',100,0)],createScriptContext())`));assert.equal(e.run('actor.x'),8.2);assert.equal(e.run('actor.solidCollision.blocked'),true);
    await e.settle(e.run(`executeBlock(moveBy('Actor',-5,0),createScriptContext())`));assert.ok(Math.abs(e.run('actor.x')-3.2)<1e-10);
});

test('UI elements share Sprite identity, transforms, variables, effects and layer ordering',async()=>{
    const e=engine();await e.settle(e.run(`executeBlocks([uiBox('HUD',0,0,100,20,'#f00'),moveBy('HUD',30,40),setSpriteVar('HUD','Health',75),spriteSetSize('HUD',2),direction('HUD',30),facing('HUD','left'),spriteEffect('HUD','ghost',50),spriteLayer('HUD',8)],createScriptContext())`));
    assert.equal(e.run('ENGINE.sprites["ui-HUD"] instanceof Sprite'),true);assert.equal(e.run('ENGINE.sprites["ui-HUD"]'),e.run('ML_UI.elements["ui-HUD"]'));
    assert.equal(e.run('ENGINE.sprites["ui-HUD"].x'),30);assert.equal(e.run('ENGINE.sprites["ui-HUD"].y'),40);assert.equal(e.run('ENGINE.sprites["ui-HUD"].width'),200);assert.equal(e.run('ENGINE.sprites["ui-HUD"].height'),40);assert.equal(e.run('ENGINE.sprites["ui-HUD"].rotation'),30);assert.equal(e.run('ENGINE.sprites["ui-HUD"].flipX'),-1);assert.equal(e.run('ENGINE.sprites["ui-HUD"].effects.ghost'),50);assert.equal(e.run('ENGINE.sprites["ui-HUD"].variables.Health'),75);assert.equal(e.run('ENGINE.sprites["ui-HUD"].layer'),8);assert.equal(e.run('ENGINE.sprites["ui-HUD"].costume'),'');
    e.run('render()');assert.equal(e.run('ENGINE.renderStats.drawn'),1);assert.equal(e.run('ENGINE.errors.length'),0);
});

test('score text and health bars stay bound to live values without rebuilding costumes',async()=>{
    const e=engine();await e.settle(e.run(`executeBlocks([setVar('Score',10),setVar('HP',80),setVar('MaxHP',100),uiText('Scoreboard',join('Score: ',getVar('Score'))),uiProgressBar('HP Bar',0,0,200,20,getVar('HP'),getVar('MaxHP'))],createScriptContext())`));
    e.run('render()');assert.equal(e.run('ENGINE.sprites["ui-Scoreboard"].text'),'Score: 10');assert.equal(e.run('ENGINE.sprites["ui-HP Bar"].progress'),.8);const version=e.run('ENGINE.sprites["ui-HP Bar"].uiRevision');e.run('render()');assert.equal(e.run('ENGINE.sprites["ui-HP Bar"].uiRevision'),version);
    await e.settle(e.run(`executeBlocks([setVar('Score',25),setVar('HP',30)],createScriptContext())`));e.run('render()');assert.equal(e.run('ENGINE.sprites["ui-Scoreboard"].text'),'Score: 25');assert.equal(e.run('ENGINE.sprites["ui-HP Bar"].progress'),.3);assert.equal(e.run('ENGINE.sprites["ui-HP Bar"].uiRevision'),version+1);
    await e.settle(e.run(`executeBlocks([uiSetValue('HP Bar',15),uiSetMax('HP Bar',50),uiSet('Scoreboard','weight','bold')],createScriptContext())`));assert.equal(e.run('ENGINE.sprites["ui-HP Bar"].progress'),.3);assert.equal(e.run('ENGINE.sprites["ui-Scoreboard"].weight'),'bold');
});

test('UI bindings preserve clone contexts and explicit transform bindings can be released',async()=>{
    const e=engine();await e.settle(e.run(`executeBlocks([uiText('counter',getSpriteVar('counter','Points')),setSpriteVar('counter','Points',10)],createScriptContext())`));
    e.run(`const uiClone=createClone(ENGINE.sprites["ui-counter"]);const uiCloneContext=createScriptContext(uiClone);`);
    await e.settle(e.run(`executeBlocks([setSpriteVar('self','Points',20),uiSetText('self',getSpriteVar('self','Points'))],uiCloneContext)`));assert.equal(e.run('uiClone instanceof UISprite'),true);assert.equal(e.run('uiClone.text'),20);assert.equal(e.run('ENGINE.sprites["ui-counter"].text'),10);
    await e.settle(e.run(`executeBlocks([setVar('UI X',30),uiBind('counter','x',getVar('UI X'))],createScriptContext())`));e.run('ENGINE.variables["UI X"]=50;render()');assert.equal(e.run('ENGINE.sprites["ui-counter"].x'),50);
    await e.settle(e.run(`executeBlocks([uiUnbind('counter','x'),moveBy('counter',5,0)],createScriptContext())`));e.run('ENGINE.variables["UI X"]=100;render()');assert.equal(e.run('ENGINE.sprites["ui-counter"].x'),55);assert.equal(e.run('ENGINE.errors.length'),0);
});

test('UI deletes, clears and clones use shared sprite lifecycle without stale registry entries',async()=>{
    const e=engine();await e.settle(e.run(`executeBlocks([createSprite('World'),uiBox('A'),uiText('B','text')],createScriptContext())`));e.run(`const deletedUI=ENGINE.sprites["ui-A"];const orphanUI=createClone(deletedUI);`);
    await e.settle(e.run(`executeBlock(deleteSprite('A'),createScriptContext())`));assert.equal(e.run('ML_UI.elements["ui-A"]'),undefined);assert.equal(e.run('deletedUI.deleted'),true);assert.equal(e.run('orphanUI.deleted'),false);
    await e.settle(e.run(`executeBlock(uiClear(),createScriptContext())`));assert.equal(e.run('ENGINE.clones.length'),0);assert.equal(e.run('Object.keys(ML_UI.elements).length'),0);assert.equal(e.run('Object.keys(ENGINE.sprites).join()'),'World');
    await e.settle(e.run(`executeBlocks([uiBox('C'),deleteAllSprites()],createScriptContext())`));assert.equal(e.run('Object.keys(ML_UI.elements).length'),0);assert.equal(e.run('Object.keys(ENGINE.sprites).length'),0);
});

test('canvas coordinate mode pins ordinary sprites to stage units across camera, zoom and DPI changes',async()=>{
    const e=engine();e.run(`const button=new Sprite('Button');button.image={naturalWidth:4,naturalHeight:4};button.width=button.height=4;button.loaded=true;button.x=100;button.y=50;ENGINE.sprites["ui-Button"]=button;ENGINE.spriteOrderDirty=true;const translations=[];ctx.translate=(x,y)=>translations.push([x,y]);`);
    await e.settle(e.run(`executeBlocks([spriteCoordinateMode('Button',true),cameraTo(200,300),cameraZoom(2)],createScriptContext())`));e.run('render()');assert.equal(e.run('translations.at(-1).join()'),'100,50');assert.equal(e.run(`resolveValue(coordinateModeOfSprite('Button'))`),'canvas');
    e.sandbox.devicePixelRatio=2;e.run('resizeGame();render()');assert.equal(e.run('translations.at(-1).join()'),'200,100');
    await e.settle(e.run(`executeBlocks([spriteCoordinateMode('Button',false),cameraTo(20,30),cameraZoom(1)],createScriptContext())`));assert.equal(e.run('button.x'),100);assert.equal(e.run('button.y'),50);assert.equal(e.run(`resolveValue(coordinateModeOfSprite('Button'))`),'world');
});

test('canvas hit tests use browser coordinates and mixed-mode collision stays aligned with the display',async()=>{
    const e=engine();e.run(`const pin=new Sprite('Pin'),worldBody=new Sprite('World Body');for(const s of [pin,worldBody]){s.image={naturalWidth:4,naturalHeight:4};s.loaded=true;s.width=s.height=2;}pin.x=100;pin.y=50;pin.width=pin.height=4;ENGINE.sprites["ui-Pin"]=pin;ENGINE.sprites['World Body']=worldBody;`);
    await e.settle(e.run(`executeBlocks([spriteCoordinateMode('Pin','canvas'),cameraTo(100,50),cameraZoom(2)],createScriptContext())`));
    e.run('worldBody.x=-10;worldBody.y=115;SENSING.mouseX=100;SENSING.mouseY=50');assert.equal(e.run(`resolveValue(touchingMouse('Pin'))`),true);assert.equal(e.run(`resolveValue(touchingSprite('Pin','World Body'))`),true);
    await e.settle(e.run(`executeBlock(cameraTo(200,50),createScriptContext())`));assert.equal(e.run(`resolveValue(touchingMouse('Pin'))`),true);assert.equal(e.run(`resolveValue(touchingSprite('Pin','World Body'))`),false);
});

test('canvas-coordinate sprites obey directional solids in logical stage units with camera zoom',async()=>{
    const e=engine();e.run(`const canvasActor=new Sprite('A'),canvasWall=new Sprite('B');for(const s of [canvasActor,canvasWall]){s.image={naturalWidth:2,naturalHeight:2};s.loaded=true;s.width=2;s.height=20;ENGINE.sprites[s.name]=s;}canvasActor.height=2;canvasActor.x=10;canvasActor.y=10;canvasWall.x=40;canvasWall.y=10;`);
    await e.settle(e.run(`executeBlocks([spriteCoordinateMode('A','canvas'),spriteCoordinateMode('B','canvas'),cameraZoom(3),cameraTo(300,-200),spriteSolid('A',true),spriteCollisionTargets('A',['B']),moveBy('A',100,0)],createScriptContext())`));assert.ok(Math.abs(e.run('canvasActor.x')-38)<1e-5);assert.equal(e.run('canvasActor.y'),10);assert.equal(e.run(`resolveValue(touchingSprite('A','B'))`),false);
});

test('UI defaults to world space and can opt into a fixed canvas mode',async()=>{
    const e=engine();await e.settle(e.run(`executeBlocks([uiButton('Button',100,50,120,40,'Go'),uiProgressBar('HP',0,0,200,20,75,100),cameraZoom(2)],createScriptContext())`));assert.equal(e.run('ENGINE.sprites["ui-Button"].coordinateMode'),'world');
    const width=e.run('ENGINE.sprites["ui-Button"].width');await e.settle(e.run(`executeBlocks([coordinatePlane('Button','right','top'),moveTo('Button',70,30)],createScriptContext())`));assert.equal(e.run('ENGINE.sprites["ui-Button"].x'),70);assert.equal(e.run('ENGINE.sprites["ui-Button"].y'),30);assert.equal(e.run('ENGINE.sprites["ui-Button"].width'),width);
});

test('UI caches unchanged text measurement and supports direct shared dimensions',async()=>{
    const e=engine();await e.settle(e.run(`executeBlocks([setVar('Score',5),uiText('Score',getVar('Score')),uiBox('Box',0,0,100,20)],createScriptContext())`));e.run('render()');const count=e.stats.measures;
    e.run('render();render();render()');assert.equal(e.stats.measures,count);
    e.run('ENGINE.sprites["ui-Box"].width=250;ENGINE.sprites["ui-Box"].height=40;render()');assert.equal(e.run('ENGINE.sprites["ui-Box"].width'),250);assert.equal(e.run('ENGINE.sprites["ui-Box"].height'),40);
    await e.settle(e.run(`executeBlock(spriteSetSize('Box',2),createScriptContext())`));assert.equal(e.run('ENGINE.sprites["ui-Box"].width'),500);assert.equal(e.run('ENGINE.sprites["ui-Box"].height'),80);
});

test('coordinate planes retain inward offsets across resize, camera changes, movement and clones',async()=>{
    const e=engine();
    await e.settle(e.run(`executeBlocks([uiButton('Pin',0,0,20,20,'Go'),coordinatePlane('Pin','right','bottom'),moveTo('Pin',30,40),cameraTo(800,-500),cameraZoom(3)],createScriptContext())`));
    assert.equal(e.run(`JSON.stringify(spriteCanvasPosition(ENGINE.sprites["ui-Pin"]))`),'{"x":610,"y":320}');
    e.sandbox.innerWidth=390;e.sandbox.innerHeight=844;e.run('setCanvasDimensions(390,844)');
    assert.equal(e.run(`JSON.stringify(spriteCanvasPosition(ENGINE.sprites["ui-Pin"]))`),'{"x":360,"y":804}');
    await e.settle(e.run(`executeBlocks([moveBy('Pin',5,-10),makeClone('Pin')],createScriptContext())`));
    assert.equal(e.run(`JSON.stringify(spriteCanvasPosition(ENGINE.sprites["ui-Pin"]))`),'{"x":355,"y":814}');
    assert.equal(e.run(`JSON.stringify(spriteCanvasPosition(ENGINE.clones[0]))`),'{"x":355,"y":814}');
    assert.equal(e.run(`resolveValue(spriteX('Pin'))`),35);
    assert.equal(e.run(`resolveValue(spriteY('Pin'))`),30);
    for(const horizontal of ['left','right'])for(const vertical of ['top','bottom']){
        await e.settle(e.run(`executeBlocks([coordinatePlane('Pin','${horizontal}','${vertical}'),moveTo('Pin',30,40)],createScriptContext())`));
        assert.equal(e.run(`spriteCanvasPosition(ENGINE.sprites["ui-Pin"]).x`),horizontal==='right'?360:30);
        assert.equal(e.run(`spriteCanvasPosition(ENGINE.sprites["ui-Pin"]).y`),vertical==='bottom'?804:40);
        assert.equal(e.run(`(()=>{const s=ENGINE.sprites["ui-Pin"],p=getSpriteWorldGeometry(s),v=worldPointForSprite(s,p.x,p.y);return Math.abs(v.x-30)<1e-9&&Math.abs(v.y-40)<1e-9})()`),true);
    }
    assert.equal(e.run('typeof moveToEdge'),'undefined');
});

test('right-bottom plane solid movement respects inward coordinate directions',async()=>{
    const e=engine();
    await e.settle(e.run(`executeBlocks([uiBox('A',10,10,2,2),uiBox('B',40,10,2,20),coordinatePlane('A','right','bottom'),coordinatePlane('B','right','bottom'),cameraZoom(3),spriteSolid('A',true),spriteCollisionTargets('A',['B']),moveBy('A',100,0)],createScriptContext())`));
    assert.ok(Math.abs(e.run('ENGINE.sprites["ui-A"].x')-38)<1e-5);
});

test('whenStart absorbs startup commands, runs hats concurrently, and replays on restart',async()=>{
    const e=engine();
    e.run(`whenStart(changeVarBy('started',1),wait(.1),changeVarBy('finished',1));whenStart(changeVarBy('started',1),wait(.1),changeVarBy('finished',1));`);
    assert.equal(e.run('ENGINE.program.length'),0);
    const pending=e.run('startRuntime()');await e.flush();
    assert.equal(e.run('ENGINE.variables.started'),2);assert.equal(e.run('ENGINE.variables.finished'),undefined);
    await e.settle(pending);assert.equal(e.run('ENGINE.variables.finished'),2);
    await e.settle(e.run('startRuntime()'));assert.equal(e.run('ENGINE.variables.started'),2);assert.equal(e.run('ENGINE.variables.finished'),2);
});

test('declarative block definitions supply commands, reporters, containers and defaults',async()=>{
    const e=engine();
    e.run(`defineJScratchBlock({name:'gainPoints',kind:'command',category:'custom',params:[{name:'amount',default:2}]},(b,c)=>{ENGINE.variables.Points=(ENGINE.variables.Points||0)+Number(resolveValue(b.amount,c));});defineJScratchBlock({name:'pointsValue',kind:'reporter',params:[]},()=>ENGINE.variables.Points||0);defineJScratchBlock({name:'runGroup',kind:'container',params:[]},(b,c)=>executeBlocks(b.blocks,c));whenStart(runGroup(gainPoints(),gainPoints(3)),setVar('Result',pointsValue()));`);
    await e.settle(e.run('startRuntime()'));assert.equal(e.run('ENGINE.variables.Result'),5);assert.equal(e.run('ENGINE.errors.length'),0);
    assert.throws(()=>e.run(`defineJScratchBlock({name:'gainPoints',kind:'command'},()=>{})`),/already exists/);
    assert.throws(()=>e.run(`defineJScratchBlock({name:'brokenBlock',kind:'command',params:[{name:'blocks'}]},()=>{})`),/Reserved/);
});
test('startup waits for program registration and stopping while loading cancels startup',async()=>{
    const e=engine();e.run(`let finishLoading;ENGINE.programReady=new Promise(resolve=>finishLoading=resolve);whenStart(setVar('Started',true));`);
    const pending=e.run('startRuntime()');await e.flush();assert.equal(e.run('ENGINE.variables.Started'),undefined);
    e.run(`whenBroadcast('Late',setVar('Late Registered',true));finishLoading();`);await e.settle(pending);assert.equal(e.run('ENGINE.variables.Started'),true);
    e.run(`ENGINE.programReady=new Promise(resolve=>finishLoading=resolve);`);const stopped=e.run('startRuntime()');e.run('stopRuntime();ENGINE.variables.Started=false;finishLoading()');await e.settle(stopped);assert.equal(e.run('ENGINE.variables.Started'),false);
});

test('custom blocks register across file order, pass live values, return early and isolate locals',async()=>{
    const e=engine();e.run(`whenStart(callFunction('sum',2,3),setVar('answer',functionResult()),setVar('outside',functionValue('a')));defineFunction('sum',['a','b'],setFunctionValue('total',add(functionValue('a'),functionValue('b'))),repeat(3,returnFunction(functionValue('total')),setVar('bad',1)),setVar('bad',2));`);
    await e.settle(e.run('startRuntime()'));assert.equal(e.run('ENGINE.variables.answer'),5);assert.equal(e.run('ENGINE.variables.outside'),'');assert.equal(e.run('ENGINE.variables.bad'),undefined);assert.equal(e.run('ENGINE.errors.length'),0);
});
test('recursive and concurrent custom calls retain their own parameters and return values',async()=>{
    const e=engine();e.run(`defineFunction('factorial',['n'],ifBlock(lEqThan(functionValue('n'),1),returnFunction(1)),callFunction('factorial',sub(functionValue('n'),1)),returnFunction(mult(functionValue('n'),functionResult())));whenStart(callFunction('factorial',5),setVar('five',functionResult()));whenStart(callFunction('factorial',6),setVar('six',functionResult()));`);
    await e.settle(e.run('startRuntime()'));assert.equal(e.run('ENGINE.variables.five'),120);assert.equal(e.run('ENGINE.variables.six'),720);assert.equal(e.run('ENGINE.errors.length'),0);
});
test('deep recursive custom blocks yield without a JavaScript stack limit and respect stop',async()=>{
    const e=engine();e.run(`ENGINE.budgetLimit=20;defineFunction('again',[],callFunction('again'));whenStart(callFunction('again'));`);const task=e.run('startRuntime()');await e.flush();assert.ok(e.run('ENGINE.activeScripts.size')>0);await e.tick();e.run('stopRuntime()');await e.settle(task);assert.equal(e.run('ENGINE.errors.length'),0);
});
test('custom blocks preserve clone context and cannot break a caller loop',async()=>{
    const e=engine();e.run(`defineFunction('mark',[],setSpriteVar('self','HP',7));whenClone('Actor',callFunction('mark'));whenStart(createSprite('Actor'),makeClone('Actor'));`);await e.settle(e.run('startRuntime()'));await e.flush();assert.equal(e.run('ENGINE.clones[0].variables.HP'),7);
    const b=engine();b.run(`defineFunction('bad',[],breakLoop());whenStart(repeat(2,callFunction('bad')));`);await b.settle(b.run('startRuntime()'));assert.match(b.run('ENGINE.errors[0].message'),/outside a loop/);
});
test('custom block duplicate definitions and incorrect arguments give runtime errors',async()=>{
    const e=engine();e.run(`defineFunction('same',[]);defineFunction('same',[]);whenStart(setVar('bad',1));`);await e.settle(e.run('startRuntime()'));assert.match(e.run('ENGINE.errors[0].message'),/Duplicate/);assert.equal(e.run('ENGINE.variables.bad'),undefined);
    const b=engine();b.run(`defineFunction('one',['x']);whenStart(callFunction('one'));`);await b.settle(b.run('startRuntime()'));assert.match(b.run('ENGINE.errors[0].message'),/expected 1 arguments/);
});
test('start at broadcast resets state, suppresses startup broadcasts and then restores concurrency',async()=>{
    const e=engine();e.run(`whenStart(setVar('ready',true),createSprite('Player'),broadcast('Menu'),broadcastAndWait('World'));whenBroadcast('Menu',setVar('menu',true));whenBroadcast('World',changeVarBy('world',1),broadcast('Child'));whenBroadcast('World',changeVarBy('world',1));whenBroadcast('Child',changeVarBy('children',1));ENGINE.variables.stale=1;`);
    await e.settle(e.run(`MLGame.startAtBroadcast('World')`));await e.flush();assert.equal(e.run('ENGINE.variables.stale'),undefined);assert.equal(e.run('ENGINE.variables.ready'),true);assert.equal(e.run('!!ENGINE.sprites.Player'),true);assert.equal(e.run('ENGINE.variables.menu'),undefined);assert.equal(e.run('ENGINE.variables.world'),2);assert.equal(e.run('ENGINE.variables.children'),1);assert.equal(e.run('ENGINE.suppressBroadcasts'),false);
    await e.settle(e.run('startRuntime()'));await e.flush();assert.equal(e.run('ENGINE.variables.menu'),true);assert.equal(e.run('ENGINE.variables.world'),2);
});
test('stop during start-at-broadcast initialization never launches the selected scene',async()=>{
    const e=engine();e.run(`whenStart(wait(1));whenBroadcast('World',setVar('bad',1));`);const task=e.run(`startRuntime({broadcast:'World'})`);await e.flush();e.run('stopRuntime()');await e.settle(task);assert.equal(e.run('ENGINE.variables.bad'),undefined);
});
test('restart-at-broadcast blocks in startup do not recursively reboot initialization',async()=>{
    const e=engine();e.run(`whenStart(setVar('ready',1),beginGameAtBroadcast('World'));whenBroadcast('World',setVar('world',1));`);await e.settle(e.run(`startRuntime({broadcast:'World'})`));await e.flush();assert.equal(e.run('ENGINE.variables.world'),1);assert.equal(e.run('ENGINE.errors.length'),0);
});
test('a startup error prevents launching the development entry',async()=>{
    const e=engine();e.run(`whenStart(callFunction('missing'));whenBroadcast('World',setVar('bad',1));`);await e.settle(e.run(`startRuntime({broadcast:'World'})`));await e.flush();assert.equal(e.run('ENGINE.variables.bad'),undefined);assert.match(e.run('ENGINE.errors[0].message'),/Unknown custom block/);
});

test('inset canvas fits declared logical size and camera/pointer coordinates share that region',async()=>{
    const e=engine({logicalWidth:480,innerWidth:1200,innerHeight:900,devicePixelRatio:2,canvasRect:{left:150,top:90,width:480,height:270}});
    assert.equal(e.run('canvas.width'),960);assert.equal(e.run('canvas.height'),540);assert.equal(e.run('ENGINE.displayWidth'),480);assert.equal(e.run('ENGINE.displayHeight'),270);assert.equal(e.run('canvas.style.width'),'480px');
    await e.settle(e.run(`executeBlocks([uiButton('HUD',0,0,80,30,'Go'),coordinatePlane('HUD','right','bottom'),moveTo('HUD',50,25),cameraTo(321,-123),cameraZoom(2)],createScriptContext())`));
    assert.equal(e.run(`JSON.stringify(spriteCanvasPosition(ENGINE.sprites["ui-HUD"]))`),'{"x":510,"y":335}');e.run('getMousePosition({clientX:390,clientY:225})');assert.ok(Math.abs(e.run('getCanvasPoint().x')-321)<1e-8);assert.ok(Math.abs(e.run('getCanvasPoint().y')+123)<1e-8);
    e.run('getMousePosition({clientX:532.5,clientY:341.25})');assert.equal(e.run(`resolveValue(touchingMouse('HUD'))`),true);
    e.sandbox.canvasRect={left:80,top:50,width:600,height:320};e.run('resizeGame()');assert.equal(e.run('ENGINE.displayWidth'),600);assert.equal(e.run(`spriteCanvasPosition(ENGINE.sprites["ui-HUD"]).x`),527.5);assert.equal(e.run(`spriteCanvasPosition(ENGINE.sprites["ui-HUD"]).y`),335);assert.equal(e.run('ENGINE.camera.x'),321);assert.equal(e.run('ENGINE.camera.zoom'),2);assert.ok(e.run('Math.abs(SENSING.mouseX-(532.5-canvas.getBoundingClientRect().left)*canvas.width/canvas.getBoundingClientRect().width)<1e-8'));
});
test('hidden canvases retain their fixed logical dimensions and recover fitting when shown',()=>{
    const e=engine({logicalWidth:480,canvasRect:{left:0,top:0,width:400,height:240}}),scale=e.run('ENGINE.unitScale');assert.equal(e.run('ENGINE.displayWidth'),400);e.sandbox.canvasRect={width:0,height:0,left:0,top:0};e.run('resizeGame()');assert.equal(e.run('canvas.width'),400);assert.equal(e.run('ENGINE.unitScale'),scale);e.sandbox.canvasRect={width:500,height:300,left:0,top:0};e.run('resizeGame()');assert.equal(e.run('canvas.width'),500);assert.equal(e.run('ENGINE.displayWidth'),500);
});
test('canvas offsets measure rotated and scaled sprite centers on every plane, including clones',async()=>{
    const e=engine({logicalWidth:500,logicalHeight:300,canvasRect:{left:100,top:50,width:500,height:300},devicePixelRatio:2});e.run('resizeGame()');await e.settle(e.run(`executeBlocks([uiBox('Pin',0,0,80,30),coordinatePlane('Pin','right','bottom'),moveTo('Pin',10,12),cameraTo(800,-700),cameraZoom(3)],createScriptContext())`));
    for(const rotation of [0,35,90,180])for(const horizontal of ['left','right'])for(const vertical of ['top','bottom']){
        await e.settle(e.run(`executeBlocks([uiSetRotation('Pin',${rotation}),uiSetScale('Pin',1.5),coordinatePlane('Pin','${horizontal}','${vertical}'),makeClone('Pin')],createScriptContext())`));
        assert.ok(e.run(`(()=>{const s=ENGINE.sprites["ui-Pin"],p=spriteCanvasPosition(s),half=spriteCanvasHalfExtents(s),right=${JSON.stringify(horizontal)}==='right',bottom=${JSON.stringify(vertical)}==='bottom';return Math.abs((right?500-p.x:p.x)-10)<1e-8&&Math.abs((bottom?300-p.y:p.y)-12)<1e-8;})()`));
        assert.equal(e.run(`JSON.stringify(spriteCanvasPosition(ENGINE.clones.at(-1)))===JSON.stringify(spriteCanvasPosition(ENGINE.sprites["ui-Pin"]))`),true);
        assert.ok(e.run(`(()=>{const s=ENGINE.sprites["ui-Pin"],p=getSpriteWorldGeometry(s),back=worldPointForSprite(s,p.x,p.y);return Math.abs(back.x-10)<1e-8&&Math.abs(back.y-12)<1e-8;})()`));
    }
    e.sandbox.canvasRect={left:0,top:0,width:700,height:400};e.run('resizeGame()');assert.ok(e.run(`(()=>{const s=ENGINE.sprites["ui-Pin"],p=spriteCanvasPosition(s),half=spriteCanvasHalfExtents(s);const area=spriteCanvasArea(s);return Math.abs(area.left+area.width-p.x-10)<1e-8&&Math.abs(300-p.y-12)<1e-8;})()`));
});
test('pointer hits outside an inset canvas do not activate an off-stage sprite',async()=>{
    const e=engine({canvasRect:{left:100,top:50,width:400,height:240}});e.run('resizeGame()');await e.settle(e.run(`executeBlocks([uiBox('Overhang',0,0,80,40),coordinatePlane('Overhang','left','top'),moveTo('Overhang',0,20)],createScriptContext())`));e.run('getMousePosition({clientX:90,clientY:70})');assert.equal(e.run(`resolveValue(touchingMouse('Overhang'))`),false);e.run('getMousePosition({clientX:110,clientY:70})');assert.equal(e.run(`resolveValue(touchingMouse('Overhang'))`),true);
});
test('canvas size blocks declare a fixed logical viewport, scale edge gaps with display, and reject invalid sizes',async()=>{
    const e=engine({logicalWidth:480,innerWidth:960,innerHeight:720});assert.equal(e.run('ENGINE.width'),480);assert.equal(e.run('ENGINE.viewWidth'),480);assert.equal(e.run('ENGINE.viewHeight'),360);assert.equal(e.run('ENGINE.displayScale'),2);
    await e.settle(e.run(`executeBlocks([uiBox('HUD',0,0,80,30),coordinatePlane('HUD','right','bottom'),moveTo('HUD',10,12)],createScriptContext())`));
    const center=e.run(`JSON.stringify(spriteCanvasPosition(ENGINE.sprites["ui-HUD"]))`);e.sandbox.innerWidth=240;e.sandbox.innerHeight=180;e.run('resizeGame()');assert.equal(e.run('ENGINE.displayScale'),.5);assert.equal(e.run('ENGINE.sprites["ui-HUD"].width'),80);assert.equal(e.run(`JSON.stringify(spriteCanvasPosition(ENGINE.sprites["ui-HUD"]))`),center);assert.equal(e.run('ENGINE.viewWidth'),480);
    await e.settle(e.run(`executeBlocks([canvasSize(800,600),cameraTo(100,200),cameraZoom(2)],createScriptContext())`));assert.equal(e.run('resolveValue(canvasWidth())'),800);assert.equal(e.run('resolveValue(canvasHeight())'),600);assert.equal(e.run('ENGINE.viewWidth'),400);assert.equal(e.run('ENGINE.viewHeight'),300);assert.equal(e.run('ENGINE.camera.x'),100);
    await e.settle(e.run(`executeBlock(canvasSize(0,360),createScriptContext())`));assert.match(e.run('ENGINE.errors.at(-1).message'),/positive finite/);assert.equal(e.run('ENGINE.width'),800);
});
test('declared startup dimensions replay on clean restarts',async()=>{
    const e=engine();e.run(`whenStart(canvasSize(720,480));`);await e.settle(e.run('startRuntime()'));assert.equal(e.run('ENGINE.width'),720);e.run('setCanvasDimensions(100,100)');await e.settle(e.run('startRuntime()'));assert.equal(e.run('ENGINE.width'),720);assert.equal(e.run('ENGINE.height'),480);
});
test('height-fit portrait crop preserves declared box and distinguishes screen from canvas edge anchors',async()=>{
    const e=engine({logicalWidth:540,innerWidth:1080,innerHeight:720});
    await e.settle(e.run(`executeBlocks([uiBox('Box HUD',0,0,40,20),uiBox('Screen HUD',0,0,40,20),coordinatePlane('Box HUD','right','bottom'),coordinatePlane('Screen HUD','right','bottom'),spriteCoordinateMode('Screen HUD','screen'),moveTo('Box HUD',10,12),moveTo('Screen HUD',10,12)],createScriptContext())`));
    assert.equal(e.run('ENGINE.displayScale'),2);assert.equal(e.run('ENGINE.baseViewWidth'),540);assert.equal(e.run(`spriteCanvasPosition(ENGINE.sprites["ui-Box HUD"]).x`),530);assert.equal(e.run(`spriteCanvasPosition(ENGINE.sprites["ui-Screen HUD"]).x`),530);
    e.sandbox.innerWidth=360;e.sandbox.innerHeight=720;e.run('resizeGame()');assert.equal(e.run('ENGINE.width'),540);assert.equal(e.run('ENGINE.height'),360);assert.equal(e.run('ENGINE.baseViewWidth'),180);assert.equal(e.run('ENGINE.baseViewHeight'),360);assert.equal(e.run('ENGINE.camera.x'),0);
    assert.equal(e.run(`spriteCanvasPosition(ENGINE.sprites["ui-Box HUD"]).x`),350);assert.equal(e.run(`spriteCanvasPosition(ENGINE.sprites["ui-Screen HUD"]).x`),170);assert.equal(e.run(`resolveValue(coordinateModeOfSprite('Screen HUD'))`),'screen');
    for(const name of ['ui-Box HUD','ui-Screen HUD'])assert.ok(e.run(`(()=>{const s=ENGINE.sprites[${JSON.stringify(name)}],p=getSpriteWorldGeometry(s),back=worldPointForSprite(s,p.x,p.y);return Math.abs(back.x-10)<1e-8&&Math.abs(back.y-12)<1e-8;})()`));
    await e.settle(e.run(`executeBlocks([cameraTo(100,-50),cameraZoom(3),coordinatePlane('Screen HUD','left','top'),makeClone('Screen HUD')],createScriptContext())`));assert.equal(e.run(`ENGINE.sprites["ui-Screen HUD"].coordinateMode`),'screen');assert.equal(e.run('ENGINE.clones.at(-1).coordinateMode'),'screen');assert.equal(e.run(`spriteCanvasPosition(ENGINE.sprites["ui-Screen HUD"]).x`),10);assert.equal(e.run('resolveValue(screenWidth())'),180);assert.equal(e.run('resolveValue(canvasWidth())'),540);
    e.sandbox.innerWidth=1440;e.run('resizeGame()');assert.equal(e.run('ENGINE.baseViewWidth'),720);assert.equal(e.run('ENGINE.width'),540);assert.equal(e.run('ENGINE.camera.x'),100);assert.equal(e.run('ENGINE.camera.zoom'),3);
});
test('screen anchors share pixel hit testing and solid motion on a cropped portrait viewport',async()=>{
    const e=engine({logicalWidth:540,innerWidth:360,innerHeight:720});await e.settle(e.run(`executeBlocks([uiBox('A',0,0,10,10),uiBox('Wall',0,0,10,30),coordinatePlane('A','left','top'),coordinatePlane('Wall','left','top'),spriteCoordinateMode('A','screen'),spriteCoordinateMode('Wall','screen'),moveTo('A',10,20),moveTo('Wall',40,10),cameraTo(500,600),cameraZoom(3),spriteSolid('A',true),spriteCollisionTargets('A',['Wall']),moveBy('A',100,0)],createScriptContext())`));assert.ok(Math.abs(e.run('ENGINE.sprites["ui-A"].x')-30)<1e-5);e.run('getMousePosition({clientX:60,clientY:40})');assert.equal(e.run(`resolveValue(touchingMouse('A'))`),true);assert.equal(e.run(`resolveValue(touchingSprite('A','Wall'))`),false);assert.equal(e.run('ENGINE.errors.length'),0);
});

test('sprite rendering uses display/device resolution independently of declared canvas pixels',async()=>{
    const e=engine({logicalWidth:540,innerWidth:1080,innerHeight:720,devicePixelRatio:2});assert.equal(e.run('canvas.width'),2160);assert.equal(e.run('canvas.height'),1440);assert.equal(e.run('ENGINE.baseUnitScale'),4);
    await e.settle(e.run(`executeBlocks([uiBox('HUD',0,0,80,30),coordinatePlane('HUD','right','bottom'),spriteCoordinateMode('HUD','screen'),moveTo('HUD',10,12),cameraZoom(3)],createScriptContext())`));
    const before=e.run(`JSON.stringify(spriteCanvasPosition(ENGINE.sprites["ui-HUD"]))`);e.run('const drawSizes=[];ctx.drawImage=(_image,_x,_y,w,h)=>drawSizes.push([w,h]);render()');assert.equal(e.run('drawSizes.at(-1)[0]'),320);
    await e.settle(e.run(`executeBlock(canvasSize(1080,720),createScriptContext())`));assert.equal(e.run('canvas.width'),2160);assert.equal(e.run('canvas.height'),1440);assert.equal(e.run('ENGINE.baseUnitScale'),2);
    e.sandbox.devicePixelRatio=4;e.run('resizeGame()');assert.equal(e.run('canvas.width'),4320);assert.equal(e.run('canvas.height'),2880);assert.equal(e.run('ENGINE.width'),1080);assert.equal(e.run('ctx.imageSmoothingEnabled'),false);
});

test('screen HUD anchor margins are bounded by both visible screen and declared canvas on every side',async()=>{
    const e=engine({logicalWidth:540,innerWidth:1080,innerHeight:720});await e.settle(e.run(`executeBlocks([uiBox('HUD',0,0,40,20),spriteCoordinateMode('HUD','screen'),moveTo('HUD',10,12),uiSetRotation('HUD',35),uiSetScale('HUD',1.5),cameraTo(800,-500),cameraZoom(3)],createScriptContext())`));
    for(const width of [360,1080,1440,1920]){
        e.sandbox.innerWidth=width;e.run('resizeGame()');
        for(const horizontal of ['left','right'])for(const vertical of ['top','bottom']){
            await e.settle(e.run(`executeBlock(coordinatePlane('HUD','${horizontal}','${vertical}'),createScriptContext())`));
            assert.ok(e.run(`(()=>{const s=ENGINE.sprites["ui-HUD"],p=spriteCanvasPosition(s),half=spriteCanvasHalfExtents(s),visible=ENGINE.baseViewWidth,anchorWidth=Math.min(visible,540),left=(visible-anchorWidth)/2;return Math.abs((${JSON.stringify(horizontal)}==='right'?left+anchorWidth-p.x:p.x-left)-10)<1e-8&&Math.abs((${JSON.stringify(vertical)}==='bottom'?360-p.y:p.y)-12)<1e-8;})()`));
            assert.ok(e.run(`(()=>{const s=ENGINE.sprites["ui-HUD"],p=getSpriteWorldGeometry(s),native=worldPointForSprite(s,p.x,p.y);return Math.abs(native.x-10)<1e-8&&Math.abs(native.y-12)<1e-8;})()`));
        }
    }
    assert.equal(e.run('resolveValue(screenWidth())'),960);assert.equal(e.run('resolveValue(canvasWidth())'),540);assert.equal(e.run('spriteCanvasArea(ENGINE.sprites["ui-HUD"]).width'),540);assert.equal(e.run('ENGINE.sprites["ui-HUD"].coordinateMode'),'screen');
});

test('resizing and rotating image/UI sprites preserves their centers in every coordinate mode and plane',async()=>{
    const e=engine({logicalWidth:540,innerWidth:360,innerHeight:720});
    e.run(`const imageSprite=new Sprite('Image');imageSprite.image={naturalWidth:80,naturalHeight:40};imageSprite.loaded=true;imageSprite.updateSize();ENGINE.sprites.Image=imageSprite;`);
    await e.settle(e.run(`executeBlock(uiBox('UI',0,0,80,40),createScriptContext())`));
    for(const mode of ['world','canvas','screen'])for(const horizontal of ['left','right'])for(const vertical of ['top','bottom'])for(const name of ['Image','UI']){
        await e.settle(e.run(`executeBlocks([coordinatePlane('${name}','${horizontal}','${vertical}'),spriteCoordinateMode('${name}','${mode}'),moveTo('${name}',70,80),spriteSetSize('${name}',1)],createScriptContext())`));
        const before=e.run(`(()=>{const p=getSpriteWorldGeometry(spriteByName('${name}'));return JSON.stringify({x:p.x,y:p.y});})()`);
        await e.settle(e.run(`executeBlocks([spriteSetSize('${name}',2),turn('${name}',35)],createScriptContext())`));
        assert.equal(e.run(`(()=>{const p=getSpriteWorldGeometry(spriteByName('${name}'));return JSON.stringify({x:p.x,y:p.y});})()`),before);
        await e.settle(e.run(`executeBlock(spriteSetSize('${name}',.5),createScriptContext())`));assert.equal(e.run(`(()=>{const p=getSpriteWorldGeometry(spriteByName('${name}'));return JSON.stringify({x:p.x,y:p.y});})()`),before);
    }
});
test('go-to and distance reporters use centers across different sizes and modes',async()=>{
    const e=engine({logicalWidth:540,innerWidth:360,innerHeight:720});await e.settle(e.run(`executeBlocks([uiBox('A',0,0,20,10),uiBox('B',0,0,100,60),coordinatePlane('A','right','bottom'),spriteCoordinateMode('A','screen'),moveTo('A',40,50),cameraTo(200,-100),cameraZoom(2),moveToSprite('B','A')],createScriptContext())`));assert.ok(Math.abs(e.run(`resolveValue(distanceSprite('A','B'))`))<1e-8);assert.ok(Math.abs(e.run(`resolveValue(distanceSprite('B','A'))`))<1e-8);
    await e.settle(e.run(`executeBlocks([spriteSetSize('A',2),spriteSetSize('B',.5)],createScriptContext())`));assert.ok(Math.abs(e.run(`resolveValue(distanceSprite('A','B'))`))<1e-8);
    e.run(`const s=ENGINE.sprites["ui-A"],p=spriteCanvasPosition(s),r=canvas.getBoundingClientRect();getMousePosition({clientX:r.left+p.x*ENGINE.displayScale,clientY:r.top+p.y*ENGINE.displayScale});`);assert.ok(Math.abs(e.run(`resolveValue(distanceMouse('A'))`))<1e-8);
    await e.settle(e.run(`executeBlock(moveTo('A',50,50),createScriptContext())`));assert.ok(Math.abs(e.run(`resolveValue(distanceSprite('A','B'))`)-10)<1e-8);
});

test('declared box clipping and screen center offsets share exactly the same logical edges',async()=>{
    const e=engine({logicalWidth:540,innerWidth:2000,innerHeight:720,devicePixelRatio:1.25});await e.settle(e.run(`executeBlocks([uiBox('HUD',0,0,10,10),coordinatePlane('HUD','left','top'),spriteCoordinateMode('HUD','screen'),moveTo('HUD',50,50)],createScriptContext())`));
    e.run('let clipRectangle;ctx.rect=(...values)=>{clipRectangle=values;};render()');assert.ok(e.run(`(()=>{const p=spriteCanvasPosition(ENGINE.sprites["ui-HUD"]),s=ENGINE.baseUnitScale;return Math.abs(p.x-clipRectangle[0]/s-50)<1e-9&&Math.abs(p.y-clipRectangle[1]/s-50)<1e-9;})()`));assert.equal(e.run('ENGINE.viewWidth'),540);assert.equal(e.run('resolveValue(screenWidth())'),1000);assert.equal(e.run('resolveValue(canvasWidth())'),540);
    e.sandbox.innerWidth=360;e.run('resizeGame();render()');assert.equal(e.run('clipRectangle[0]'),0);assert.equal(e.run('ENGINE.viewWidth'),180);assert.equal(e.run('spriteCanvasPosition(ENGINE.sprites["ui-HUD"]).x'),50);assert.equal(e.run('spriteCanvasPosition(ENGINE.sprites["ui-HUD"]).y'),50);
});
test('black bars outside the declared box cannot hit hidden off-box sprites',async()=>{
    const e=engine({logicalWidth:540,innerWidth:2000,innerHeight:720});await e.settle(e.run(`executeBlock(uiBox('Outside',-400,0,40,40),createScriptContext())`));e.run('getMousePosition({clientX:200,clientY:360})');assert.equal(e.run(`resolveValue(touchingMouse('Outside'))`),false);assert.equal(e.run('spriteInCameraView(ENGINE.sprites["ui-Outside"])'),false);
});

test('website changes reach the game and disjoint browser fields publish only on Save to D1',async()=>{
    let remote={authenticated:true,username:'online',userId:7,data:{active_team:{main:["c1","c2","c3"],support:["c5"]},coins:10,quests:0},revision:'first'};
    const posts=[];
    const e=engine({fetch:async(_url,options)=>{
        if(options.method==='POST'){
            const update=JSON.parse(options.body);
            posts.push(update);
            remote={...remote,data:update.data,revision:'published'};
            return {ok:true,json:async()=>({success:true,revision:'published'})};
        }
        return {ok:true,json:async()=>remote};
    }});
    const execute=code=>e.settle(e.run(`executeBlock(${code},createScriptContext())`));
    await execute('loadPlayerData()');
    await execute('updateData("quests",1)');
    remote={...remote,data:{active_team:{main:["c1","c2","c3"],support:["c5"]},coins:20,quests:0},revision:'website'};
    e.events.get('focus')();
    await e.flush();
    assert.equal(e.run('resolveValue(getData("coins"))'),20);
    assert.equal(e.run('resolveValue(getData("quests"))'),1);
    assert.equal(posts.length,0);
    await execute('saveToD1()');
    assert.deepEqual(posts,[{userId:7,revision:'website',data:{active_team:{main:["c1","c2","c3"],support:["c5"]},coins:20,quests:1}}]);

    await execute('updateData("coins",30)');
    remote={...remote,data:{active_team:{main:["c1","c2","c3"],support:["c5"]},coins:25,quests:1},revision:'external-conflict'};
    await execute('saveToD1()');
    assert.equal(posts.length,1);
    assert.equal(e.run('resolveValue(getData("coins"))'),30);
    assert.equal(remote.data.coins,25);
});

test('an offline registration keeps its save when the same profile is registered in D1', async()=>{
    const e=engine({location:{hostname:'hosted.test'}});
    const snapshot='{authenticated:true,userId:42,username:"NewPlayer",revision:"starter",data:{coins:0,energy:100}}';
    await e.run('PlayerStore.createOfflineAccount("NewPlayer","0420",{coins:0,energy:100})');
    const localId=e.run('PlayerStore.localAccount().id');
    e.run('PlayerStore.stage(PlayerStore.localAccount(),{coins:17,energy:100})');
    assert.equal(e.run(`PlayerStore.activateCloud(${snapshot})`),null,'a pending registration needs explicit D1 sign-in');
    await e.run(`PlayerStore.rememberCloudLogin(${snapshot},"0420")`);
    assert.equal(e.run('PlayerStore.localAccount().id'),localId);
    assert.equal(e.run('PlayerStore.isOfflineRegistration("NewPlayer")'),false);
    assert.equal(e.run('PlayerStore.record(PlayerStore.localAccount()).data.coins'),17);
    assert.equal(e.run('PlayerStore.record(PlayerStore.localAccount()).dirty'),true);
});

test('add field stages locally and waits for saveToD1 alongside other changes',async()=>{
    const posts=[];
    let available=false;
    let cloud={authenticated:true,username:'Avery',userId:5,data:{active_team:{main:["c1","c2","c3"],support:["c5"]},coins:2},revision:'before'};
    const e=engine({fetch:async(_url,options)=>{
        if(!available)throw new Error('Offline');
        if(options.method==='POST'){
            const body=JSON.parse(options.body);
            posts.push(body);
            cloud={...cloud,data:body.data,revision:'after'};
            return {ok:true,json:async()=>({success:true,revision:'after'})};
        }
        return {ok:true,json:async()=>cloud};
    }});
    await e.run('PlayerStore.rememberCloudLogin({authenticated:true,username:"Avery",userId:5,data:{active_team:{main:["c1","c2","c3"],support:["c5"]},coins:2},revision:"before"},"1234")');
    const execute=code=>e.settle(e.run(`executeBlock(${code},createScriptContext())`));
    await execute('loadPlayerData()');
    await execute('updateData("coins",99)');
    await execute('addField("current_team.members[0].name","River")');
    assert.equal(e.run('resolveValue(getData("current_team.members.0.name"))'),'River');
    available=true;
    e.events.get('online')();
    await e.flush();
    await execute('addField("current_team.members[0].name","Ted")');
    await execute('addField("current_team.captain","Avery")');
    assert.equal(posts.length,0);
    assert.deepEqual(cloud.data,{active_team:{main:["c1","c2","c3"],support:["c5"]},coins:2});
    await execute('saveToD1()');
    assert.deepEqual(posts,[{userId:5,revision:'before',data:{
        active_team:{main:["c1","c2","c3"],support:["c5"]},coins:99,current_team:{members:[{name:'River'}],captain:'Avery'}
    }}]);
    assert.equal(e.run('PlayerStore.record(PLAYER.account).dirty'),false);
});

test('hide all sprites hides ordinary sprites, clones and UI and allows individual sprites to show again',async()=>{
    const e=engine();
    await e.settle(e.run(`executeBlocks([createSprite('Actor'),uiBox('HUD'),makeClone('Actor')],createScriptContext())`));
    e.run(`ENGINE.sprites.Actor.visible=true;ENGINE.sprites["ui-HUD"].visible=true;ENGINE.clones[0].visible=true;`);
    await e.settle(e.run(`executeBlocks([repeat(2,hideAllSprites()),spriteShow('Actor')],createScriptContext())`));
    assert.equal(e.run('ENGINE.sprites.Actor.visible'),true);
    assert.equal(e.run('ENGINE.sprites["ui-HUD"].visible'),false);
    assert.equal(e.run('ENGINE.clones[0].visible'),false);
    assert.equal(e.run('getAllSprites().length'),3);
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('new sprite setup cannot flash during scheduler budget yields and costumes preserve hiding',async()=>{
    const e=engine();
    e.run(`ENGINE.budgetLimit=1;createSprite('Flash');spriteCostume('Flash','test.png',1);spriteHide('Flash');`);
    const task=e.run('startRuntime()');
    await e.flush();
    for(let i=0;i<6;i++){
        if(e.run('Boolean(ENGINE.sprites.Flash)')){
            const visible=e.run('ENGINE.sprites.Flash.visible');
            if(visible)assert.equal(e.run('Boolean(ENGINE.sprites.Flash.pendingPresentation)'),true);
            const draws=e.stats.draws;e.run('render()');assert.equal(e.stats.draws,draws);
        }
        await e.tick();
    }
    await e.settle(task);
    assert.equal(e.run('ENGINE.sprites.Flash.visible'),false);
    await e.settle(e.run(`executeBlock(spriteCostume('Flash','other.png',1),createScriptContext())`));
    assert.equal(e.run('ENGINE.sprites.Flash.visible'),false);
    await e.settle(e.run(`executeBlock(spriteShow('Flash'),createScriptContext())`));
    assert.equal(e.run('ENGINE.sprites.Flash.visible'),true);
});

test('an intentional wait publishes a newly prepared sprite before the script ends',async()=>{
    const e=engine();
    e.run(`createSprite('Ready');spriteCostume('Ready','test.png',1);wait(.1);spriteHide('Ready');`);
    const task=e.run('startRuntime()');await e.flush();
    assert.equal(e.run('Boolean(ENGINE.sprites.Ready.pendingPresentation)'),false);
    assert.equal(e.run('ENGINE.sprites.Ready.visible'),true);
    await e.settle(task);
    assert.equal(e.run('ENGINE.sprites.Ready.visible'),false);
});

test('high refresh displays keep frame-based scripts at the 60 fps tick rate',async()=>{
    const e=engine();e.run(`setVar('frames',0);forever(changeVarBy('frames',1));`);e.run('startRuntime()');await e.flush();
    for(let i=0;i<10;i++)await e.tick(16);const at60=e.run('ENGINE.variables.frames');
    for(let i=0;i<120;i++)await e.tick(1000/120);const at120=e.run('ENGINE.variables.frames')-at60;
    assert.ok(at120>=58&&at120<=61,'120 Hz callbacks for one second run about 60 script frames, got '+at120);
    assert.ok(Math.abs(e.run('ENGINE.deltaTime')-1/60)<.002);e.run('stopRuntime()');
});

test('valid hat bodies are validated once, invalid ones keep reporting',async()=>{
    const e=engine();e.run(`whenBroadcast('again',changeVarBy('n',1));var validations=0;const originalValidate=validateBlocks;validateBlocks=blocks=>{validations++;return originalValidate(blocks);};`);
    for(let i=0;i<3;i++)await e.settle(e.run(`broadcastAndWaitMessage('again')`));
    assert.equal(e.run('ENGINE.variables.n'),3);assert.equal(e.run('validations'),1);
    e.run(`var bad=[{type:'nope'}]`);for(let i=0;i<2;i++)await e.settle(e.run('executeBlocks(bad,createScriptContext())'));assert.equal(e.run('ENGINE.errors.length'),2);
});

test('clones with the same costume frame and effects share one processed canvas',()=>{
    const e=engine();e.run(`var image={naturalWidth:8,naturalHeight:8};var one=new Sprite('a'),two=new Sprite('a',true);for(const s of [one,two]){s.image=image;s.loaded=true;s.effects.brightness=15;}applySpriteEffects(one);`);
    const reads=e.stats.reads;assert.equal(e.run('applySpriteEffects(two).source===applySpriteEffects(one).source'),true);assert.equal(e.stats.reads,reads);
    e.run('two.effects.brightness=30');e.run('applySpriteEffects(two)');assert.equal(e.stats.reads,reads+1);
});

test('touch controls map the d-pad to arrow keys and validate their mode without a DOM',async()=>{
    const e=engine();e.run(`setTouchDirection(-1,0)`);assert.equal(e.run('SENSING.keys.arrowleft'),true);
    assert.equal(e.run(`resolveValue(keyPressed('leftarrow'))`),true);
    e.run(`setTouchDirection(.7,-.7)`);assert.equal(e.run('!!SENSING.keys.arrowleft'),false);assert.equal(e.run('SENSING.keys.arrowright&&SENSING.keys.arrowup'),true);
    e.run(`setTouchDirection(.1,.1)`);assert.equal(e.run('Object.values(SENSING.keys).some(Boolean)'),false);
    await e.settle(e.run(`executeBlock(touchControls('dpad'),createScriptContext())`));assert.equal(e.run('TOUCH_CONTROLS.mode'),'dpad');assert.equal(e.run('ENGINE.errors.length'),0);
    await e.settle(e.run(`executeBlock(touchControls('joystick'),createScriptContext())`));assert.match(e.run('ENGINE.errors.at(-1).message'),/dpad/);
    e.run(`ENGINE.program=[];TOUCH_CONTROLS.mode='dpad'`);await e.settle(e.run('startRuntime()'));assert.equal(e.run('TOUCH_CONTROLS.mode'),'off');
});

test('a second finger still clicks and touch hover ends when the last finger lifts',()=>{
    const e=engine();e.run(`var hit=new Sprite('Hit');hit.image={naturalWidth:4,naturalHeight:4};hit.width=hit.height=40;hit.loaded=true;ENGINE.sprites.Hit=hit;`);
    const down=e.events.get('pointerdown'),up=e.events.get('pointerup');
    down({pointerType:'touch',pointerId:1,isPrimary:true,button:0,clientX:320,clientY:180});assert.equal(e.run(`resolveValue(touchingMouse('Hit'))`),true);
    down({pointerType:'touch',pointerId:2,isPrimary:false,button:0,clientX:320,clientY:180});
    up({pointerType:'touch',pointerId:1,isPrimary:true,button:0});assert.equal(e.run('SENSING.leftClick'),true);
    up({pointerType:'touch',pointerId:2,isPrimary:false,button:0});assert.equal(e.run('SENSING.leftClick'),false);
    assert.equal(e.run(`resolveValue(touchingMouse('Hit'))`),false);assert.equal(e.run(`resolveValue(mouseX())`),0);
});

test('maxPixelRatio is opt-in and caps only the backing resolution',()=>{
    const e=engine({logicalWidth:540,innerWidth:1080,innerHeight:720,devicePixelRatio:3});assert.equal(e.run('canvas.width'),3240);
    e.run('MLGame.configure({maxPixelRatio:2})');assert.equal(e.run('canvas.width'),2160);assert.equal(e.run('ENGINE.baseUnitScale'),4);assert.equal(e.run('ENGINE.width'),540);
});

test('streamed sounds combine pitch and speed into the element rate',()=>{
    const e=engine();assert.ok(Math.abs(e.run(`(()=>{const i={element:{}};applySoundRate(i,{pitch:100,speed:100});return i.element.playbackRate;})()`)-2)<1e-9);
    assert.equal(e.run(`(()=>{const i={source:{detune:{value:0},playbackRate:{value:1}}};applySoundRate(i,{pitch:5,speed:50});return i.source.detune.value+','+i.source.playbackRate.value;})()`),'60,0.5');
});

test('UI names get a unique ui- prefix and stay reachable from ordinary sprite blocks',async()=>{
    const e=engine();
    await e.settle(e.run(`executeBlocks([uiText('Score','0'),uiText('ui-Score','5'),moveTo('Score',10,20),spriteSetSize('ui-Score',2),spriteLayer('Score',4)],createScriptContext())`));
    assert.equal(e.run('ENGINE.sprites.Score'),undefined);assert.equal(e.run('ENGINE.sprites["ui-Score"].text'),'5');
    assert.equal(e.run('ENGINE.sprites["ui-Score"].x'),10);assert.equal(e.run('ENGINE.sprites["ui-Score"].scale'),2);assert.equal(e.run('ENGINE.sprites["ui-Score"].layer'),4);
    await e.settle(e.run(`executeBlock(uiBox('Score'),createScriptContext())`));assert.match(e.run('ENGINE.errors.at(-1).message'),/already used by a text.*unique/);
    await e.settle(e.run(`executeBlock(createSprite('ui-Player'),createScriptContext())`));assert.match(e.run('ENGINE.errors.at(-1).message'),/cannot start with "ui-"/);
    await e.settle(e.run(`executeBlocks([createSprite('Score'),moveTo('Score',99,0)],createScriptContext())`));assert.equal(e.run('ENGINE.sprites.Score.x'),99);assert.equal(e.run('ENGINE.sprites["ui-Score"].x'),10);
});

test('health bars track a live variable, animate damage and heals, and change color when low',async()=>{
    const e=engine();
    await e.settle(e.run(`executeBlocks([setVar('HP',100),setVar('Max',200),uiHealthBar('hp',0,0,200,8,getVar('HP'),getVar('Max'))],createScriptContext())`));
    e.run('render()');const v=()=>e.run('JSON.stringify((({_text,_color,_shown,_trail})=>({_text,_color,_shown,_trail}))(ENGINE.sprites["ui-hp"]._uiSnapshot.values))');
    assert.deepEqual(JSON.parse(v()),{_text:'100 / 200',_color:'#f2cf43',_shown:.5,_trail:.5});
    e.run('ENGINE.variables.HP=20');await e.tick();let now=JSON.parse(v());
    assert.equal(now._text,'20 / 200');assert.equal(now._color,'#ec4c4c');assert.equal(now._shown,.1);assert.equal(now._trail,.5);
    for(let i=0;i<90;i++)await e.tick();assert.equal(JSON.parse(v())._trail,.1);
    e.run('ENGINE.variables.HP=200');await e.tick();now=JSON.parse(v());assert.ok(now._shown>.1&&now._shown<1);assert.equal(now._color,'#97d23c');
    for(let i=0;i<150;i++)await e.tick();assert.equal(JSON.parse(v())._shown,1);
    await e.settle(e.run(`executeBlock(uiManaBar('mp',0,-20,200,6,10,100,'{value}'),createScriptContext())`));e.run('render()');
    assert.equal(e.run('ENGINE.sprites["ui-mp"]._uiSnapshot.values._color'),'#5ab8ff');assert.equal(e.run('ENGINE.sprites["ui-mp"]._uiSnapshot.values._text'),'10');
    await e.settle(e.run(`executeBlocks([setVar('Energy',30),uiSkillButton('q',0,0,80,'',"Q",0,0,getVar('Energy'),60),uiIconButton('jump',0,0,56,'')],createScriptContext())`));e.run('render()');
    assert.equal(e.run('ENGINE.sprites["ui-q"]._uiSnapshot.values._energy'),.5);assert.equal(e.run('ENGINE.sprites["ui-jump"]._uiSnapshot.values._energy'),-1);
    e.run('ENGINE.variables.Energy=60;render()');assert.equal(e.run('ENGINE.sprites["ui-q"]._uiSnapshot.values._energy'),1);assert.equal(e.run('ENGINE.sprites["ui-jump"].uiCreatedAs'),'iconButton');
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('tweens and single-sprite phase blocks can continue immediately without waiting',async()=>{
    const e=engine();
    await e.settle(e.run(`executeBlocks([createSprite('P'),phaseInSprite('P',1),setVar('after phase',1),uiGlassPanel('card',0,0,100,50),tween('card','y',100,.5,'linear',false),setVar('after tween',1)],createScriptContext())`));
    assert.equal(e.run('ENGINE.variables["after phase"]'),1);assert.equal(e.run('ENGINE.variables["after tween"]'),1);
    assert.ok(e.run('ENGINE.sprites.P.effects.ghost')>50);assert.ok(e.run('ENGINE.sprites["ui-card"].y')<100);
    for(let i=0;i<80;i++)await e.tick();
    assert.equal(e.run('ENGINE.sprites.P.effects.ghost'),0);assert.equal(e.run('ENGINE.sprites["ui-card"].y'),100);
    await e.settle(e.run(`executeBlocks([tween('card','size',2,.3,'easeOut',true),setVar('size after',sizeOfSprite('card'))],createScriptContext())`));
    assert.equal(e.run('ENGINE.variables["size after"]'),2);
    await e.settle(e.run(`executeBlocks([phaseOutSprite('P',0)],createScriptContext())`));assert.equal(e.run('ENGINE.sprites.P.effects.ghost'),100);
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('click hats hit the topmost sprite, and sliders, toggles and key hats respond to input',async()=>{
    const e=engine();
    e.run(`whenClicked('btn',changeVarBy('clicks',1));whenKeyPressed('space',changeVarBy('jumps',1));whenKeyPressed('any',changeVarBy('keys',1));`);
    await e.settle(e.run(`executeBlocks([uiGlassButton('btn',0,0,100,40,'Go')],createScriptContext())`));e.run('render();getMousePosition({clientX:320,clientY:180})');
    e.run('uiPress()');await e.settle(Promise.resolve());await e.tick();assert.equal(e.run('ENGINE.variables.clicks'),1);
    await e.tick();assert.equal(e.run('ENGINE.sprites["ui-btn"]._uiSnapshot.values._hover'),1);
    await e.settle(e.run(`executeBlocks([uiBox('cover',0,0,300,300),spriteLayer('cover',5)],createScriptContext())`));e.run('render()');
    e.run('uiPress()');await e.tick();assert.equal(e.run('ENGINE.variables.clicks'),1);assert.equal(e.run('MLGame.UI.pointerTarget().name'),'ui-cover');
    await e.settle(e.run(`executeBlocks([deleteSprite('cover'),uiSlider('vol',0,60,200,'Volume',0,100,1),uiToggle('music',0,-60,'Music On','Music')],createScriptContext())`));e.run('render()');
    e.run('getMousePosition({clientX:320,clientY:120});uiPress()');assert.equal(e.run('ENGINE.variables.Volume'),50);
    e.run('getMousePosition({clientX:302,clientY:240});uiPress()');assert.equal(e.run('ENGINE.variables["Music On"]'),true);
    e.run('uiPress()');assert.equal(e.run('ENGINE.variables["Music On"]'),false);
    e.run(`uiKeyDown({key:' '});uiKeyDown({key:'x'});uiKeyDown({key:' ',repeat:true})`);await e.tick();
    assert.equal(e.run('ENGINE.variables.jumps'),1);assert.equal(e.run('ENGINE.variables.keys'),2);
    e.run('getMousePosition({clientX:320,clientY:180})');assert.equal(e.run(`resolveValue(spriteHovered('btn'))`),true);assert.equal(e.run(`resolveValue(spriteHovered('music'))`),false);
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('text inputs, ask and dialogs collect text and wait for the player',async()=>{
    const e=engine();e.run('getMousePosition({clientX:320,clientY:180})');
    e.run(`whenKeyPressed('any',changeVarBy('keys',1))`);
    await e.settle(e.run(`executeBlocks([uiTextInput('name',0,0,220,'Player Name','Name')],createScriptContext())`));e.run('render();uiPress()');
    assert.equal(e.run('MLGame.UI.focus?.name'),'ui-name');e.run(`MLGame.UI.type('Avery');uiKeyDown({key:'a'})`);
    assert.equal(e.run('ENGINE.variables["Player Name"]'),'Avery');assert.equal(e.run('ENGINE.variables.keys'),undefined);
    e.run('MLGame.UI.submit()');assert.equal(e.run('MLGame.UI.focus'),null);
    const asked=e.run(`executeBlocks([ask('Who?'),setVar('got',answer())],createScriptContext())`);
    for(let i=0;i<3;i++)await e.tick();assert.equal(e.run('MLGame.UI.focus?.name'),'ui-ask-input');assert.equal(e.run('ENGINE.variables.got'),undefined);
    e.run(`MLGame.UI.type('Kenny');MLGame.UI.submit()`);await e.settle(asked);
    assert.equal(e.run('ENGINE.variables.got'),'Kenny');assert.equal(e.run('ENGINE.sprites["ui-ask"]'),undefined);
    const talking=e.run(`executeBlocks([uiDialog('d','Avery','Hi there',' ',0),setVar('talked',1)],createScriptContext())`);
    for(let i=0;i<3;i++)await e.tick();assert.equal(e.run('ENGINE.variables.talked'),undefined);assert.equal(e.run('ENGINE.sprites["ui-d"].coordinateMode'),'screen');
    e.run('uiPress()');await e.settle(talking);assert.equal(e.run('ENGINE.variables.talked'),1);assert.equal(e.run('ENGINE.sprites["ui-d"]'),undefined);
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('speech bubbles follow their sprite, tooltips and timers work, and arrange lines sprites up',async()=>{
    const e=engine();
    await e.settle(e.run(`executeBlocks([createSprite('Hero'),moveTo('Hero',40,10),say('Hero','Hi!')],createScriptContext())`));e.run('render()');
    assert.equal(e.run('ENGINE.sprites["ui-bubble-Hero"].text'),'Hi!');assert.ok(e.run('ENGINE.sprites["ui-bubble-Hero"].y')>10);
    assert.equal(e.run('ENGINE.sprites["ui-bubble-Hero"].layer'),.5);
    await e.settle(e.run(`executeBlocks([moveTo('Hero',-100,0)],createScriptContext())`));await e.tick();assert.ok(e.run('ENGINE.sprites["ui-bubble-Hero"].x')<-50);
    await e.settle(e.run(`executeBlocks([say('Hero','')],createScriptContext())`));assert.equal(e.run('ENGINE.sprites["ui-bubble-Hero"]'),undefined);
    await e.settle(e.run(`executeBlocks([sayFor('Hero','Bye',.1),setVar('said',1)],createScriptContext())`));assert.equal(e.run('ENGINE.sprites["ui-bubble-Hero"]'),undefined);
    await e.settle(e.run(`executeBlocks([uiGlassButton('a',0,0,40,20),uiGlassButton('b',0,0,60,20),uiGlassButton('c',0,0,40,20),uiArrange(['a','b','c'],'row',0,0,10,3),uiTooltip('b','Tip')],createScriptContext())`));
    assert.equal(e.run('ENGINE.sprites["ui-b"].x'),60);assert.equal(e.run('ENGINE.sprites["ui-c"].x'),120);
    e.run('render();getMousePosition({clientX:380,clientY:180})');await e.tick();assert.equal(e.run('ENGINE.sprites["ui-tooltip"].visible'),true);assert.equal(e.run('ENGINE.sprites["ui-tooltip"].text'),'Tip');
    for(let i=0;i<30;i++)await e.tick();assert.ok(e.run('resolveValue(timer())')>.3);
    await e.settle(e.run(`executeBlock(resetTimer(),createScriptContext())`));assert.ok(e.run('resolveValue(timer())')<.05);
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('coordinate plane middle measures from the center on both axes and survives resize, motion and clones',async()=>{
    const e=engine({logicalWidth:540,innerWidth:1080,innerHeight:720});
    await e.settle(e.run(`executeBlocks([uiBox('M',0,0,20,10),spriteCoordinateMode('M','screen'),coordinatePlane('M','middle','middle'),moveTo('M',10,20)],createScriptContext())`));
    const area=()=>e.run('JSON.stringify(stageVisibleArea())'),pos=()=>e.run('JSON.stringify(spriteCanvasPosition(ENGINE.sprites["ui-M"]))');
    let a=JSON.parse(area());assert.deepEqual(JSON.parse(pos()),{x:a.left+a.width/2+10,y:a.height/2-20});
    e.sandbox.innerWidth=360;e.sandbox.innerHeight=720;e.run('resizeGame()');a=JSON.parse(area());assert.deepEqual(JSON.parse(pos()),{x:a.left+a.width/2+10,y:a.height/2-20});
    assert.ok(e.run(`(()=>{const s=ENGINE.sprites["ui-M"],p=getSpriteWorldGeometry(s),back=worldPointForSprite(s,p.x,p.y);return Math.abs(back.x-10)<1e-8&&Math.abs(back.y-20)<1e-8;})()`));
    const before=JSON.parse(pos());await e.settle(e.run(`executeBlocks([moveBy('M',5,5),makeClone('M')],createScriptContext())`));
    const after=JSON.parse(pos());assert.equal(after.x-before.x,5);assert.equal(after.y-before.y,-5);
    assert.equal(e.run('ENGINE.clones.at(-1).coordinateVertical'),'middle');
    await e.settle(e.run(`executeBlock(coordinatePlane('M','center','bottom'),createScriptContext())`));assert.equal(e.run('ENGINE.sprites["ui-M"].coordinateHorizontal'),'middle');
    await e.settle(e.run(`executeBlock(coordinatePlane('M','up','bottom'),createScriptContext())`));assert.match(e.run('ENGINE.errors.at(-1).message'),/left\/middle\/right/);
});

test('damage numbers pop above the sprite, use element colors and remove themselves; text style overrides apply',async()=>{
    const e=engine();
    await e.settle(e.run(`executeBlocks([createSprite('Foe'),moveTo('Foe',50,0),damageNumber('Foe',1250,'fire',22,false),damageNumber('Foe',99,'#123456',20,true),setVar('after',1)],createScriptContext())`));
    assert.equal(e.run('ENGINE.variables.after'),1);
    const damage=()=>e.run('JSON.stringify(Object.values(ENGINE.sprites).filter(s=>s.uiType==="damage").map(s=>({text:s.text,color:s.color,size:s.readVisual("size"),y:s.y,layer:s.layer})))');
    let list=JSON.parse(damage());assert.equal(list.length,2);assert.equal(list[0].text,'1250');assert.equal(list[0].color,elementColors.get('--mlg-element-fire'));assert.equal(list[1].color,'#123456');assert.equal(list[1].size,27);
    assert.equal(e.run('uiElementColor("shadow")'),elementColors.get('--mlg-element-dark'));
    assert.equal(e.run('uiElementColor("glass-element")'),elementColors.get('--mlg-element-glass'));
    const startY=list[0].y;for(let i=0;i<20;i++)await e.tick();list=JSON.parse(damage());assert.ok(list[0].y>startY);
    for(let i=0;i<80;i++)await e.tick();assert.equal(JSON.parse(damage()).length,0);
    await e.settle(e.run(`executeBlocks([uiHealthBar('hp',0,0,200,6,50,100,'{value} / {max}','#97d23c','',{textOutline:3,textOutlineColor:'#ff0000',textShadow:0,caption:getVar('Cap'),border:2}),setVar('Cap','Boss'),uiBox('box',0,0,40,20,'#fff',0,{caption:'Hi',layer:4})],createScriptContext())`));e.run('render()');
    assert.equal(e.run('ENGINE.sprites["ui-hp"]._uiSnapshot.values.caption'),'Boss');assert.equal(e.run('ENGINE.sprites["ui-hp"]._uiSnapshot.values.border'),2);assert.equal(e.run('"style" in ENGINE.sprites["ui-hp"].uiData'),false);
    assert.equal(e.run('ENGINE.sprites["ui-box"].layer'),4);assert.equal(e.run('ENGINE.sprites["ui-box"]._uiSnapshot.values.caption'),'Hi');
    assert.deepEqual(JSON.parse(e.run('JSON.stringify(uiTextOverrides(ENGINE.sprites["ui-hp"]._uiSnapshot.values))')),{outline:3,outlineColor:'#ff0000',shadow:0});
    await e.settle(e.run(`executeBlock(uiDefaultTextStyle(-1,'',5,'#000'),createScriptContext())`));e.run('render()');
    assert.deepEqual(JSON.parse(e.run('JSON.stringify(uiTextOverrides({}))')),{shadow:5,shadowColor:'#000'});
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('ML Game blocks load the saved active team, calculate final stats like the stats page and give each character active variables',async()=>{
    const e=engine(),data=(await import('../data/player-registration.mjs')).createInitialData();
    data.c3={level:40};data.active_team={main:['c2','c3','c1'],support:['c5']};
    const {stats,dbs}=await useMLGameData(e,data);
    await e.settle(e.run(`executeBlocks([loadActiveTeamStats(),setVar('lead',activeTeamCharacter('main 1')),setVar('helper',activeTeamCharacter('support 1'))],createScriptContext())`));
    assert.equal(e.run('ENGINE.variables.lead'),'C2');assert.equal(e.run('ENGINE.variables.helper'),'C5');
    for(const key of ['C1','C2','C3','C5']){
        const expected=stats.computeCharacterStats(dbs,data,key);
        assert.equal(e.run(`ENGINE.variables["${key} health"]`),expected.stats.health);assert.equal(e.run(`ENGINE.variables["${key} attack"]`),expected.stats.attack);
        assert.equal(e.run(`ENGINE.variables["${key} level"]`),expected.level);assert.equal(e.run(`resolveValue(characterStat("${key}","defense"))`),expected.stats.defense);
    }
    assert.equal(e.run('ENGINE.variables["C3 level"]'),40);assert.equal(e.run('resolveValue(characterInfo("c3","name"))'),stats.computeCharacterStats(dbs,data,'C3').name);
    const full=e.run('ENGINE.variables["C1 health"]');
    await e.settle(e.run(`executeBlocks([changeVarBy('C1 health',-500),setVar('hurt',getVar('C1 health')),resetCharacterStats('C1')],createScriptContext())`));
    assert.equal(e.run('ENGINE.variables.hurt'),full-500);assert.equal(e.run('ENGINE.variables["C1 health"]'),full);assert.equal(e.run('resolveValue(characterStat("C1","health"))'),full);
    await e.settle(e.run(`executeBlock(loadCharacterStats('banana'),createScriptContext())`));assert.match(e.run('ENGINE.errors.at(-1).message'),/C1, C2 or C20b/);
    e.run('PLAYER').data={};assert.equal(e.run(`resolveValue(activeTeamCharacter('main 3'))`),'C10');
});

test('older saves without an active team get the default team (C1, C2, C10 + C3) staged for the next save, existing teams stay',async()=>{
    const posts=[];let cloud={authenticated:true,username:'Old',userId:9,data:{coins:3},revision:'r1'};
    const e=engine({fetch:async(_url,options)=>{
        if(options.method==='POST'){const body=JSON.parse(options.body);posts.push(body);cloud={...cloud,data:body.data,revision:'r2'};return {ok:true,json:async()=>({success:true,revision:'r2'})};}
        return {ok:true,json:async()=>cloud};
    }});
    await e.run('PlayerStore.rememberCloudLogin({authenticated:true,username:"Old",userId:9,data:{coins:3},revision:"r1"},"1234")');
    await e.settle(e.run('executeBlock(loadPlayerData(),createScriptContext())'));
    assert.equal(e.run('JSON.stringify(PLAYER.data.active_team)'),'{"main":["c1","c2","c10"],"support":["c3"]}');assert.equal(posts.length,0);
    await e.settle(e.run('executeBlock(saveToD1(),createScriptContext())'));
    assert.deepEqual(posts[0].data,{coins:3,active_team:{main:['c1','c2','c10'],support:['c3']}});
    cloud={...cloud,data:{coins:3,active_team:{main:['c4','c1','c2'],support:['c9']}},revision:'r3'};
    await e.settle(e.run('executeBlock(loadPlayerData(),createScriptContext())'));
    assert.equal(e.run('JSON.stringify(PLAYER.data.active_team)'),'{"main":["c4","c1","c2"],"support":["c9"]}');
});

const effectCatalog=JSON.parse(fs.readFileSync(new URL('../images/mlg-assets/data-effects.json',import.meta.url),'utf8'));
const enemyCatalog=JSON.parse(fs.readFileSync(new URL('../images/mlg-assets/data-enemy.json',import.meta.url),'utf8'));
// The same manifest supplies scripts for World broadcasts and full startup.
const PROGRAM_FILES=JSON.parse(fs.readFileSync(new URL('../JScratch/program/project.json',import.meta.url),'utf8')).files;
function effectsEngine(catalog=effectCatalog,overrides={}){
    return engine({...overrides,fetch:async url=>{
        if(url==='/images/mlg-assets/data-enemy.json')return {ok:true,json:async()=>enemyCatalog};
        assert.equal(url,'/images/mlg-assets/data-effects.json');
        return {ok:true,json:async()=>catalog};
    }});
}

test('ML waves spawn independent enemies from the catalog with live roster stats',async()=>{
    const e=effectsEngine();
    await useMLGameData(e);
    assert.equal(e.run('resolveValue(mlEnemyData("training-dummy","stats.health"))'),'');
    await e.settle(e.run(`executeBlocks([
        mlLoadEnemyData(),
        setVar("Catalog HP",mlEnemyData("training-dummy","stats.health")),
        makeList("Wave",[{enemy:"training-dummy",x:80,y:-7}, {enemy:"training-dummy",x:-80,bar:"boss",stats:{health:7500}}]),
        mlSpawnEnemyWave(getList("Wave")),
        mlDealDamage(200,"Training Dummy","Training Dummy",{canCrit:false,crit:false,useDefense:false}),
        mlApplyEffect("shield","Training Dummy"),
        mlApplyEffect("super-shield","Training Dummy 2"),
    ],createScriptContext())`));
    const hp=enemyCatalog['training-dummy'].stats.health;
    assert.equal(e.run('ENGINE.variables["Catalog HP"]'),hp);
    assert.equal(e.run('resolveValue(listLength("Active Enemies"))'),2);
    assert.equal(e.run('resolveValue(mlEnemyInfo(1,"current.health"))'),hp-200);
    assert.equal(e.run('resolveValue(mlEnemyInfo("Training Dummy 2","current.health"))'),7500);
    assert.equal(e.run('resolveValue(mlEnemyInfo(1,"shield"))'),hp*0.2);
    assert.equal(e.run('resolveValue(mlEnemyInfo("Training Dummy 2","super_shield"))'),1500);
    assert.equal(e.run('resolveValue(mlEnemyInfo("Training Dummy 2","stats.light_resistance"))'),0);
    assert.equal(e.run('resolveValue(mlEnemyInfo("Training Dummy 2","bar"))'),'boss');
    assert.equal(e.run('ENGINE.sprites["Training Dummy 2"].x'),-80);
    assert.equal(e.run('ENGINE.errors.length'),0);
    await e.settle(e.run('executeBlocks([mlSpawnEnemyWave(["training-dummy","missing"])],createScriptContext())'));
    assert.equal(e.run('resolveValue(listLength("Active Enemies"))'),2);
    assert.equal(e.run('ENGINE.errors.length'),1);
});

test('boss bars fill the mobile stage with side padding and preserve desktop sizing',async()=>{
    let coarse=false;
    const e=effectsEngine(effectCatalog,{matchMedia:query=>({matches:query.includes("hover: hover")?!coarse:coarse}),devicePixelRatio:2});
    await useMLGameData(e);
    await e.settle(e.run('executeBlocks([mlSpawnEnemyWave([{enemy:"training-dummy",bar:"boss",sprite:"Boss"},{enemy:"training-dummy",sprite:"Regular"}])],createScriptContext())'));
    const bar=e.run('ENGINE.sprites["ui-enemy-hp-Boss"]');
    const resize=(width,height)=>{
        e.sandbox.canvasRect={left:0,top:0,width,height};
        e.run('resizeGame();render()');
    };
    resize(1200,800);
    assert.equal(bar.uiData.width,240);
    resize(390,844);
    assert.equal(bar.uiData.width,e.run('stageVisibleArea().width-20'));
    coarse=true;
    for(const [width,height] of [[390,844],[844,390]]){
        resize(width,height);
        const [left,right]=e.run(`(()=>{
            const boss=ENGINE.sprites["ui-enemy-hp-Boss"],area=stageVisibleArea();
            const center=spriteCanvasPosition(boss).x,half=boss.width/2;
            return [(center-half-area.left)*ENGINE.displayScale,(area.left+area.width-center-half)*ENGINE.displayScale];
        })()`);
        assert.ok(Math.abs(left-16)<1e-8);
        assert.ok(Math.abs(right-16)<1e-8);
        assert.equal(bar.y,24);
        assert.equal(e.run('ENGINE.sprites["ui-enemy-hp-Regular"].uiData.width'),57);
    }
    coarse=false;
    resize(1200,800);
    assert.equal(bar.uiData.width,240);
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('ML hit options resolve against registered enemies and mark critical damage popups',async()=>{
    const e=effectsEngine();
    await useMLGameData(e);
    const run=code=>e.settle(e.run(`executeBlocks([${code}],createScriptContext())`));
    await run(`mlSpawnEnemyWave([
        {enemy:"training-dummy",sprite:"Attacker",stats:{attack:100,defense:0,crit_rate:60,crit_dmg:50,piercing:100}},
        {enemy:"training-dummy",sprite:"Defender",stats:{health:10000,defense:100,incoming_crit_reduction:10,water_resistance:20}},
    ])`);
    const hit=async(code,amount,crit)=>{
        const before=e.run('resolveValue(mlEnemyInfo("Defender","current.health"))');
        await run(code);
        const after=e.run('resolveValue(mlEnemyInfo("Defender","current.health"))');
        assert.ok(Math.abs(before-after-amount)<1e-8);
        const popup=e.run('Object.values(ENGINE.sprites).filter(sprite=>sprite.uiCombatNumber).at(-1)');
        assert.equal(popup.text,String(Math.round(amount)));
        assert.equal(popup.readVisual('crit'),crit);
    };
    e.run('Math.random=()=>.49');
    await hit('mlDealScaledDamage("Defender","Attacker",100,"attack","water","basic",{canCrit:true})',80,true);
    e.run('Math.random=()=>.51');
    await hit('mlDealScaledDamage("Defender","Attacker",100,"attack","water","basic",{canCrit:true})',100/1.5*.8,false);
    await hit('mlDealScaledDamage("Defender","Attacker",100,"defense","water","basic",{canCrit:false,crit:true,useDefense:false,basis:"target"})',80,false);
    await hit('mlDealDamage(100,"Defender","Attacker",{crit:true,element:"lightning",baseElement:"water",usePiercing:false})',60,true);
    await hit('mlDealScaledDamage("Defender","Attacker",100,"attack","water","indirect",{crit:true})',120,true);
    e.run('Math.random=()=>.49;ENGINE.variables["Can Crit"]=true;ENGINE.variables["Hit Options"]={canCrit:getVar("Can Crit")}');
    await hit('mlDealScaledDamage("Defender","Attacker",100,"attack","water","indirect",getVar("Hit Options"))',120,true);
    await hit('mlDealDamage(100,"Defender","Attacker",{crit:false,useDefense:false})',100,false);
    await run('mlApplyEffect("inferno","Attacker")');
    await hit('mlDealScaledDamage("Defender","Attacker",100,"attack","water","any",{skill:"basic",canCrit:false,useDefense:false})',120,false);
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('ML effects read catalog modifiers, stay with a character after swapping, stack and expire on the game clock',async()=>{
    const e=effectsEngine();
    await useMLGameData(e);
    await e.settle(e.run(`executeBlocks([
        loadActiveTeamStats(),setVar("P1","C1"),uiHealthBar("hp"),mlBindEffectBar("hp",getVar("P1")),
        mlApplyEffect("[Enlightened]",getVar("P1"),1),mlApplyEffect("flash",getVar("P1"),2),mlApplyEffect("flash",getVar("P1"),2),
        setVar("boosted",mlEffectiveStat("attack",getVar("P1"))),setVar("P1","C2")
    ],createScriptContext())`));
    const base=e.run('ENGINE.variables["C1 attack"]');
    assert.ok(Math.abs(e.run('ENGINE.variables.boosted')-base*1.17)<1e-8);
    assert.equal(e.run('mlEffectBarTarget(ENGINE.sprites["ui-hp"])'),'c2');
    assert.equal(e.run('resolveValue(mlEffectStacks("flash","C1"))'),2);
    assert.equal(e.run('resolveValue(mlEffectStacks("flash","C2"))'),0);
    e.run('ENGINE.clock+=1100;render()');
    assert.equal(e.run('resolveValue(mlEffectStacks("enlightened","C1"))'),0);
    e.run('ENGINE.clock+=1100;render()');
    assert.equal(e.run('resolveValue(mlEffectiveStat("attack","C1"))'),base);
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('ML hits absorb damage, Burn ticks to expiry, and statuses target clone instances independently',async()=>{
    const e=effectsEngine();
    await e.settle(e.run(`executeBlocks([
        createSprite("Enemy"),setSpriteVar("Enemy","max_health",1000),setSpriteVar("Enemy","health",1000),
        createSprite("Hero"),setSpriteVar("Hero","max_health",1000),
        mlApplyEffect("shield","Enemy",5,"Hero",{amount:40}),mlDealDamage(60,"Enemy","Hero",{crit:false}),
        mlApplyEffect("burn","Enemy",0,"Hero")
    ],createScriptContext())`));
    assert.equal(e.run('ENGINE.sprites.Enemy.variables.health'),980);
    assert.equal(e.run('resolveValue(mlEffectStacks("shield","Enemy"))'),0);
    e.run('ENGINE.clock+=5000;render()');
    assert.equal(e.run('ENGINE.sprites.Enemy.variables.health'),970);
    assert.equal(e.run('resolveValue(mlEffectStacks("burn","Enemy"))'),0);
    const clone=e.run(`const enemyClone=new Sprite("Enemy",true);ENGINE.clones.push(enemyClone);enemyClone;`);
    await e.settle(e.run('executeBlock(mlApplyEffect("freeze","self",2),createScriptContext(enemyClone))'));
    assert.equal(clone.deleted,false);
    assert.equal(e.run('resolveValue(mlAction("can_move","self"),createScriptContext(enemyClone))'),false);
    assert.equal(e.run('resolveValue(mlAction("can_move","Enemy"))'),true);
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('effect icons wrap left and upward, pulse before expiry, and compact after removal',async()=>{
    const e=effectsEngine();
    await e.settle(e.run(`executeBlocks([
        createSprite("Enemy"),setSpriteVar("Enemy","max_health",100),
        uiHealthBar("hp",0,0,33,5),mlBindEffectBar("hp","Enemy"),
        mlApplyEffect("gamer","Enemy",3.25),mlApplyEffect("tinkering","Enemy"),
        mlApplyEffect("slowness","Enemy"),mlApplyEffect("enlightened","Enemy",-1)
    ],createScriptContext())`));
    const draw=()=>JSON.parse(e.run(`JSON.stringify((()=>{
        const draws=[],context={globalAlpha:.75,save(){this.savedAlpha=this.globalAlpha;},restore(){this.globalAlpha=this.savedAlpha;},
            drawImage(image,x,y,width){draws.push([image.path.split("/").at(-1),x,y,width,this.globalAlpha]);}};
        mlDrawEffectIcons(ENGINE.sprites["ui-hp"],context,1);
        return draws;
    })())`));
    let rows=draw();
    assert.deepEqual(rows.map(row=>row[0]),['gamer.svg','tinkering.svg','slowness.svg','enlightened.svg']);
    assert.equal(rows[0][2],rows[2][2]);
    assert.equal(rows[0][1],rows[3][1]);assert.ok(rows[3][2]<rows[0][2]);
    assert.equal(rows[0][3],8.25);
    assert.equal(-2.5-(rows[0][2]+rows[0][3]),4);
    assert.equal(rows[0][4],.75);
    const pulse=[];
    for(const remaining of [3,2.5,2,1.5,1,.5]){
        e.run(`ENGINE.clock=mlEffectEntry(ENGINE.sprites.Enemy,"gamer").expires-${remaining*1000}`);
        const frame=draw();
        pulse.push(frame[0][4]);
        assert.equal(frame[3][4],.75);
    }
    assert.equal(pulse[0],.75);
    for(let i=1;i<pulse.length;i+=2)assert.ok(pulse[i]<pulse[i-1]);
    assert.ok(pulse[2]>pulse[1]&&pulse[4]>pulse[3]);
    assert.ok(pulse[1]>pulse[3]&&pulse[3]>pulse[5]);
    await e.settle(e.run('executeBlock(mlRemoveEffect("tinkering","Enemy"),createScriptContext())'));
    rows=draw();assert.equal(rows.length,3);assert.equal(rows[0][2],rows[2][2]);
});

test('World clicks hit P1 before its demo effects start',async()=>{
    const e=effectsEngine();
    await useMLGameData(e);
    for(const file of PROGRAM_FILES)e.run(fs.readFileSync(new URL('../JScratch/program/'+file,import.meta.url),'utf8'));
    e.run('ENGINE.functions=new Map(ENGINE.program.filter(b=>b.type==="defineFunction").map(b=>[b.name,b]))');
    e.run('broadcastMessage("World")');await e.flush();
    for(let i=0;i<10;i++)await e.tick(100);
    assert.equal(e.run('resolveValue(mlEffectStacks("angel-touch",getVar("P1")))'),0);
    const before=e.run('ENGINE.variables["C1 health"]'),attack=e.run('ENGINE.variables["C1 attack"]');
    e.run('Math.random=()=>.99;uiRunClickHats(ENGINE.sprites.Player)');await e.flush();
    assert.equal(e.run('ENGINE.variables["C1 health"]'),before-attack);
    const number=e.run('Object.values(ENGINE.sprites).find(sprite=>sprite.uiCombatNumber)');
    assert.equal(number.text,String(Math.round(attack)));
    assert.ok(number.y>e.run('ENGINE.sprites.Player.y+ENGINE.sprites.Player.height/2'));
    e.run('Math.random=()=>0;uiRunClickHats(ENGINE.sprites.Player)');await e.flush();
    const critNumber=e.run('Object.values(ENGINE.sprites).filter(sprite=>sprite.uiCombatNumber).at(-1)');
    assert.equal(critNumber.text,String(Math.round(attack*(1+e.run('ENGINE.variables["C1 crit_dmg"]')/100))));
    assert.equal(critNumber.color,number.color);
    assert.ok(critNumber.readVisual('size')>number.readVisual('size'));
    for(let i=0;i<38;i++)await e.tick(100);
    // World no longer applies demo effects to the player.
    assert.equal(e.run('resolveValue(mlEffectStacks("angel-touch",getVar("P1")))'),0);
    assert.equal(number.deleted,true);
    assert.equal(critNumber.deleted,true);
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('passive MP ticks use modified regeneration, respect the cap, pause and skip defeated actors',async()=>{
    const e=effectsEngine();
    await e.settle(e.run(`executeBlocks([
        createSprite("Mage"),setSpriteVar("Mage","max_health",100),setSpriteVar("Mage","health",100),
        setSpriteVar("Mage","max_mana",30),setSpriteVar("Mage","mana",6),setSpriteVar("Mage","mana_regen",4),
        mlApplyEffect("mana-recovery","Mage",5)
    ],createScriptContext())`));
    const mana=()=>e.run('ENGINE.sprites.Mage.variables.mana');
    e.run('ENGINE.clock=999;render()');assert.equal(mana(),6);
    e.run('ENGINE.clock=1000;render();render()');assert.equal(mana(),16);
    e.run('pauseRuntime();render()');await e.tick(100);assert.equal(mana(),16);
    e.run('resumeRuntime();ENGINE.clock=2000;render()');assert.equal(mana(),26);
    e.run('ENGINE.clock=3000;render()');assert.equal(mana(),30);
    e.run('ENGINE.sprites.Mage.variables.health=0;ENGINE.sprites.Mage.variables.mana=0;ENGINE.clock=4000;render()');
    assert.equal(mana(),0);
});

test('ML damage numbers display full hits to shield and HP, rounded and between scene and UI',async()=>{
    const e=engine({effectHudLayer:true,fetch:async()=>({ok:true,json:async()=>effectCatalog})});
    await e.settle(e.run(`executeBlocks([
        createSprite("Mage"),setSpriteVar("Mage","defense",100),setSpriteVar("Mage","attack",100),
        createSprite("Enemy"),setSpriteVar("Enemy","max_health",500),setSpriteVar("Enemy","health",500),setSpriteVar("Enemy","defense",100),
        mlApplyEffect("shield","Enemy",5,"Mage",{amount:75}),
        mlDealScaledDamage("Enemy","Mage",100.8,"defense","water","special",{crit:false}),
        mlDealScaledDamage("Enemy","Mage",100.8,"defense","water","special",{crit:false}),
        uiBox("Low",0,0,10,10,"#fff")
    ],createScriptContext())`));
    assert.ok(Math.abs(e.run('ENGINE.sprites.Enemy.variables.health')-474.2)<1e-8);
    assert.deepEqual(JSON.parse(e.run('JSON.stringify(Object.values(ENGINE.sprites).filter(s=>s.uiCombatNumber).map(s=>[s.text,s.color,s.usesEffectHud()]))')),
        Array.from({length:2},()=>['50',elementColors.get('--mlg-element-water'),true]));
    assert.match(e.run('uiDamageFont(14)'),/^italic /);
    const draws=JSON.parse(e.run(`JSON.stringify((()=>{
        const order=[];
        ENGINE.sprites.Enemy.layer=99999;ENGINE.sprites["ui-Low"].layer=-100;
        ENGINE.spriteOrderDirty=true;
        for(const sprite of Object.values(ENGINE.sprites)){
            sprite.draw=(context=ctx)=>order.push([sprite.uiType==="damage"?"damage":sprite.name,context===effectHudContext?"hud":"stage"]);
        }
        render();return order;
    })())`));
    assert.deepEqual(draws,[['Mage','stage'],['Enemy','stage'],['damage','hud'],['damage','hud'],['ui-Low','hud']]);
    await e.settle(e.run(`executeBlocks([
        mlDealScaledDamage("Enemy","Mage",100.8,"defense","water","special",{crit:false}),
        setSpriteVar("Enemy","dodge",100),
        mlDealScaledDamage("Enemy","Mage",100.8,"defense","water","special",{crit:false})
    ],createScriptContext())`));
    assert.ok(Math.abs(e.run('ENGINE.sprites.Enemy.variables.health')-423.8)<1e-8);
    assert.deepEqual(JSON.parse(e.run('JSON.stringify(Object.values(ENGINE.sprites).filter(s=>s.uiCombatNumber).map(s=>s.text))')),
        ['50','50','50','0']);
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('all catalog effects accept a timed application and effects without artwork still occupy a HUD slot',async()=>{
    const catalog=structuredClone(effectCatalog);
    catalog.marked.icon='';
    catalog.blind.icon='  ';
    catalog.valiant.icon=null;
    delete catalog.vulnerable.icon;
    const e=effectsEngine(catalog);
    await e.settle(e.run('mlLoadEffects()'));
    e.run('Math.random=()=>0');
    for(const id of Object.keys(effectCatalog)){
        const stacks=e.run('(()=>{ const target=new Sprite("Catalog enemy");target.variables.max_health=1000;'
            +'target.variables.max_mana=100;target.variables.health=1000;target.variables.attack=20;'
            +'mlApplyStatus(target,"fatigue",10,null,{stacks:4});'
            +'if('+JSON.stringify(id)+'==="black-ice")mlApplyStatus(target,"icengon",5,null);'
            +'mlApplyStatus(target,'+JSON.stringify(id)+',3,null);'
            +'return mlStacks(target,'+JSON.stringify(id)+');})()');
        assert.equal(stacks,id==='fatigue'?5:1,id);
    }
    await e.settle(e.run('executeBlocks([createSprite("Enemy"),uiHealthBar("fallback"),mlBindEffectBar("fallback","Enemy"),'
        +'mlApplyEffect("marked","Enemy",3),mlApplyEffect("blind","Enemy",3),mlApplyEffect("valiant","Enemy",3),mlApplyEffect("vulnerable","Enemy",3)],createScriptContext())'));
    e.run('render()');
    const draws=JSON.parse(e.run('JSON.stringify((()=>{const slots=[];mlDrawEffectIcons(ENGINE.sprites["ui-fallback"],{globalAlpha:1,fillRect:(...args)=>slots.push(args),fillText:text=>slots.push(text),measureText:()=>({}),save(){},restore(){}},1);return slots;})())'));
    assert.equal(draws[0][2],8.25);
    assert.deepEqual(draws.filter(draw=>typeof draw==='string'),['M','B','V','V']);
    assert.equal(e.run('mlEffectImages.size'),0);
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('catalog scaling works with indefinite duration, source stats, legacy flat shields and periodic effects',async()=>{
    const catalog=structuredClone(effectCatalog);
    catalog.burn.jscratch={duration:7,interval:1,scale:{stat:'attack',percent:25,basis:'source'}};
    const e=effectsEngine(catalog);
    await e.settle(e.run('executeBlocks(['
        +'createSprite("Target"),setSpriteVar("Target","max_health",1000),setSpriteVar("Target","health",1000),'
        +'createSprite("Source"),setSpriteVar("Source","defense",200),setSpriteVar("Source","attack",80),'
        +'mlApplyEffect("shield","Target"," I ","Source",{stat:"defense",percent:50,basis:"source"}),'
        +'mlApplyEffect("plant-tether","Target","i")],createScriptContext())'));
    assert.equal(e.run('mlEffectEntry(ENGINE.sprites.Target,"shield").capacity'),100);
    assert.equal(e.run('mlEffectEntry(ENGINE.sprites.Target,"shield").expires'),Infinity);
    assert.equal(e.run('mlEffectEntry(ENGINE.sprites.Target,"plant-tether").expires'),Infinity);
    e.run('ENGINE.clock+=60000;render()');
    assert.equal(e.run('mlStacks(ENGINE.sprites.Target,"shield")'),1);
    await e.settle(e.run('executeBlocks([mlRemoveEffect("plant-tether","Target"),mlApplyEffect("shield","Target",-1,"Source",{amount:40}),'
        +'mlDealDamage(45,"Target","Source",{crit:false}),mlApplyEffect("burn","Target",0,"Source")],createScriptContext())'));
    assert.equal(e.run('ENGINE.sprites.Target.variables.health'),995);
    assert.equal(e.run('mlEffectEntry(ENGINE.sprites.Target,"burn").expires-ENGINE.clock'),7000);
    e.run('ENGINE.clock+=1000;render()');
    assert.equal(e.run('ENGINE.sprites.Target.variables.health'),975);
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('team stats use saved references while active team stats follow swaps, resources and effects',async()=>{
    const e=effectsEngine();
    await useMLGameData(e);
    await e.settle(e.run('executeBlocks([loadActiveTeamStats(),setVar("P1","C1")],createScriptContext())'));
    const base=e.run('resolveValue(teamStats("attack"))');
    const max=e.run('resolveValue(teamStats("health"))');
    const defense=e.run('resolveValue(teamStats("defense"))');
    const crit=e.run('resolveValue(teamStats("crit_rate"))');
    await e.settle(e.run('executeBlocks(['
        +'changeVarBy("C1 health",-150),changeVarBy("C1 attack",100),'
        +'mlApplyEffect("enlightened","active"),mlApplyEffect("gamer","active"),mlApplyEffect("ice-prince","active"),'
        +'mlApplyEffect("shield","active",0,"C1",{stat:"defense",percent:50,basis:"source"})'
        +'],createScriptContext())'));
    assert.equal(e.run('resolveValue(teamStats("attack"))'),base);
    assert.equal(e.run('resolveValue(teamStats("health"))'),max);
    assert.equal(e.run('resolveValue(activeTeamStats("health"))'),max-150);
    assert.equal(e.run('resolveValue(activeTeamStats("max_health"))'),max);
    assert.ok(Math.abs(e.run('resolveValue(activeTeamStats("attack"))')-(base*1.15+100))<1e-8);
    assert.ok(Math.abs(e.run('resolveValue(activeTeamStats("crit_rate"))')-(crit+defense*.005))<1e-8);
    assert.equal(e.run('mlEffectEntry("c1","shield").capacity'),defense*.5);
    e.run('ENGINE.variables.P1="C2"');
    assert.equal(e.run('resolveValue(activeTeamStats("health"))'),e.run('resolveValue(teamStats("health","C2"))'));
    assert.equal(e.run('resolveValue(activeTeamStats("health","C1"))'),max-150);
    assert.equal(e.run('resolveValue(teamStats("health","C4"))'),e.run('ML_GAME.final.c4.stats.health'));
    assert.equal(e.run('ENGINE.variables["C4 health"]'),undefined);
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('health bar paints remaining shield over HP and outlines only the combined current value',async()=>{
    const e=effectsEngine();
    await e.settle(e.run('executeBlocks(['
        +'createSprite("Enemy"),setSpriteVar("Enemy","max_health",200),setSpriteVar("Enemy","health",200),'
        +'uiHealthBar("hp",0,0,100,6,getSpriteVar("Enemy","health"),200,"{value} / {max}","#97d23c","",{animate:false,border:0}),'
        +'mlBindEffectBar("hp","Enemy"),mlApplyEffect("shield","Enemy",10,"",{amount:50})'
        +'],createScriptContext())'));
    const paint=()=>JSON.parse(e.run('JSON.stringify((()=>{render();const bar=ENGINE.sprites["ui-hp"],draws=[];'
        +'const painter={save(){},restore(){},beginPath(){},roundRect(){},fill(){},clip(){},measureText:text=>({width:text.length}),'
        +'fillRect(x,y,w,h){draws.push(["rectangle",this.fillStyle,x,w]);},fillText(text){draws.push(["text",this.fillStyle,text]);},'
        +'strokeText(text){draws.push(["outline",this.strokeStyle,text]);}};'
        +'const {values,width,height}=bar._uiSnapshot;uiPaintBar(painter,values,width,height);'
        +'return {label:values._text,draws};})())'));
    let frame=paint();
    assert.equal(frame.label,'250 / 200');
    assert.deepEqual(frame.draws.find(row=>row[0]==='rectangle'&&row[1]==='#9cddff'),['rectangle','#9cddff',1,24.5]);
    assert.deepEqual(frame.draws.filter(row=>row[0]==='outline'&&row[1]==='#9cddff'),[['outline','#9cddff','250']]);
    await e.settle(e.run('executeBlock(mlDealDamage(30,"Enemy"),createScriptContext())'));
    frame=paint();
    assert.equal(frame.label,'220 / 200');
    assert.ok(Math.abs(frame.draws.find(row=>row[0]==='rectangle'&&row[1]==='#9cddff')[3]-9.8)<1e-8);
    await e.settle(e.run('executeBlock(mlDealDamage(40,"Enemy"),createScriptContext())'));
    frame=paint();
    assert.equal(frame.label,'180 / 200');
    assert.equal(frame.draws.some(row=>row[1]==='#9cddff'),false);
    await e.settle(e.run('executeBlock(mlApplyEffect("ultimate-shield","Enemy",5,"",{amount:40}),createScriptContext())'));
    assert.equal(paint().draws.find(row=>row[0]==='rectangle'&&row[1]==='#9cddff')[3],19.6);
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('max-resource effects preserve fill percentages when applied, refreshed and expired',async()=>{
    const e=effectsEngine();
    const run=source=>e.settle(e.run('executeBlocks(['+source+'],createScriptContext())'));
    const stat=(key,actor)=>e.run('resolveValue(activeTeamStats('+JSON.stringify(key)+','+JSON.stringify(actor)+'))');
    await run([
        'createSprite("Full")','setSpriteVar("Full","max_health",1000)','setSpriteVar("Full","health",1000)',
        'createSprite("Hurt")','setSpriteVar("Hurt","max_health",1000)','setSpriteVar("Hurt","health",950)',
        'setSpriteVar("Hurt","max_mana",1000)','setSpriteVar("Hurt","mana",950)',
        'mlApplyEffect("holy-aura","Full",2)','mlApplyEffect("holy-aura","Hurt",2)',
        'mlApplyEffect("inferno","Hurt",1)'
    ].join(','));
    assert.equal(stat('max_health','Full'),1030);
    assert.equal(stat('health','Full'),1030);
    assert.equal(stat('max_health','Hurt'),1030);
    assert.equal(stat('health','Hurt'),978.5);
    assert.equal(stat('max_mana','Hurt'),2530);
    assert.equal(stat('mana','Hurt'),2403.5);
    await run('mlChangeResource("mana","Hurt",-253,"cost"),mlApplyEffect("inferno","Hurt",1)');
    assert.equal(stat('mana','Hurt'),2150.5);
    e.run('ENGINE.clock+=1100;render()');
    assert.equal(stat('max_mana','Hurt'),1030);
    assert.equal(stat('mana','Hurt'),875.5);
    e.run('ENGINE.clock+=1000;render()');
    assert.equal(stat('max_health','Full'),1000);
    assert.equal(stat('health','Full'),1000);
    assert.equal(stat('health','Hurt'),950);
    assert.equal(stat('mana','Hurt'),850);
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('Life Drain, Burn, Vert, and Rouge change HP while leaving all shield pools intact',async()=>{
    const e=effectsEngine();
    const run=source=>e.settle(e.run(`executeBlocks([${source}],createScriptContext())`));
    await run(`
        createSprite("Caster"),setSpriteVar("Caster","max_health",1000),setSpriteVar("Caster","health",500),
        createSprite("Target"),setSpriteVar("Target","max_health",1000),setSpriteVar("Target","health",900),
        mlApplyEffect("shield","Target","i","",{amount:200}),
        mlApplyEffect("ultimate-shield","Target","i","",{amount:100}),
        mlApplyEffect("super-shield","Target","i","",{amount:80}),
        mlApplyEffect("life-drain","Target",0,"Caster")
    `);
    const hp=actor=>e.run(`resolveValue(activeTeamStats("health","${actor}"))`);
    const capacity=id=>e.run(`mlEffectEntry(ENGINE.sprites.Target,"${id}").capacity`);
    e.run('ENGINE.clock+=1000;render()');
    assert.equal(hp('Target'),896);
    assert.equal(hp('Caster'),504);
    await run('mlDealDamage(20,"Target","",{healthOnly:true})');
    assert.equal(hp('Target'),880);
    assert.deepEqual(['shield','ultimate-shield','super-shield'].map(capacity),[200,100,80]);
    await run('mlRemoveEffect("life-drain","Target"),mlApplyEffect("burn","Target"),mlApplyEffect("burn2","Target")');
    e.run('ENGINE.clock+=2000;render()');
    assert.equal(hp('Target'),868);
    await run('mlRemoveEffect("burn","Target"),mlRemoveEffect("burn2","Target"),setSpriteVar("Target","health",500),mlApplyEffect("vert","Target")');
    assert.equal(hp('Target'),700);
    e.run('ENGINE.clock+=1000;render()');
    assert.equal(hp('Target'),730);
    assert.deepEqual(['shield','ultimate-shield','super-shield'].map(capacity),[200,100,80]);
    await run('mlDealDamage(20,"Target","",{empowered:true}),mlRemoveEffect("super-shield","Target"),mlDealDamage(30,"Target","")');
    assert.equal(hp('Target'),730);
    assert.equal(capacity('shield'),176);
    await run(`
        mlRemoveEffect("vert","Target"),
        mlApplyEffect("ultimate-shield","Target","i","",{amount:100}),
        mlApplyEffect("super-shield","Target","i","",{amount:80}),
        mlApplyEffect("rouge","Target")
    `);
    e.run('ENGINE.clock+=1000;render()');
    assert.equal(hp('Target'),700);
    assert.deepEqual(['shield','ultimate-shield','super-shield'].map(capacity),[176,100,80]);
});

test('a shield clearing Negative Shield unlocks capacity without adding health',async()=>{
    const e=effectsEngine();
    await e.settle(e.run('executeBlocks(['+
        'createSprite("Target"),setSpriteVar("Target","max_health",1000),setSpriteVar("Target","health",900),'+
        'mlApplyEffect("negative-shield","Target",0,"",{amount:200})],createScriptContext())'));
    assert.equal(e.run('resolveValue(activeTeamStats("health","Target"))'),800);
    await e.settle(e.run('executeBlock(mlApplyEffect("shield","Target",5,"",{amount:300}),createScriptContext())'));
    assert.equal(e.run('resolveValue(activeTeamStats("max_health","Target"))'),1000);
    assert.equal(e.run('resolveValue(activeTeamStats("health","Target"))'),800);
});

test('Super Shield pulses and drains horizontally across the full height of the health bar',async()=>{
    const e=effectsEngine();
    const run=source=>e.settle(e.run('executeBlocks(['+source+'],createScriptContext())'));
    await run([
        'createSprite("Enemy")','setSpriteVar("Enemy","max_health",200)','setSpriteVar("Enemy","health",160)',
        'uiHealthBar("hp",0,0,100,6,getSpriteVar("Enemy","health"),200,"{value} / {max}","#97d23c","",{animate:false,border:0})',
        'mlBindEffectBar("hp","Enemy")','mlApplyEffect("shield","Enemy",0,"",{amount:40})',
        'mlApplyEffect("super-shield","Enemy",0,"",{amount:80})'
    ].join(','));
    const paint=()=>JSON.parse(e.run('JSON.stringify((()=>{render();const bar=ENGINE.sprites["ui-hp"],draws=[];'
        +'const painter={save(){},restore(){},beginPath(){},roundRect(...box){this.box=box;},fill(){},clip(){},measureText:text=>({width:text.length}),'
        +'fillRect(x,y,w,h){draws.push(["fill",this.fillStyle,x,y,w,h]);},stroke(){draws.push(["edge",this.strokeStyle,...this.box]);},fillText(){},strokeText(){}};'
        +'const {values,width,height}=bar._uiSnapshot;uiPaintBar(painter,values,width,height);'
        +'const overlay={...painter,globalAlpha:1,fillRect(){},drawImage(){},stroke(){draws.push(["glow",this.shadowBlur]);}};'
        +'bar.drawOverlay(overlay,1);return {label:values._text,draws};})())'));
    let frame=paint();
    const shieldFill=frame=>frame.draws.find(row=>row[0]==='fill'&&row[1].startsWith('rgba(255,152,62,'));
    const glow=frame=>frame.draws.find(row=>row[0]==='glow')?.[1];
    const fills=frame.draws.filter(row=>row[0]==='fill');
    const [,bright,left,top,width,height]=shieldFill(frame);
    assert.deepEqual(fills.slice(0,2).map(row=>row[1]),['#97d23c','#9cddff']);
    assert.equal(shieldFill(frame),fills[2]);
    assert.equal(width,98);
    assert.deepEqual([left,top,height],[fills[0][2],fills[0][3],fills[0][5]]);
    assert.ok(glow(frame)>0);
    assert.equal(frame.label,'200 / 200');
    e.run('ENGINE.clock+=Math.PI*360');
    const dimFrame=paint(),faint=shieldFill(dimFrame);
    assert.equal(faint[4],98);
    assert.ok(Number(faint[1].split(',').at(-1).slice(0,-1))<Number(bright.split(',').at(-1).slice(0,-1)));
    assert.ok(glow(dimFrame)<glow(frame));

    await run('mlDealDamage(40,"Enemy","","")');
    frame=paint();
    assert.equal(shieldFill(frame)[4],98);
    assert.equal(frame.label,'190 / 200');

    await run('mlDealDamage(40,"Enemy","",{empowered:true})');
    frame=paint();
    assert.deepEqual(shieldFill(frame).slice(2),[left,top,49,height]);
    assert.equal(frame.label,'190 / 200');

    await run('mlDealDamage(40,"Enemy","",{empowered:true})');
    frame=paint();
    assert.equal(shieldFill(frame),undefined);
    assert.equal(glow(frame),undefined);
    assert.ok(frame.draws.some(row=>row[1]==='#9cddff'));
    assert.equal(frame.label,'190 / 200');
    assert.equal(e.run('resolveValue(mlEffectStacks("freeze","Enemy"))'),1);
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('effect-bound health and its status icons render separately from the stage and stage color sampling',async()=>{
    const e=engine({effectHudLayer:true,fetch:async()=>({ok:true,json:async()=>effectCatalog})});
    await e.settle(e.run('executeBlocks([createSprite("Player"),spriteCostume("Player","player.png",1),'
        +'setSpriteVar("Player","max_health",100),setSpriteVar("Player","health",100),'
        +'uiHealthBar("hp",0,0,100,5,100,100),spriteCoordinateMode("ui-hp","screen"),'
        +'mlBindEffectBar("hp","Player")],createScriptContext())'));
    e.run('const stageFrames=[],hudFrames=[];'
        +'ctx.drawImage=(source,...box)=>stageFrames.push({path:source.path??null,box});'
        +'effectHudContext.drawImage=(source,...box)=>hudFrames.push({path:source.path??null,box});');
    const frame=()=>JSON.parse(e.run('JSON.stringify((()=>{stageFrames.length=hudFrames.length=0;render();'
        +'return {stage:stageFrames,hud:hudFrames,width:canvas.width,height:canvas.height,'
        +'background:ENGINE.background,view:stageVisibleArea(),bar:spriteCanvasPosition(ENGINE.sprites["ui-hp"])};})())'));
    const before=frame();
    assert.equal(before.stage.length,1);
    assert.equal(before.stage[0].path,'player.png');
    assert.equal(before.hud.length,1);
    await e.settle(e.run('executeBlocks([mlApplyEffect("shield","Player",-1),'
        +'mlApplyEffect("super-shield","Player",-1),mlApplyEffect("enlightened","Player",-1)],createScriptContext())'));
    // The first draw can use initials while icons load.
    frame();await e.flush();
    const after=frame();
    assert.deepEqual(after.stage,before.stage);
    for(const key of ['width','height','background','view','bar'])assert.deepEqual(after[key],before[key]);
    assert.deepEqual(after.hud.slice(1).map(draw=>draw.path?.split('/').at(-1)),['shield.svg','super-shield.svg','enlightened.svg']);
    e.run('resolveValue(touchingStageColor("Player","#97d23c"))');
    assert.equal(e.run('"lastDraw" in stageColorCanvas.getContext("2d")'),false);

    e.sandbox.innerWidth=480;e.sandbox.devicePixelRatio=2;
    e.run('resizeGame();render()');
    assert.equal(e.run('canvas.width'),960);
    assert.equal(e.run('effectHudCanvas.width'),960);
    assert.equal(e.run('effectHudCanvas.height'),e.run('canvas.height'));
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('the party snapshot shows baseline and live combat stats, elemental bonuses and off-field effects',async()=>{
    const e=effectsEngine();
    await useMLGameData(e);
    await e.settle(e.run('executeBlocks([loadActiveTeamStats(),setVar("P1","C2"),'
        +'mlApplyEffect("enlightened","C1",20,"C2"),mlApplyEffect("plant-tether","C1",9,"C2"),'
        +'mlApplyEffect("shadow-miasma","C2",4),mlApplyEffect("speed-up","C2",3),'
        +'mlApplyEffect("firewall","C3",-1,"C1",{stacks:2})],createScriptContext())'));
    const before=e.run('JSON.stringify(ENGINE.variables)'),clock=e.run('ENGINE.clock');
    const read=()=>JSON.parse(e.run('JSON.stringify(MLGame.ML.partyStatsSnapshot())'));
    let {state,members}=read();
    assert.equal(state,'live');
    assert.deepEqual(members.map(({id,slot})=>[id,slot]),[['c1','Main 1'],['c2','Main 2'],['c10','Main 3'],['c3','Support']]);
    const [c1,c2,,support]=members;
    assert.equal(c1.active,false);
    assert.equal(c2.active,true);
    assert.equal(c1.modified.attack,c1.base.attack*1.15);
    assert.equal(c1.modified.damage_reduction,15);
    assert.equal(c1.modified.water_resistance,75);
    assert.equal(c1.modified.fire_resistance,0);
    assert.equal(c1.modified.periodic_damage_taken,150);
    assert.equal(c2.modified.shadow_damage,25);
    assert.ok(c2.modified.speed>c2.base.speed);
    assert.equal(c2.modified.attack_speed,25);
    assert.equal(c1.current.health,c1.modified.health);
    assert.equal(c1.effects.find(effect=>effect.id==='enlightened').source,c2.name);
    assert.equal(support.modified.incoming_crit_reduction,20);
    assert.equal(support.effects[0].stacks,2);
    assert.equal(support.effects[0].seconds,null);
    assert.equal(e.run('JSON.stringify(ENGINE.variables)'),before);
    assert.equal(e.run('ENGINE.clock'),clock);
    e.run('ENGINE.clock+=1100;render()');
    assert.ok(read().members[0].effects.find(effect=>effect.id==='enlightened').seconds<19);
});

test('reaction damage inherits parent element bonuses and weaknesses while retaining its reaction identity',async()=>{
    const e=effectsEngine();
    await e.settle(e.run('mlLoadEffects()'));
    e.run(`const source=new Sprite("Source"), target=new Sprite("Target");
        Object.assign(source.variables,{attack:100,water_damage:20,wind_damage:25,fire_damage:30,dark_damage:25,glass_damage:900});
        Object.assign(target.variables,{health:10000,max_health:10000,water_resistance:25,wind_resistance:20,
            fire_resistance:-20,dark_resistance:20,lightning_resistance:100});
        Math.random=()=>.9;`);
    const hit=details=>e.run(`mlEffectDamage(target,100,source,${JSON.stringify({crit:false,...details})})`);
    assert.equal(hit({element:'glass'}),90);
    assert.equal(hit({element:'lightning'}),100);
    assert.equal(hit({element:'lightning',baseElement:'fire'}),156);
    assert.equal(hit({element:'shadow'}),100);
    assert.equal(hit({element:'dark'}),100);
    e.run('mlApplyStatus(target,"charged",-1,source,{stacks:5})');
    const before=e.run('target.variables.health');
    assert.equal(hit({element:'lightning',baseElement:'fire',aura:'water'}),156);
    assert.equal(before-e.run('target.variables.health'),156+624);
    assert.equal(e.run('mlStacks(target,"charged")'),0);
    e.run('source.variables.crit_rate=100;source.variables.crit_dmg=50;mlApplyStatus(target,"charged",-1,source,{stacks:5})');
    const beforeCrit=e.run('target.variables.health');
    assert.equal(hit({element:'lightning',baseElement:'fire',aura:'water'}),156);
    assert.equal(beforeCrit-e.run('target.variables.health'),156+936);
    assert.equal(e.run('Object.values(ENGINE.sprites).filter(s=>s.uiCombatNumber).at(-1).readVisual("crit")'),true);
});

test('the damage tester matches a JScratch block hit with scaling, defender effects, piercing and shields',async()=>{
    const attacker={attack:100,health:1000,crit_rate:50,crit_dmg:100,piercing:20};
    const target={health:1000,defense:100,water_resistance:20};
    const effects=[
        {id:'attack-up',side:'attacker',stacks:1},
        {id:'firewall',side:'target',stacks:1},
        {id:'shield',side:'target',stacks:1,options:{amount:40}}
    ];
    const hit={element:'glass'};
    const scenario={
        attacker,target,effects,hit,
        adjustments:[],scaling:[{stat:'attack',percent:200}]
    };
    const {normal,critical,critChance,average}=previewDamage(scenario,effectCatalog);
    const noPiercing=previewDamage({...scenario,hit:{...hit,usePiercing:false}},effectCatalog).normal;
    assert.equal(noPiercing.trace.effectiveDefense,100);
    assert.ok(noPiercing.dealt<normal.dealt);
    assert.equal(normal.baseDamage,230);
    assert.equal(normal.trace.effectiveDefense,90);
    assert.equal(normal.trace.defenseIgnored,.1);
    assert.equal(normal.trace.shieldAbsorbed,40);
    assert.equal(normal.trace.baseElement,'water');
    assert.equal(critChance,.4);
    assert.ok(Math.abs(average-(normal.dealt*.6+critical.dealt*.4))<1e-8);

    const e=effectsEngine();
    const attackerVars=JSON.stringify({...attacker,max_health:attacker.health});
    const targetVars=JSON.stringify({...target,max_health:target.health});
    const prepare=`Object.assign(ENGINE.sprites.Attacker.variables,${attackerVars});
        Object.assign(ENGINE.sprites.Opponent.variables,${targetVars});`;
    await e.settle(e.run('executeBlocks([createSprite("Attacker"),createSprite("Opponent")],createScriptContext())'));
    for(const [crit,expected] of [[false,normal],[true,critical]]){
        e.run(`mlEffectTargets.clear();${prepare}`);
        await e.settle(e.run(`executeBlocks([
            mlApplyEffect("attack-up","Attacker",0,"Attacker"),
            mlApplyEffect("firewall","Opponent",0,"Attacker"),
            mlApplyEffect("shield","Opponent",0,"Attacker",{amount:40}),
            mlDealDamage(mult(mlEffectiveStat("attack","Attacker"),2),"Opponent","Attacker",${JSON.stringify({...hit,crit})})
        ],createScriptContext())`));
        assert.equal(e.run('ENGINE.sprites.Opponent.variables.health'),expected.remaining);
    }
});

test('catalog crit modifiers control the roll threshold, hit damage, and tester average',async()=>{
    const attacker={attack:100,crit_rate:45,crit_dmg:50};
    const target={health:1000,defense:100};
    const effects=[
        {id:'tactical-insight',side:'attacker',stacks:1},{id:'miss',side:'attacker',stacks:1},
        {id:'firewall',side:'target',stacks:1}
    ];
    const scenario={attacker,target,effects,hit:{},adjustments:[],scaling:[{stat:'attack',percent:100}]};
    const {normal,critical,critChance,average}=previewDamage(scenario,effectCatalog);
    assert.equal(critChance,.45);
    assert.equal(normal.dealt,50);
    assert.equal(critical.dealt,105);
    assert.ok(Math.abs(average-74.75)<1e-8);
    const dazed=previewDamage({...scenario,effects:[...effects,{id:'dazed',side:'target',stacks:1}]},effectCatalog);
    assert.equal(dazed.critChance,1);
    assert.equal(dazed.normal.dealt,50);
    assert.equal(dazed.average,105);
    const indirect=previewDamage({...scenario,hit:{indirect:true}},effectCatalog);
    assert.equal(indirect.critChance,0);
    assert.equal(indirect.critical.dealt,100);

    const e=effectsEngine();
    await e.settle(e.run(`executeBlocks([
        createSprite("Attacker"),setSpriteVar("Attacker","attack",100),
        setSpriteVar("Attacker","crit_rate",45),setSpriteVar("Attacker","crit_dmg",50),
        createSprite("Enemy"),setSpriteVar("Enemy","health",1000),setSpriteVar("Enemy","max_health",1000),
        setSpriteVar("Enemy","defense",100),
        mlApplyEffect("tactical-insight","Attacker"),mlApplyEffect("miss","Attacker"),mlApplyEffect("firewall","Enemy")
    ],createScriptContext())`));
    const hit=roll=>e.settle(e.run(`Math.random=()=>${roll};executeBlock(
        mlDealScaledDamage("Enemy","Attacker",100,"attack","fire","basic"),createScriptContext())`));
    await hit(.44);await hit(.45);
    assert.equal(e.run('ENGINE.sprites.Enemy.variables.health'),845);
    assert.deepEqual(JSON.parse(e.run('JSON.stringify(Object.values(ENGINE.sprites).filter(s=>s.uiCombatNumber).map(s=>[s.text,s.readVisual("crit")]))')),
        [['105',true],['50',false]]);
});

test('catalog damage reduction changes the same incoming hit for shields and health in the tester and JScratch',async()=>{
    const attacker={attack:1000,health:1000};
    const target={health:5000,defense:1000};
    const hit={crit:false},scaling=[{stat:'attack',percent:200}];
    const scenario={attacker,target,hit,adjustments:[],scaling};
    const config=(id,shield=0)=>[
        {id,side:'target',stacks:1},
        ...(shield?[{id:'shield',side:'target',stacks:1,options:{amount:shield}}]:[])
    ];
    const sample=(id,shield,catalog=effectCatalog)=>previewDamage({...scenario,effects:config(id,shield)},catalog).normal;
    const unshielded=sample('valiant',0);
    const partial=sample('valiant',400);
    const protectedHit=sample('valiant',800);
    assert.equal(unshielded.trace.afterDefense,1000);
    assert.equal(unshielded.trace.damageReduction,30);
    assert.equal(unshielded.dealt,700);
    assert.equal(partial.trace.beforeShields,700);
    assert.equal(partial.trace.shieldAbsorbed,400);
    assert.equal(partial.dealt,300);
    assert.equal(protectedHit.trace.shieldAbsorbed,700);
    assert.equal(protectedHit.dealt,0);
    assert.equal(sample('invention',0).dealt,1000);
    assert.equal(sample('invention',800).trace.shieldAbsorbed,700);

    const changed=structuredClone(effectCatalog);
    changed.valiant.stat_modifiers.find(mod=>mod.stat==='damage_reduction').value=40;
    const preview=sample('valiant',800,changed);
    assert.equal(preview.trace.beforeShields,600);

    const e=effectsEngine(changed);
    await e.settle(e.run(`executeBlocks([
        createSprite("Attacker"),setSpriteVar("Attacker","attack",1000),
        createSprite("Enemy"),setSpriteVar("Enemy","health",5000),setSpriteVar("Enemy","max_health",5000),
        setSpriteVar("Enemy","defense",1000),mlApplyEffect("valiant","Enemy",5),
        mlApplyEffect("shield","Enemy",5,"Attacker",{amount:800}),
        mlDealScaledDamage("Enemy","Attacker",200,"attack","physical","any",{crit:false})
    ],createScriptContext())`));
    assert.equal(e.run('ENGINE.sprites.Enemy.variables.health'),preview.remaining);
    assert.equal(e.run('mlEffectEntry(ENGINE.sprites.Enemy,"shield").capacity'),800-preview.trace.shieldAbsorbed);
    assert.equal(e.run('Object.values(ENGINE.sprites).find(s=>s.uiCombatNumber).text'),'600');
});

test('direct hits use the attack-to-defense ratio and each piercing point ignores half a percent of defense',()=>{
    const scenario={
        attacker:{attack:1000,defense:500,mana:300,health:2000,crit_dmg:50},
        target:{health:1000000,defense:2000},effects:[],adjustments:[],
        scaling:[{stat:'attack',percent:100}],hit:{}
    };
    const {normal,critical}=previewDamage(scenario,effectCatalog);
    assert.ok(Math.abs(normal.dealt-1000/3)<1e-7);
    assert.equal(normal.trace.defenseFactor,1/3);
    assert.equal(critical.dealt,500);
    assert.deepEqual(normal.power,{base:2330,total:2330});
    const pierced=previewDamage({...scenario,attacker:{...scenario.attacker,piercing:50}},effectCatalog).normal;
    assert.equal(pierced.trace.effectiveDefense,1500);
    assert.equal(pierced.dealt,400);
    const zeroDefense=previewDamage({...scenario,attacker:{...scenario.attacker,piercing:200}},effectCatalog).normal;
    assert.equal(zeroDefense.trace.effectiveDefense,0);
    assert.equal(zeroDefense.dealt,1000);
    const overpierced=previewDamage({...scenario,attacker:{...scenario.attacker,piercing:250}},effectCatalog).normal;
    assert.equal(overpierced.trace.defenseIgnored,1.25);
    assert.equal(overpierced.trace.effectiveDefense,-500);
    assert.equal(overpierced.dealt,2000);
    const limited=previewDamage({...scenario,attacker:{...scenario.attacker,piercing:350}},effectCatalog).normal;
    assert.equal(limited.trace.effectiveDefense,-1500);
    assert.equal(limited.trace.defenseLimit,true);
    assert.equal(limited.dealt,100000);
    const buffed=previewDamage({...scenario,effects:[{id:'attack-up',side:'attacker',stacks:1}]},effectCatalog).normal;
    assert.deepEqual(buffed.power,{base:2330,total:2510});
});

test('combat blocks: hitboxes hit only what they touch, once each, and only the chosen side',async()=>{
    const e=engine();
    e.run(`for(const [name,x,y,team] of [["Hero",0,0,"player"],["Slash",0,0,""],["Near",30,0,"enemy"],["Far",300,0,"enemy"],["Friend",0,30,"player"]]){
        const s=new Sprite(name);s.image={naturalWidth:10,naturalHeight:10};s.loaded=true;s.width=s.height=20;s.x=x;s.y=y;
        if(team)s.variables.Team=team;ENGINE.sprites[name]=s;
    }
    ENGINE.sprites.Hero.variables.Facing="right";ENGINE.spriteOrderDirty=true;`);
    assert.equal(e.run('resolveValue(nearestTarget("enemies","Hero",100))'),'Near');
    assert.equal(e.run('resolveValue(nearestTarget("enemies","Hero",10))'),'');
    assert.equal(e.run('resolveValue(targetsInRange("enemies","Hero",400))'),2);
    assert.equal(e.run('resolveValue(facingAngle("Hero"))'),0);
    // A slash placed 30 in front of the hero lands on "Near" only, and only once until its hits are cleared.
    await e.settle(e.run(`executeBlocks([
        placeInFront("Slash","Hero",30,0),
        forEachHit("Slash","enemies",true,changeVarBy("hits",1),setVar("last",hitTarget())),
        forEachHit("Slash","enemies",true,changeVarBy("hits",1)),
    ],createScriptContext())`));
    assert.equal(e.run('ENGINE.sprites.Slash.x'),30);assert.equal(e.run('ENGINE.variables.hits'),1);assert.equal(e.run('ENGINE.variables.last'),'Near');
    await e.settle(e.run(`executeBlocks([clearHits("Slash"),forEachHit("Slash","enemies",true,changeVarBy("hits",1))],createScriptContext())`));
    assert.equal(e.run('ENGINE.variables.hits'),2);
    // Facing up puts it above the hero, where only the friendly sprite stands; "enemies" ignores it, "players" does not.
    e.run('ENGINE.sprites.Hero.variables.Facing="up"');
    await e.settle(e.run(`executeBlocks([placeInFront("Slash","Hero",30,0),forEachHit("Slash","enemies",false,changeVarBy("hits",1)),forEachHit("Slash","players",false,changeVarBy("friendly",1))],createScriptContext())`));
    assert.equal(e.run('ENGINE.sprites.Slash.y'),30);assert.equal(e.run('ENGINE.sprites.Slash.rotation'),270);
    assert.equal(e.run('ENGINE.variables.hits'),2);assert.equal(e.run('ENGINE.variables.friendly'),1);
    // A projectile aims at its target and travels forward; a defeated target (HP 0) is no longer hit.
    await e.settle(e.run(`executeBlocks([moveTo("Slash",0,0),pointTowards("Slash","Far"),moveSteps("Slash",290),forEachHit("Slash","enemies",false,changeVarBy("far",1))],createScriptContext())`));
    assert.equal(Math.round(e.run('ENGINE.sprites.Slash.x')),290);assert.equal(e.run('ENGINE.variables.far'),1);
    e.run('ENGINE.sprites.Far.variables.HP=0');
    await e.settle(e.run(`executeBlock(forEachHit("Slash","enemies",false,changeVarBy("far",1)),createScriptContext())`));
    assert.equal(e.run('ENGINE.variables.far'),1);
    // Frame animations step through numbered costumes and report when they finish.
    await e.settle(e.run(`executeBlock(playFrames("Hero","images/world/avery/fx/swing_{n}.png",3,30,"once"),createScriptContext())`));
    assert.equal(e.run('resolveValue(animationPlaying("Hero"))'),true);
    assert.match(e.run('ENGINE.sprites.Hero.costume'),/swing_1\.png$/);
    for(let i=0;i<12;i++)await e.tick(20);
    assert.equal(e.run('resolveValue(animationPlaying("Hero"))'),false);
    assert.match(e.run('ENGINE.sprites.Hero.costume'),/swing_3\.png$/);
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('animation speeds: frame fps reads a variable live, and a sprite multiplier scales frames and GIF time',async()=>{
    const e=engine();
    e.run(`const hero=new Sprite('Hero');hero.image={naturalWidth:10,naturalHeight:10};hero.loaded=true;ENGINE.sprites.Hero=hero;ENGINE.variables["Hero FPS"]=10;`);
    assert.equal(e.run('resolveValue(animationSpeed("Hero"))'),1);
    await e.settle(e.run(`executeBlock(playFrames("Hero","images/world/avery/idle_down_{n}.png",6,getVar("Hero FPS"),"loop"),createScriptContext())`));
    for(let i=0;i<3;i++)await e.tick(100); // about 3 frames at 10 fps
    const frame=()=>Number(/idle_down_(\d)\.png$/.exec(e.run('ENGINE.sprites.Hero.costume'))[1]);
    const moving=frame();assert.ok(moving>1);
    await e.settle(e.run(`executeBlock(setAnimationSpeed("Hero",0),createScriptContext())`));
    for(let i=0;i<5;i++)await e.tick(100);
    assert.equal(frame(),moving,'speed 0 freezes the frames');
    await e.settle(e.run(`executeBlock(setAnimationSpeed("Hero",1),createScriptContext())`));
    e.run('ENGINE.variables["Hero FPS"]=0');const held=frame();
    for(let i=0;i<5;i++)await e.tick(100);
    assert.equal(frame(),held,'an fps variable of 0 holds the frame while it plays');
    // GIF costumes: the sprite's own clock runs at its multiplier.
    e.run('hero.animationSpeed=2;spriteAnimationClock(hero)');const start=e.run('spriteAnimationClock(hero)'),global=e.run('ENGINE.animationClock');
    await e.tick(100);
    assert.equal(e.run('spriteAnimationClock(hero)')-start,2*(e.run('ENGINE.animationClock')-global));
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('360° aim: angle to a point, the touch stick angle, and effects placed along any Facing angle',async()=>{
    const e=engine();
    e.run(`for(const name of ["Hero","Beam"]){const s=new Sprite(name);s.image={naturalWidth:10,naturalHeight:10};s.loaded=true;s.width=s.height=20;ENGINE.sprites[name]=s;}`);
    assert.equal(e.run('resolveValue(angleToPoint("Hero",50,0))'),0);
    assert.equal(e.run('resolveValue(angleToPoint("Hero",0,-50))'),90);
    assert.equal(e.run('resolveValue(angleToPoint("Hero",-50,50))'),225);
    e.run('TOUCH_CONTROLS.pointerId=1;setTouchDirection(0,-1)');
    assert.equal(e.run('resolveValue(joystickActive())'),true);assert.equal(e.run('resolveValue(joystickAngle())'),270);
    e.run('setTouchDirection(.1,.1)');assert.equal(e.run('resolveValue(joystickActive())'),false,'dead zone');
    e.run('releaseTouchPad()');assert.equal(e.run('resolveValue(joystickActive())'),false);
    e.run('ENGINE.sprites.Hero.variables.Facing=45');
    await e.settle(e.run('executeBlock(placeInFront("Beam","Hero",100,0),createScriptContext())'));
    assert.ok(Math.abs(e.run('ENGINE.sprites.Beam.x')-70.71)<.01);assert.ok(Math.abs(e.run('ENGINE.sprites.Beam.y')+70.71)<.01);
    assert.equal(e.run('ENGINE.sprites.Beam.rotation'),45);
    assert.equal(e.run('resolveValue(mouseOnStage())'),false,'no pointer has moved yet');
    assert.equal(e.run('ENGINE.errors.length'),0);
});

test('World player body, dash glide, sprint stamina and basic stages at a steady rhythm',async()=>{
    const e=effectsEngine();
    await useMLGameData(e);
    for(const file of PROGRAM_FILES)e.run(fs.readFileSync(new URL('../JScratch/program/'+file,import.meta.url),'utf8'));
    e.run('ENGINE.functions=new Map(ENGINE.program.filter(b=>b.type==="defineFunction").map(b=>[b.name,b]));broadcastMessage("World")');
    await e.flush();for(let i=0;i<20;i++)await e.tick(100);
    // Shadow and hitbox follow the player; enemies target the hitbox, not the animated body.
    const near=(a,b)=>Math.abs(a-b)<1e-6;
    assert.ok(near(e.run('ENGINE.sprites["Player Shadow"].x'),e.run('ENGINE.sprites.Player.x')));
    assert.ok(e.run('ENGINE.sprites["Player Shadow"].y<ENGINE.sprites.Player.y'));
    assert.equal(e.run('ENGINE.sprites["Player Hitbox"].variables.Actor'),'C1');
    assert.deepEqual(JSON.parse(e.run('JSON.stringify(combatCandidates("players").map(s=>s.name))')),['Player Hitbox']);
    // At 100% attack speed basic attacks swing every 0.4 s and go through stages 1, 2, 3, 1.
    assert.equal(e.run('ENGINE.variables["Basic: Interval"]'),.4);
    const stages=[];
    for(let i=0;i<4;i++){
        e.run('executeBlock(callFunction("Game: Basic Attack"),createScriptContext())');await e.tick();
        stages.push(e.run('ENGINE.variables["Basic: Stage"]'));
        for(let k=0;k<5;k++)await e.tick(100);
    }
    assert.deepEqual(stages,[1,2,3,1]);
    // Dash glides about 110 units the way the player faces and costs 20 stamina.
    for(let i=0;i<20;i++)await e.tick(100);
    e.run('ENGINE.sprites.Player.x=0;ENGINE.sprites.Player.y=-200;ENGINE.sprites.Player.variables.Facing=0;ENGINE.variables["Enemy: Dummies Fight Back"]=false');
    const stamina=()=>e.run('ENGINE.variables["C1 stamina"]');const before=stamina();
    e.run('executeBlock(callFunction("Player: Dash"),createScriptContext())');
    await e.tick(16);assert.equal(e.run('ENGINE.sprites.Player.variables.Dashing'),true);
    for(let i=0;i<20;i++)await e.tick(16);
    assert.equal(e.run('ENGINE.sprites.Player.variables.Dashing'),false);
    // 110 units of glide, then a short momentum slide as the player brakes.
    const landed=e.run('ENGINE.sprites.Player.x');assert.ok(landed>=110&&landed<125,String(landed));
    assert.ok(Math.abs(stamina()-(before-20))<1,String(stamina()));
    // Holding Shift while moving after a dash sprints at +25% and spends 15 stamina per second.
    e.run('SENSING.keys={d:true}');e.run('executeBlock(callFunction("Player: Dash"),createScriptContext())');
    for(let i=0;i<40;i++)await e.tick(25);
    assert.equal(e.run('ENGINE.sprites.Player.variables.Sprinting'),true);
    assert.equal(e.run('ENGINE.sprites.Player.variables["Speed Boost"]'),1.25);
    const sprinting=stamina();for(let i=0;i<40;i++)await e.tick(25);
    assert.ok(Math.abs(sprinting-stamina()-15)<1.5,String(sprinting-stamina()));
    // Turning keeps the sprint; only letting go of movement ends it (after a short grace).
    e.run('SENSING.keys={w:true}');for(let i=0;i<10;i++)await e.tick(25);
    assert.equal(e.run('ENGINE.sprites.Player.variables.Sprinting'),true);
    e.run('SENSING.keys={}');await e.tick(25);
    assert.equal(e.run('ENGINE.sprites.Player.variables.Sprinting'),true,'grace period');
    for(let i=0;i<10;i++)await e.tick(25);
    assert.equal(e.run('ENGINE.sprites.Player.variables.Sprinting'),false);
    // Desktop layout: one row (right to left Basic, Special 2, Special 1, Ultimate), Technical and Dash above Basic,
    // no page button, and a key hint under each button.
    const ui=name=>e.run(`(()=>{const s=ENGINE.sprites["${name}"];return {x:s.x,y:s.y,visible:s.visible,text:s._uiSnapshot?.values?.text};})()`);
    const [basic,s2,s1,ult,tech,dash]=['basic','special2','special1','ultimate','technical','dash'].map(id=>ui('ui-skill-'+id));
    assert.ok(basic.x<s2.x&&s2.x<s1.x&&s1.x<ult.x);assert.ok([s2,s1,ult].every(b=>b.visible));
    // Key hints share one line; each button sits just above its hint.
    const keys=['basic','special2','special1','ultimate'].map(id=>ui('ui-key-'+id));
    assert.ok(keys.every(k=>k.y===keys[0].y));assert.equal(ui('ui-key-technical').y,ui('ui-key-dash').y);
    assert.ok(tech.y>basic.y&&dash.y>basic.y&&tech.visible);assert.equal(ui('ui-skill-page').visible,false);
    // At a wide desktop width, a different pixel scale leaves button sizes and keyboard hints intact.
    assert.equal(e.run('ENGINE.variables.Device'),'desktop');assert.equal(e.run('ENGINE.variables["HUD: Scale"]'),1);
    assert.equal(e.run('TOUCH_CONTROLS.mode'),'off');
    e.run('ENGINE.displayScale=.6;executeBlock(callFunction("Game: Layout HUD"),createScriptContext())');await e.tick();
    assert.equal(e.run('ENGINE.variables["HUD: Scale"]'),1);assert.deepEqual(ui('ui-skill-basic'),basic);
    assert.deepEqual(['basic','special1','special2','ultimate','technical','dash'].map(id=>ui('ui-key-'+id).text),['Space','E','Q','R','F','Shift']);
    assert.ok(ui('ui-key-special1').y<s1.y&&ui('ui-key-special1').x===s1.x&&ui('ui-key-special1').visible);
    // Stamina refills by the stamina regen stat after the pause.
    const rested=stamina();for(let i=0;i<30;i++)await e.tick(100);
    assert.ok(stamina()>rested);
    assert.deepEqual(Array.from(e.run('ENGINE.errors'),error=>error.message),[]);
});

test('Kaden and Kiara skills only land through their effects, and pillars, beams and pulses spawn where expected',async()=>{
    const e=effectsEngine();
    await useMLGameData(e);
    for(const file of PROGRAM_FILES)e.run(fs.readFileSync(new URL('../JScratch/program/'+file,import.meta.url),'utf8'));
    e.run('ENGINE.functions=new Map(ENGINE.program.filter(b=>b.type==="defineFunction").map(b=>[b.name,b]));Math.random=()=>.99;broadcastMessage("World")');
    await e.flush();for(let i=0;i<20;i++)await e.tick(100);
    e.run('ENGINE.variables["Enemy: Dummies Fight Back"]=false');
    // Training Dummy 2 (at -170, 30) has no shield, so its health shows every hit.
    const hp=()=>e.run('resolveValue(mlEnemyInfo("Training Dummy 2","current.health"))');
    const cast=async(character,slot,ticks=8)=>{
        await e.settle(e.run(`executeBlock(callFunction("Game: Switch Party Character","${character}"),createScriptContext())`));
        e.run(`executeBlock(callFunction("Skills: Cast","${character}","${slot}"),createScriptContext())`);
        for(let i=0;i<ticks;i++)await e.tick(50);
    };
    const clones=script=>e.run(`ENGINE.clones.filter(c=>c.cloneName==="Skill Effect"&&c.variables.Script==="${script}"&&!c.deleted).length`);
    // Out of reach: no damage.
    e.run('ENGINE.sprites.Player.x=-170;ENGINE.sprites.Player.y=-230;ENGINE.sprites.Player.variables.Facing="up"');
    let before=hp();await cast('C2','basic');assert.equal(hp(),before);
    for(let i=0;i<20;i++)await e.tick(100);
    // Next to the dummy, facing it: Kaden's ice spikes and Kiara's claws land.
    e.run('ENGINE.sprites.Player.x=-170;ENGINE.sprites.Player.y=-20;ENGINE.sprites.Player.variables.Facing="up"');
    before=hp();await cast('C2','basic');assert.ok(hp()<before,'ice spikes');
    for(let i=0;i<20;i++)await e.tick(100);
    e.run('ENGINE.sprites.Player.x=-170;ENGINE.sprites.Player.y=-20;ENGINE.sprites.Player.variables.Facing="up"');
    before=hp();await cast('C10','basic');assert.ok(hp()<before,'claws');
    // Kaden's pillars: one clone per hit around him; his ultimate fires two beams (forward and back).
    e.run('ENGINE.variables["C2 mana"]=9999;ENGINE.variables["C2 energy"]=100');
    await cast('C2','special1',12);assert.equal(clones('Kaden: Ice Pillar'),4);
    await cast('C2','ultimate',4);assert.equal(clones('Kaden: Ice Beam'),2);
    assert.equal(clones('Kaden: Ice Pillar'),4,'new beam clones leave pillars running');
    assert.deepEqual(Array.from(e.run('ENGINE.clones.filter(c=>c.variables.Script==="Kaden: Ice Beam").map(c=>c.variables.Variant)')),[1,-1]);
    assert.equal(e.run('ENGINE.sprites["Skill Effect"].variables.Script'),undefined,'the shared source keeps no cast state');
    // Kiara's pulse implodes around her and hits the dummy beside her.
    for(let i=0;i<40;i++)await e.tick(100);
    e.run('ENGINE.variables["C10 energy"]=100;ENGINE.sprites.Player.x=-170;ENGINE.sprites.Player.y=-20');
    before=hp();await cast('C10','ultimate',12);assert.ok(hp()<before,'volt pulse');
    assert.deepEqual(Array.from(e.run('ENGINE.errors'),error=>error.message),[]);
});

test('a skill can use the shared projectile and field commands with cast stats and no bespoke hitbox script',async()=>{
    const e=effectsEngine();
    await useMLGameData(e);
    for(const file of PROGRAM_FILES)e.run(fs.readFileSync(new URL('../JScratch/program/'+file,import.meta.url),'utf8'));
    e.run('ENGINE.functions=new Map(ENGINE.program.filter(b=>b.type==="defineFunction").map(b=>[b.name,b]));Math.random=()=>.99;broadcastMessage("World")');
    for(let i=0;i<20;i++)await e.tick();
    e.run('ENGINE.variables["Enemy: Dummies Fight Back"]=false;ENGINE.sprites.Player.x=-170;ENGINE.sprites.Player.y=-100;ENGINE.sprites.Player.variables.Facing="up"');
    const hp=()=>e.run('resolveValue(mlEnemyInfo("Training Dummy 2","current.health"))');
    const cast=recipe=>e.settle(e.run(`executeBlocks([mlUseSkill("C1","basic",1),${recipe}],createScriptContext())`));
    let before=hp();
    await cast('mlCastPattern("projectile","images/world/kaden/fx/ice_dagger_{n}.png",2,14,.3,"value1",{speed:420,range:25})');
    for(let i=0;i<12;i++)await e.tick(50);
    assert.equal(hp(),before,'a shorter projectile expires before reaching the enemy');
    await cast('mlCastPattern("projectile","images/world/kaden/fx/ice_dagger_{n}.png",2,14,.3,"value1",{speed:420,range:220})');
    for(let i=0;i<12;i++)await e.tick(50);
    assert.ok(hp()<before,'the longer projectile hits through collision');

    e.run('ENGINE.sprites.Player.y=30');
    before=hp();
    await cast('mlCastPattern("field","images/world/kaden/fx/ice_ring_{n}.png",4,14,1.2,"value1",{interval:.25,duration:.6,effect:"blind"})');
    for(let i=0;i<3;i++)await e.tick(50);
    const afterFirst=hp();
    assert.ok(afterFirst<before);
    assert.equal(e.run('resolveValue(mlEffectStacks("blind","Training Dummy 2"))'),1);
    await e.tick(50);
    assert.equal(hp(),afterFirst,'overlap does not hit again before the next field pulse');
    for(let i=0;i<6;i++)await e.tick(50);
    assert.ok(hp()<afterFirst,'the next pulse can hit the same enemy again');
    assert.deepEqual(Array.from(e.run('ENGINE.errors'),error=>error.message),[]);
});

test('preload images loads paths, lists and frame paths once, reports progress and keeps them cached',async()=>{
    const e=engine();
    e.run('ENGINE.lists.Extra=["images/extra.png","images/a_1.png"]');
    await e.settle(e.run(`executeBlock(preloadImages(["images/single.png",framePaths("images/a_{n}.png",3),"Extra"],"Progress"),createScriptContext())`));
    assert.equal(e.run('ENGINE.variables.Progress'),1);
    assert.deepEqual(JSON.parse(e.run('JSON.stringify([...pinnedImageAssets].sort())')),['images/a_1.png','images/a_2.png','images/a_3.png','images/extra.png','images/single.png']);
    // Pinned images survive cache pressure.
    e.run('for(let i=0;i<200;i++)loadImageAsset("images/filler_"+i+".png")');
    assert.equal(e.run('imageAssets.has("images/a_2.png")'),true);
    assert.deepEqual(JSON.parse(e.run('JSON.stringify(resolveValue(framePaths("x_{n}.png",2)))')),['x_1.png','x_2.png']);
});
