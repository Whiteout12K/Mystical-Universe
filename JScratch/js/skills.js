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
    const runnable=ENGINE.functions?.has("Skills: "+mlLabel(key)+" "+saved)||savedRecord?.dynamic_values?.value1?.type==="damage";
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
    if(mode?.aqua&&slot!=="technical")elements=["water",...elements.slice(1)];
    if(actor==="c2"&&slot.startsWith("special")&&mlStacks(actor,"shadow-miasma"))elements=[...elements,"shadow"];
    if(actor==="c10"&&slot==="basic"&&mode?.power>0)elements=["wind"];
    const baseElement=elements[0]??"physical";
    const lightning=mlSkillModes.get("c10")?.lightning&&(baseElement==="wind"&&actor==="c10"&&(slot!=="basic"||mode?.power>0));
    if(lightning)elements=["lightning",...elements.slice(1)];
    c.mlSkillCast={scripted:ENGINE.functions?.has("Skills: "+mlLabel(actor)+" "+id)??false,power:mode?.power??0,actor:mlLabel(actor),target:enemy?mlEnemySpriteName(enemy):"",stage,slot,id,record,level,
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
function mlRunTechnique(b,c){
    const cast=c.mlSkillCast;
    if(!cast)return;
    const actor=mlCharacterKey(cast.actor);
    const state=mlSkillModes.get(actor)??{};
    mlSkillModes.set(actor,state);
    const player=getContextSprite("Player",c,false);
    switch(resolveValue(b.action,c)){
        case "aqua":
            state.aqua=!state.aqua;
            if(state.aqua){
                state.nextShieldDrain=ENGINE.clock+1000;
                mlApplyStatus(actor,"aqua-form","i",actor);
            }else{
                mlClearStatus(actor,"aqua-form");
                for(const member of mlAquaParty())mlClearStatus(member,"aqua-guard");
            }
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
    const radians=spriteFacingAngle(player)*Math.PI/180; // Dash the way the player faces (sprite variable "Facing").
    if(distance)mlMoveAffected(actor,player,Math.cos(radians)*distance,-Math.sin(radians)*distance,c);
    const enemy=mlSkillTarget();
    if(mlSkillModes.get(actor)?.aqua&&enemy&&mlEffectDistance(player,enemy)<30)
        mlEffectDamage(enemy,mlCombatStat(actor,"health")*.005*(1+mlCombatStat(actor,"healing_rate")/100),actor,{element:"water"});
    mlEffectEvent(actor,"dash",{amount:mlCombatStat(actor,"attack"),targets:enemy?[mlEnemySpriteName(enemy)]:[]},c);
}
function mlAquaParty(){
    const team=mlActiveTeam();
    return [...new Set([...team.main,...team.support].filter(Boolean).map(mlCharacterKey))];
}
ENGINE.frameHooks.push(()=>{
    if(!ENGINE.running||ENGINE.paused)return;
    const aqua=mlSkillModes.get("c1");
    if(!aqua?.aqua||aqua.nextShieldDrain>ENGINE.clock)return;
    const elapsed=1+Math.floor((ENGINE.clock-aqua.nextShieldDrain)/1000);
    aqua.nextShieldDrain+=elapsed*1000;
    const shield=mlEffectEntry("c1","shield");
    if(shield){
        shield.capacity-=mlTeamBaseStat("c1","health")*.01*elapsed;
        if(shield.capacity<=0)mlClearStatus("c1","shield");
    }
    for(const member of mlAquaParty()){
        if(shield?.capacity>0)mlApplyStatus(member,"aqua-guard",1.1,"c1");
        else mlClearStatus(member,"aqua-guard");
    }
});
ENGINE.resetHooks.push(()=>{
    mlSkillTimers.clear();mlSkillCombos.clear();mlSkillModes.clear();
    mlSkillLibrary=null;mlSkillLoading=null;
});
