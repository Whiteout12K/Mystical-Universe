/* Runtime state for the editable skill scripts under program/. */
const mlSkillTimers=new Map(),mlSkillCombos=new Map(),mlSkillModes=new Map();
let mlSkillLibrary,mlSkillLoading;

async function mlLoadSkillCatalog(_b,c){
    if(!mlSkillLibrary){
        mlSkillLoading??=(async()=>{
            const [library,values,sources]=await Promise.all([
                mlGameLibrary(),import("/data/playable-skills.mjs"),import("/assets/js/character-skill-sources.js")
            ]);
            const roster=library.dbs.character;
            const ids=[...new Set(mlActiveTeam().main.filter(Boolean).flatMap(id=>sources.skillSourceIds(roster,mlCharacterKey(id))))];
            const records=Object.fromEntries(await Promise.all(ids.map(async id=>{
                const response=await fetch(sources.skillSourcePath(roster,id),{cache:"no-cache"});
                if(response.status===404)return [id,{}];
                if(!response.ok)throw new Error("Cannot load skills for "+id);
                return [id,await response.json()];
            })));
            const kits=Object.fromEntries(ids.map(id=>[id,sources.mergeSkillSources(roster,records,id)]));
            return {roster,kits,values};
        })().catch(error=>{mlSkillLoading=null;throw error;});
        const library=await mlSkillLoading;
        if(contextActive(c))mlSkillLibrary=library;
    }
    if(!contextActive(c))return;
    for(const id of mlActiveTeam().main.filter(Boolean)){
        const key=mlCharacterKey(id),label=mlLabel(key);
        if(mlCombatStat(key,"energy")<=0)ENGINE.variables[label+" max_energy"]=100;
        ENGINE.variables[label+" energy"]??=0;
    }
}
function mlSkillSelection(character,slot){
    const spec=mlSkillLibrary?.values.playableSkillSlots[slot];
    if(!mlSkillLibrary||!character||!spec)return null;
    const key=mlCharacterKey(character),[group,index,fallback]=spec;
    const kit=mlSkillLibrary.kits[key]??{},saved=PLAYER.data?.character_builds?.[key]?.loadout?.[group]?.[index];
    const savedRecord=kit[saved];
    const runnable=mlSkillScripts.has(mlLabel(key)+" "+saved)||ENGINE.functions?.has("Skills: "+mlLabel(key)+" "+saved)||savedRecord?.dynamic_values?.value1?.type==="damage";
    const id=savedRecord?.combat&&runnable?saved:fallback,record=kit[id];
    if(!record?.combat)return null;
    const level=mlSkillLibrary.values.skillLevel(PLAYER.data,key,id,record);
    const owner=record.skill_source?.skills_path??mlSkillLibrary.roster[key]?.skills_path;
    const localId=record.skill_source?.skill_id??id;
    return {key,id,record,level,icon:owner?owner+"/skill_b/"+localId.toLowerCase()+".svg":"",slot};
}
function mlSkillCooldown(skill){
    const {key,id,record}=skill,cooldown=record.combat.cooldown??0;
    const duration=cooldown*(skill.slot.startsWith("special")?Math.max(0,1-mlCombatStat(key,"cooldown_red")/100):1);
    const ref=key+":"+id,readyAt=(mlSkillTimers.get(ref)??[]).filter(time=>time>ENGINE.clock);
    const charges=record.combat.charges??1;
    return {ref,duration,readyAt,left:readyAt.length>=charges?Math.max(0,(readyAt[0]-ENGINE.clock)/1000):0};
}
function mlSkillCost(skill){
    const {key,slot,record}=skill;
    const removingPortals=slot==="technical"&&mlSkillModes.get(key)?.portals?.length===2;
    return {mana:record.combat.mana??0,energy:removingPortals?0:record.combat.energy??0};
}
function mlCanUseSkill(skill,timer,cost){
    const {key,slot}=skill,{mana,energy}=cost;
    if(timer.left>0||mlEffectResource(key,"health")<=0||!mlActionValue(key,"can_attack"))return false;
    if(slot.startsWith("special")&&!mlActionValue(key,"can_special"))return false;
    if(slot==="ultimate"&&!mlActionValue(key,"can_ultimate"))return false;
    if(mana>0&&(!mlActionValue(key,"can_spend_mana")||
        !mlStacks(key,"angels-enlightened")&&mlEffectResource(key,"mana")<mana))return false;
    return mlEffectResource(key,"energy")>=energy;
}
function mlSkillRead(b,c){
    const skill=mlSkillSelection(resolveValue(b.character,c),resolveValue(b.slot,c));
    const field=resolveValue(b.field,c);
    if(field==="ready")return !!skill&&mlCanUseSkill(skill,mlSkillCooldown(skill),mlSkillCost(skill));
    if(!skill)return "";
    if(field==="cooldown")return mlSkillCooldown(skill).left;
    if(field==="cooldownMax")return mlSkillCooldown(skill).duration;
    if(field==="elements")return skill.record.combat.elements;
    if(field==="energy")return skill.record.combat.energy??0;
    if(field==="stamina")return skill.record.combat.stamina??0;
    if(field==="combo")return skill.record.combat.combo??1;
    return skill[field]??"";
}
function mlSkillTarget(){
    const player=getContextSprite("Player",null,false);
    return [...mlEnemies.keys()].filter(mlEnemyAlive)
        .sort((a,b)=>mlEffectDistance(player,a)-mlEffectDistance(player,b))[0];
}
function mlUseWorldSkill(b,c){
    c.mlSkillCast=null;
    const actor=mlEffectTarget(b.character,c),slot=resolveValue(b.slot,c);
    if(typeof actor!=="string")return;
    const skill=mlSkillSelection(actor,slot);
    if(!skill)return;
    const {record,id,level}=skill,config=record.combat,timer=mlSkillCooldown(skill);
    const cost=mlSkillCost(skill);
    if(!mlCanUseSkill(skill,timer,cost))return;
    // Basic attacks swing even with no enemy around: the skill script's hitboxes decide what gets hit.
    const enemy=mlSkillTarget(),mode=mlSkillModes.get(actor);
    mlChangeEffectResource(actor,"mana",-cost.mana,"cost");
    mlChangeEffectResource(actor,"energy",-cost.energy,"cost");
    if(timer.duration>0){
        const previous=timer.readyAt.at(-1)??ENGINE.clock;
        mlSkillTimers.set(timer.ref,[...timer.readyAt,previous+timer.duration*1000]);
    }
    let stage=1;
    // A stage given by the program (World's "Basic Stage") sets the combo step; otherwise the engine counts it.
    const wanted=b.stage===undefined?NaN:Math.floor(Number(resolveValue(b.stage,c)));
    if(config.combo&&wanted>=1)stage=(wanted-1)%config.combo+1;
    else if(config.combo){
        const previous=mlSkillCombos.get(timer.ref);
        if(previous&&previous.expires>ENGINE.clock)stage=previous.stage%config.combo+1;
        stage=mlActionValue(actor,"basic_stage")||stage;
        mlSkillCombos.set(timer.ref,{stage,expires:ENGINE.clock+1800});
    }
    let elements=config.elements??[];
    if(mlStacks(actor,"aqua-form")&&slot!=="technical")elements=["water",...elements.slice(1)];
    if(actor==="c2"&&slot.startsWith("special")&&mlStacks(actor,"shadow-miasma"))elements=[...elements,"shadow"];
    if(actor==="c10"&&slot==="basic"&&mode?.power>0)elements=["wind"];
    const baseElement=elements[0]??"physical";
    const lightning=mlSkillModes.get("c10")?.lightning&&(baseElement==="wind"&&actor==="c10"&&(slot!=="basic"||mode?.power>0));
    if(lightning)elements=["lightning",...elements.slice(1)];
    const player=getContextSprite("Player",c,false);
    c.mlSkillCast={defined:mlSkillScripts.has(mlLabel(actor)+" "+id),scripted:ENGINE.functions?.has("Skills: "+mlLabel(actor)+" "+id)??false,power:mode?.power??0,actor:mlLabel(actor),target:enemy?mlEnemySpriteName(enemy):"",stage,slot,id,record,level,
        originX:player?.x??0,originY:player?.y??0,originFacing:spriteFacingAngle(player),
        element:elements[0]??"physical",baseElement,secondary:elements.slice(1),config,
        // Energy a landed basic/special hit grants. Scripts give it with "change ML resource" when a hit connects.
        hitEnergy:slot==="basic"||slot.startsWith("special")?(slot==="basic"?8:15)*(1+mlCombatStat(actor,"gauge_gain")/100):0};
}
function mlReadSkillCast(b,c){
    const cast=c?.mlSkillCast,field=String(resolveValue(b.field,c));
    if(!cast)return "";
    if(field==="specialType")return cast.slot.startsWith("special")?"special":cast.slot;
    if(field==="damageValue")return cast.record.dynamic_values?.value1?.type==="damage"?mlSkillLibrary.values.skillValue(cast.record,"value1",cast.level):0;
    if(field==="powerShockwave"){
        const record=mlSkillLibrary.kits.c10.S1;
        const level=mlSkillLibrary.values.skillLevel(PLAYER.data,"c10","S1",record);
        return mlSkillLibrary.values.skillValue(record,"value2",level);
    }
    if(/^value\d+$/.test(field))return mlSkillLibrary.values.skillValue(cast.record,field,cast.level);
    if(field.startsWith("stat."))return cast.record.dynamic_values?.[field.slice(5)]?.basis?.stat??"attack";
    return cast[field]??cast.config[field]??"";
}
// Adapt the typed pattern block to the editable World commands. Evaluate all
// options here, while their reporters still have access to the caller's locals.
function mlCastPatternFromBlocks(b,c){
    if(!c?.mlSkillCast)return;
    const pattern=String(resolveValue(b.pattern,c)),path=String(resolveValue(b.path,c));
    if(!["area","sweep","projectile","field"].includes(pattern))throw new Error("Unknown ML hit pattern: "+pattern);
    if(!path)throw new Error("ML hit pattern needs an animation path");
    const fps=resolveValue(b.fps,c),details=mlEffectOptions(b.details,c);
    const {layer=50,waterTint=false,follow=false,upright=false,flip=false,
        offset=pattern==="area"||pattern==="field"?0:28,angle=0,speed=360,range=170,effect="",seconds=0,duration=3,interval=1,
        impact="",percent,stat,element,kind,energy,empowered}=details;
    const variables={Pattern:pattern,Animation:path,Costume:path.replaceAll("{n}","1"),
        Frames:Math.max(1,Math.floor(mlEffectNumber(resolveValue(b.frames,c),1))),
        FPS:mlEffectNumber(fps),"FPS Variable":typeof fps==="string"&&Number.isNaN(Number(fps))?fps:"",
        Size:Math.max(.01,mlEffectNumber(resolveValue(b.size,c),1)),Layer:layer,"Water Tint":waterTint,
        Follow:follow,Upright:upright,Flip:flip,Offset:offset,Angle:angle,
        Speed:Math.max(1,mlEffectNumber(speed,360)),Range:Math.max(0,mlEffectNumber(range,170)),
        Duration:Math.max(0,mlEffectNumber(duration,3)),Interval:Math.max(.01,mlEffectNumber(interval,1)),
        "On Hit":effect,"Effect Seconds":seconds,Impact:impact};
    for(const [key,value] of Object.entries({Percent:percent,Stat:stat,Element:element,Kind:kind,Energy:energy,Empowered:empowered})){
        if(value!==undefined)variables[key]=value;
    }
    return executeBlocks([createBlock("callFunction",{name:"FX: Cast",_args:["FX: Run Pattern",resolveValue(b.value,c),0,variables]})],c);
}
function mlRunTechnique(b,c){
    const cast=c.mlSkillCast;
    if(!cast)return;
    const actor=mlCharacterKey(cast.actor);
    const state=mlSkillModes.get(actor)??{};
    mlSkillModes.set(actor,state);
    const player=getContextSprite("Player",c,false);
    switch(resolveValue(b.action,c)){
        case "aqua":
            if(mlStacks(actor,"aqua-form"))mlClearStatus(actor,"aqua-form");
            else mlApplyStatus(actor,"aqua-form","i",actor);
            break;
        case "portal":{
            const portals=state.portals??=[];
            if(portals.length===2){
                for(const portal of portals)uiDeleteElement(portal.marker,c);
                state.portals=[];
                break;
            }
            if(player){
                const marker=uiCreateElement("ui-ice-portal-"+(portals.length+1),"circle",{
                    x:player.x,y:player.y,radius:8,outlineWidth:1.5,outlineColor:"#9cddff",
                    color:"rgba(71,99,206,.32)",touchable:false,layer:-1
                },c);
                portals.push({x:player.x,y:player.y,marker});
            }
            break;
        }
        case "lightning":
            state.lightning=!state.lightning;
            if(state.lightning)mlApplyStatus(actor,"lightning-discharge","i",actor);
            else mlClearStatus(actor,"lightning-discharge");
            break;
        case "flash-step":
            if(player&&cast.actor===ENGINE.variables["Active Character"]&&mlStacks(actor,"golden-flash")){
                const radians=spriteFacingAngle(player)*Math.PI/180;
                player.x+=Math.cos(radians)*12;player.y-=Math.sin(radians)*12;
            }
            break;
        case "light-sword":
            state.compressed=!state.compressed;
            if(state.compressed)mlApplyStatus(actor,"compressed-light-sword","i",actor,{bonus:mlReadSkillCast({field:"value1"},c)});
            else mlClearStatus(actor,"compressed-light-sword");
            break;
        case "power":
            state.power=100;
            break;
        case "drain-power":
            if(state.power>0){
                const previous=state.power;
                state.power=Math.max(0,previous-(cast.slot==="ultimate"?9:2*cast.stage));
                if(!state.power)mlClearStatus(actor,"lightning-god-mode");
                cast.shockwave=cast.slot==="basic"&&Math.floor((100-previous)/15)<Math.floor((100-state.power)/15);
            }
            break;
    }
}
// Dash: portals, stamina cost, movement and dash effects. "distance" 0 leaves the movement to the program
// (World glides the player itself). "last dash result" then reports "portal", "dash" or "" (could not dash).
function mlDashInWorld(b,c){
    if(c)c.mlDashResult="";
    const actor=mlEffectTarget(b.target,c),player=getContextSprite("Player",c,false);
    if(!actor||!player||!mlActionValue(actor,"can_move")||mlEffectResource(actor,"health")<=0)return;
    const distanceInput=b.distance===undefined?34:Number(resolveValue(b.distance,c)),costInput=b.cost===undefined?20:Number(resolveValue(b.cost,c));
    const distance=Number.isFinite(distanceInput)?distanceInput:34,cost=Number.isFinite(costInput)?Math.max(0,costInput):20;
    const portals=mlSkillModes.get("c2")?.portals;
    if(portals?.length===2){
        const entrance=portals.findIndex(p=>Math.hypot(p.x-player.x,p.y-player.y)<12);
        if(entrance>=0){
            const exit=portals[1-entrance];
            moveSpriteWithSolids(player,exit.x,exit.y,c);
            mlApplyStatus(actor,"shadow-miasma",0,"c2");
            if(c)c.mlDashResult="portal";
            return;
        }
    }
    if(mlEffectResource(actor,"stamina")<cost&&!mlStacks(actor,"angels-enlightened")&&!mlStacks(actor,"deliciousness"))return;
    mlChangeEffectResource(actor,"stamina",-cost,"cost");
    if(c)c.mlDashResult="dash";
    // A zero-distance dash hands movement and contact effects to the calling program.
    if(!distance)return;
    const radians=spriteFacingAngle(player)*Math.PI/180;
    mlMoveAffected(actor,player,Math.cos(radians)*distance,-Math.sin(radians)*distance,c);
    const enemy=mlSkillTarget();
    if(mlStacks(actor,"aqua-form")&&enemy&&mlEffectDistance(player,enemy)<30)
        mlEffectDamage(enemy,mlCombatStat(actor,"health")*.005*(1+mlCombatStat(actor,"healing_rate")/100),actor,{element:"water"});
    mlEffectEvent(actor,"dash",{amount:mlCombatStat(actor,"attack"),targets:enemy?[mlEnemySpriteName(enemy)]:[]},c);
}
ENGINE.resetHooks.push(()=>{
    mlSkillTimers.clear();mlSkillCombos.clear();mlSkillModes.clear();mlSkillScripts.clear();
    mlSkillLibrary=null;mlSkillLoading=null;
});

/* SKILL SCRIPTS
   A character file describes each skill as a short list of steps:
     mlDefineSkillScript("C1", "B1", {start:"Avery: Swing", stages:[step, step, step], steps:[...], boost:{...}})
   "run ML skill script" plays the current cast: "start", then the steps for the cast's stage
   (stage 1 uses stages[0], and so on), then "steps". A step is the name of a custom block, or an object:
     {pattern:"sweep"|"area"|"projectile"|"field", art, frames, fps, size, value, ...hit pattern options}
     {fx:"custom block a Skill Effect clone runs", value, variant, vars:{...}}
     {run:"custom block", with:[arguments]}
     {apply:"effect", to, seconds, details}    {technique:"name"}    {wait:seconds}
   Any step can also have repeat (how many times), gap (seconds between repeats) and wait (seconds after it).
   Reporters in a step, such as mlSkillCast("hits") or randomNum(-70, 70), are read each time the step runs;
   mlSkillCast("step") counts the repeats from 0.
   "boost" adds its numbers to every hit pattern while the caster has its effect, for example
     boost:{effect:"compressed-light-sword", size:0.15, offset:8}. */
const mlSkillScripts=new Map();
function mlSkillScriptValue(value,c){
    if(Array.isArray(value))return value.map(item=>mlSkillScriptValue(item,c));
    if(value&&typeof value==="object"&&value.type===undefined)
        return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,mlSkillScriptValue(item,c)]));
    return resolveValue(value,c);
}
const mlSkillScriptList=value=>value===undefined||value===null||value===""?[]:Array.isArray(value)?value:[value];
function mlStoreSkillScript(b,c){
    const character=mlLabel(mlCharacterKey(resolveValue(b.character,c)));
    const skill=String(resolveValue(b.skill,c)).trim().toUpperCase();
    const script=b.script;
    if(!skill)throw new Error("A skill script needs a skill id such as B1");
    if(!script||typeof script!=="object"||script.type!==undefined||Array.isArray(script))
        throw new Error("Skill script "+character+" "+skill+" needs an object such as {stages:[...]}");
    mlSkillScripts.set(character+" "+skill,script);
}
async function mlRunSkillStep(step,script,c){
    const cast=c.mlSkillCast;
    if(typeof step==="string")return executeBlocks([createBlock("callFunction",{name:step,_args:[]})],c);
    if(!step||typeof step!=="object"||step.type!==undefined)throw new Error("A skill script step must be a custom block name or an object");
    const {repeat=1,gap=0,wait:after=0,...rest}=step;
    const times=Math.max(0,Math.floor(mlEffectNumber(mlSkillScriptValue(repeat,c),1)));
    for(let i=0;i<times&&contextActive(c);i++){
        cast.step=i; // mlSkillCast("step"): 0 for the first repeat, 1 for the next…
        const s=mlSkillScriptValue(rest,c);
        if(s.pattern!==undefined){
            const {pattern,art,frames=4,fps=12,size=.5,value="value1",...options}=s;
            const boost=script.boost?mlSkillScriptValue(script.boost,c):null;
            let total=Number(size)||.5;
            if(boost?.effect&&mlStacks(mlCharacterKey(cast.actor),boost.effect)>0){
                for(const [key,amount] of Object.entries(boost)){
                    if(key==="effect"||Number.isNaN(Number(amount)))continue;
                    if(key==="size")total+=Number(amount);
                    else options[key]=(Number(options[key])||0)+Number(amount);
                }
            }
            await mlCastPatternFromBlocks({pattern,path:art,frames,fps,size:total,value,details:options},c);
        }else if(s.fx!==undefined){
            await executeBlocks([createBlock("callFunction",{name:"FX: Cast",_args:[s.fx,s.value??"",s.variant??0,s.vars??{}]})],c);
        }else if(s.run!==undefined){
            await executeBlocks([createBlock("callFunction",{name:s.run,_args:mlSkillScriptList(s.with)})],c);
        }else if(s.apply!==undefined){
            await executeBlocks([createBlock("mlApplyEffect",{effect:s.apply,target:s.to??cast.actor,seconds:s.seconds??0,source:cast.actor,details:s.details??{}})],c);
        }else if(s.technique!==undefined){
            await executeBlocks([createBlock("mlSkillTechnique",{action:s.technique})],c);
        }
        const pause=i<times-1?Number(mlSkillScriptValue(gap,c)):0;
        if(pause>0)await runtimeWait(pause*1000,c);
    }
    const pause=Number(mlSkillScriptValue(after,c));
    if(pause>0&&contextActive(c))await runtimeWait(pause*1000,c);
}
async function mlPlaySkillScript(_b,c){
    const cast=c?.mlSkillCast;
    const script=cast?mlSkillScripts.get(cast.actor+" "+cast.id):null;
    if(!script)return;
    const stages=mlSkillScriptList(script.stages);
    const steps=[...mlSkillScriptList(script.start)];
    if(stages.length)steps.push(...mlSkillScriptList(stages[(Math.max(1,Number(cast.stage)||1)-1)%stages.length]));
    steps.push(...mlSkillScriptList(script.steps));
    for(const step of steps){
        if(!contextActive(c))return;
        await mlRunSkillStep(step,script,c);
    }
}
