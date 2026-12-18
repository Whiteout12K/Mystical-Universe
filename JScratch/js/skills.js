/* Skill catalog, optional manual cast preparation, and dash stamina. */
const mlSkillTimers=new Map(),mlSkillCombos=new Map();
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
    const id=savedRecord?.combat?saved:fallback,record=kit[id];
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
    const {mana=0,energy=0}=skill.record.combat;
    return {mana,energy};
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
    const enemy=mlSkillTarget();
    mlChangeEffectResource(actor,"mana",-cost.mana,"cost");
    mlChangeEffectResource(actor,"energy",-cost.energy,"cost");
    if(timer.duration>0){
        const previous=timer.readyAt.at(-1)??ENGINE.clock;
        mlSkillTimers.set(timer.ref,[...timer.readyAt,previous+timer.duration*1000]);
    }
    let stage=1;
    // Manual scripts can choose the combo step or let the engine count it.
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
    const player=getContextSprite("Player",c,false);
    c.mlSkillCast={actor:mlLabel(actor),target:enemy?mlEnemySpriteName(enemy):"",stage,slot,id,record,level,
        originX:player?.x??0,originY:player?.y??0,originFacing:spriteFacingAngle(player),
        element:elements[0]??"physical",baseElement:elements[0]??"physical",secondary:elements.slice(1),config,
        // Energy a landed basic/special hit grants. Scripts give it with "change ML resource" when a hit connects.
        hitEnergy:slot==="basic"||slot.startsWith("special")?(slot==="basic"?8:15)*(1+mlCombatStat(actor,"gauge_gain")/100):0};
}
function mlReadSkillCast(b,c){
    const cast=c?.mlSkillCast,field=String(resolveValue(b.field,c));
    if(!cast)return "";
    if(field==="specialType")return cast.slot.startsWith("special")?"special":cast.slot;
    if(field==="damageValue")return cast.record.dynamic_values?.value1?.type==="damage"?mlSkillLibrary.values.skillValue(cast.record,"value1",cast.level):0;
    if(/^value\d+$/.test(field))return mlSkillLibrary.values.skillValue(cast.record,field,cast.level);
    if(field.startsWith("stat."))return cast.record.dynamic_values?.[field.slice(5)]?.basis?.stat??"attack";
    return cast[field]??cast.config[field]??"";
}
// A zero-distance dash checks and spends stamina, leaving movement to the caller.
function mlDashInWorld(b,c){
    if(c)c.mlDashResult="";
    const actor=mlEffectTarget(b.target,c),player=getContextSprite("Player",c,false);
    if(!actor||!player||!mlActionValue(actor,"can_move")||mlEffectResource(actor,"health")<=0)return;
    const distanceInput=b.distance===undefined?34:Number(resolveValue(b.distance,c)),costInput=b.cost===undefined?20:Number(resolveValue(b.cost,c));
    const distance=Number.isFinite(distanceInput)?distanceInput:34,cost=Number.isFinite(costInput)?Math.max(0,costInput):20;
    if(mlEffectResource(actor,"stamina")<cost&&!mlStacks(actor,"angels-enlightened")&&!mlStacks(actor,"deliciousness"))return;
    mlChangeEffectResource(actor,"stamina",-cost,"cost");
    if(c)c.mlDashResult="dash";
    if(!distance)return;
    const radians=spriteFacingAngle(player)*Math.PI/180;
    mlMoveAffected(actor,player,Math.cos(radians)*distance,-Math.sin(radians)*distance,c);
}
ENGINE.resetHooks.push(()=>{
    mlSkillTimers.clear();mlSkillCombos.clear();
    mlSkillLibrary=null;mlSkillLoading=null;
});
