/* Mystical Legends combat effects. Names, artwork and declarative modifiers come from the site catalog. */
const ML_EFFECT_CATALOG="/images/mlg-assets/data-effects.json";
let mlEffectCatalog=null,mlEffectLoading=null;
const mlEffectTargets=new Map(),mlEffectBindings=new Map(),mlEffectImages=new Map();
const mlEffectPools=new Set(["health","mana","stamina","energy"]);
const mlBeans=new Set(["rouge","jaune","vert","bleu","violet","blanc","noir"]);
const mlFixedBonuses={
    enlightened:{damage_reduction:15},"magni-mage":{mana_regen:150},icengon:{mana_regen:150},
    "shadow-miasma":{dark_damage:25,dodge:30,aura_duration:100},"speed-up":{attack_speed:25},
    "mana-recovery":{mana_regen:150},inferno:{mana_regen:100},valiant:{damage_reduction:30,speed:20},
    "ultimate-shield":{damage_reduction:20},"tactical-insight":{crit_rate:15,crit_dmg:60},
    "debuff-contagion":{debuff_resistance:-50}
};
const mlPercentBonuses=new Set(["mana_regen","speed"]);
const mlAllStats=["health","attack","defense","mana","mana_regen","stamina","stamina_regen","crit_rate","crit_dmg","speed","piercing","healing_rate","luck","gauge_gain","cooldown_red"];

function mlLoadEffects(){
    if(mlEffectCatalog)return Promise.resolve(mlEffectCatalog);
    mlEffectLoading??=fetch(ML_EFFECT_CATALOG,{cache:"no-cache"}).then(response=>{
        if(!response.ok)throw new Error("Cannot load "+ML_EFFECT_CATALOG);
        return response.json();
    }).then(catalog=>mlEffectCatalog=catalog).catch(error=>{mlEffectLoading=null;throw error;});
    return mlEffectLoading;
}
const mlEffectNumber=(value,fallback=0)=>value!==""&&Number.isFinite(Number(value))?Number(value):fallback;
const mlStatKey=value=>String(value).trim().replace(/([a-z])([A-Z])/g,"$1_$2").toLowerCase().replace(/[ -]+/g,"_");
function mlEffectId(value){
    const name=String(value).trim().replace(/^\[|\]$/g,"").trim().toLowerCase();
    if(/^attack.up [iv]+$/.test(name)){
        const tier=["i","ii","iii","iv","v"].indexOf(name.split(" ").at(-1))+1;
        if(tier)return tier===1?"attack-up":"attack-up"+tier;
    }
    if(/^attack-up[1-5]$/.test(name))return name==="attack-up1"?"attack-up":name;
    if(Object.hasOwn(mlEffectCatalog??{},name))return name;
    return Object.keys(mlEffectCatalog??{}).find(key=>mlEffectCatalog[key].name.toLowerCase()===name)??name;
}
function mlEffectDefinition(id){
    if(id==="lux-bound"&&mlEffectCatalog)return {...mlEffectCatalog["angels-enlightened"],name:"Lux Bind",type:"Debuff"};
    return mlEffectCatalog?.[id]??(/^attack-up[2-5]$/.test(id)?mlEffectCatalog?.["attack-up1-5"]:null);
}
function mlEffectTarget(value,c){
    let name=String(resolveValue(value,c)).trim();
    if(name.toLowerCase()==="active")name=String(ENGINE.variables.P1||mlTeamSlot("main 1"));
    const sprite=getContextSprite(name,c,false);
    if(sprite&&!sprite.isUI&&!sprite.deleted)return sprite;
    if(/^(?:c\d+[a-z]?|\d+)$/i.test(name)){
        const key=mlCharacterKey(name);return mlEnsureCharacterStats(key)?key:null;
    }
    return null;
}
function mlEffectState(target){
    if(!mlEffectTargets.has(target))mlEffectTargets.set(target,{effects:new Map(),reviveAt:0});
    return mlEffectTargets.get(target);
}
function mlEffectMap(target){return mlEffectTargets.get(target)?.effects;}
const mlEffectEntry=(target,id)=>mlEffectMap(target)?.get(id);
const mlStacks=(target,id)=>mlEffectEntry(target,id)?.stacks??0;
const mlEffectSprite=target=>typeof target==="string"?mlEffectBoundSprite(target):target;
const mlEffectVars=target=>typeof target==="string"?ENGINE.variables:target?.variables;
const mlEffectVar=(target,key)=>typeof target==="string"?mlLabel(target)+" "+key:key;
function mlTeamBaseStat(target,key){
    if(key.startsWith("max_")&&mlEffectPools.has(key.slice(4)))key=key.slice(4);
    const saved=typeof target==="string"?ML_GAME.final[target]?.stats?.[key]:undefined;
    if(saved!==undefined)return saved;
    const variable=mlEffectPools.has(key)?"max_"+key:key;
    return mlEffectNumber(mlEffectVars(target)?.[mlEffectVar(target,variable)]);
}
function mlEffectModifiers(target,stat){
    const base=mlTeamBaseStat(target,stat),effects=mlEffectMap(target);
    const variable=mlEffectPools.has(stat)?"max_"+stat:stat;
    const active=mlEffectNumber(mlEffectVars(target)?.[mlEffectVar(target,variable)],base);
    let flat=0,percent=0,add=0;
    for(const [id,e] of effects??[]){
        const seen=new Set();
        for(const mod of e.definition.stat_modifiers??[]){
            if(mlStatKey(mod.stat)!==stat)continue;
            // Some catalog rows are repeated verbatim (Infinity Beans defense).
            const signature=JSON.stringify(mod);if(seen.has(signature))continue;seen.add(signature);
            const value=Number(mod.value)*(mod.per_stack?e.stacks:1);
            if(mod.operation==="flat")flat+=value;
            if(mod.operation==="percent")percent+=value;
            if(mod.operation==="add")add+=value;
            if(mod.operation==="from_stat")add+=mlTeamBaseStat(target,mlStatKey(mod.source))*value/100;
        }
        const bonus=mlFixedBonuses[id]?.[stat]??0;
        if(mlPercentBonuses.has(stat))percent+=bonus;else add+=bonus;
        if(mlAllStats.includes(stat)){
            if(id==="holy-aura")percent+=3+Math.floor(mlEffectNumber(e.options.level)/10)*.5;
            if(id==="pen-testing")percent-=2*e.stacks;
            if(id==="infinity-beans"&&stat.endsWith("_regen"))percent+=10;
        }
        if(stat==="attack"&&/^attack-up(?:[1-5]|1-5)?$/.test(id))percent+=15*clamp(mlEffectNumber(e.options.tier,Number(id.at(-1))||1),1,5);
        if(stat==="crit_rate"&&id==="miss")add-=5*e.stacks;
        if(stat==="damage_increase"&&id==="surge")add+=3*e.stacks*[...effects.values()].filter(effect=>effect.definition.type==="Buff").length;
        if(id==="lux-bound"&&stat===e.options.element+"_resistance")add-=30;
        if(stat==="damage_reduction"&&id==="invention"&&(mlStacks(target,"shield")||mlStacks(target,"ultimate-shield")))add+=30;
    }
    return active+flat+base*percent/100+add;
}
function mlEffectSelfStat(target,stat){
    if(stat==="defense"&&mlStacks(target,"severance"))return 0;
    const value=mlEffectModifiers(target,stat);
    if(stat==="health")return Math.max(0,value-(mlEffectEntry(target,"negative-shield")?.capacity??0));
    return stat.endsWith("_resistance")||["damage_reduction","crit_rate"].includes(stat)?value:Math.max(0,value);
}
function mlLinkedTargets(target){
    const link=mlEffectEntry(target,"lifelink");
    if(!link)return [target];
    const group=link.options.group??"party";
    return [...mlEffectTargets.keys()].filter(other=>!other?.deleted&&mlEffectEntry(other,"lifelink")&&
        (mlEffectEntry(other,"lifelink").options.group??"party")===group);
}
function mlEffectStat(target,stat){
    return target?Math.max(...mlLinkedTargets(target).map(other=>mlEffectSelfStat(other,stat))):0;
}
function mlEffectResource(target,pool){
    const vars=mlEffectVars(target);
    return mlEffectNumber(vars?.[mlEffectVar(target,pool)],mlEffectStat(target,pool));
}
function mlActiveTeamStat(target,stat){
    if(!target)return 0;
    if(stat.startsWith("max_")&&mlEffectPools.has(stat.slice(4)))return mlEffectStat(target,stat.slice(4));
    return mlEffectPools.has(stat)?mlEffectResource(target,stat):mlEffectStat(target,stat);
}
function mlSetResource(target,pool,value){
    const clamped=clamp(value,0,mlEffectStat(target,pool));
    for(const other of pool==="health"?mlLinkedTargets(target):[target]){
        const vars=mlEffectVars(other);if(vars)vars[mlEffectVar(other,pool)]=clamped;
    }
    return clamped;
}
function mlChangeEffectResource(target,pool,delta,mode=""){
    if(!target||!mlEffectPools.has(pool))return 0;
    const current=mlEffectResource(target,pool);
    if(delta<0&&mode==="cost"&&((pool==="stamina"&&(mlStacks(target,"deliciousness")||mlStacks(target,"angels-enlightened")))||
        (pool==="mana"&&(mlStacks(target,"angels-enlightened")||mlStacks(target,"midnight-frost")>=2))))return 0;
    if(pool==="health"&&delta<0&&mlStacks(target,"indestructible"))return 0;
    if(pool==="health"&&delta>0)delta*=1+mlEffectStat(target,"healing_rate")/100;
    let actual=mlSetResource(target,pool,current+delta)-current;
    if(pool==="health"&&current>0&&current+actual<=0){
        const revive=mlEffectEntry(target,"embrace-goddess");
        if(revive){
            mlClearStatus(target,"embrace-goddess");
            mlEffectState(target).reviveAt=ENGINE.clock+120000;
            actual=mlSetResource(target,pool,mlScaledEffect(revive,target))-current;
        }
    }
    return actual;
}
function mlCapturePoolLimits(target){
    return mlLinkedTargets(target).map(actor=>[
        actor,[...mlEffectPools].map(pool=>[pool,mlEffectStat(actor,pool)])
    ]);
}
function mlSyncPoolLimits(limits,effect){
    const syncedHealth=new Set();
    for(const [actor,pools] of limits){
        for(const [pool,previousMax] of pools){
            const stored=mlEffectVars(actor)?.[mlEffectVar(actor,pool)];
            if(stored===undefined||(pool==="health"&&syncedHealth.has(actor)))continue;
            const current=mlEffectNumber(stored,previousMax);
            const max=mlEffectStat(actor,pool);
            // Negative Shield locks HP and Lifelink has its own shared-health rule.
            const preserveRatio=effect!=="lifelink"&&(effect!=="negative-shield"||pool!=="health");
            if(previousMax===max&&current>=0&&current<=max)continue;
            const amount=preserveRatio&&previousMax>0?current/previousMax*max:current;
            mlSetResource(actor,pool,amount);
            if(pool==="health")for(const linked of mlLinkedTargets(actor))syncedHealth.add(linked);
        }
    }
}
function mlClearStatus(target,id){
    const effects=mlEffectMap(target);
    if(id==="infinity-beans"||!effects?.has(id))return;
    const limits=mlCapturePoolLimits(target);
    effects.delete(id);
    mlSyncPoolLimits(limits,id);
}
function mlEffectDispel(target,type){
    for(const [id,e] of mlEffectMap(target)??[])if(e.definition.type===type)mlClearStatus(target,id);
}
function mlCooldownDelta(target,amount){
    const vars=mlEffectVars(target),key=mlEffectVar(target,"special_cooldown");
    if(vars?.[key]!==undefined)vars[key]=Math.max(0,mlEffectNumber(vars[key])+amount);
}
function mlEffectOptions(value,c){
    const options=resolveValue(value,c);
    return options&&typeof options==="object"&&!Array.isArray(options)
        ?Object.fromEntries(Object.entries(options).map(([key,arg])=>[key,resolveValue(arg,c)])):{};
}
function mlEffectDuration(value){
    if(value===Infinity||typeof value==="string"&&value.trim().toLowerCase()==="i")return Infinity;
    const seconds=mlEffectNumber(value);
    return seconds<0?Infinity:seconds;
}
function mlEffectSettings(definition,options){
    const defaults=Object.fromEntries((definition.jscratch?.inputs??[]).map(input=>[input.key,input.default]));
    return {...defaults,...options};
}
function mlScaledEffect(entry,target,percent=entry.options.percent,flat=entry.options.amount){
    const scale=entry.definition.jscratch?.scale;
    const stat=mlStatKey(entry.options.stat??scale?.stat??"health");
    const basis=(entry.options.basis??scale?.basis)==="source"?entry.source??target:target;
    const ratio=mlEffectNumber(percent,scale?.percent??20)/100;
    const customScale=entry.options.stat!==undefined||entry.options.percent!==undefined||entry.options.basis!==undefined;
    const scaled=mlTeamBaseStat(basis,stat)*ratio;
    const amount=customScale?scaled:mlEffectNumber(flat,scaled);
    return Math.max(0,amount);
}
function mlApplyStatus(target,id,seconds,source,options={},shared=false){
    const definition=mlEffectDefinition(id);if(!target||target.deleted||!definition)return;
    const state=mlEffectState(target),effects=state.effects,old=effects.get(id);
    const settings=definition.jscratch??{};
    options=mlEffectSettings(definition,options);
    if(id==="embrace-goddess"&&ENGINE.clock<state.reviveAt)return;
    if(id==="fatigue"&&mlStacks(target,"icengon"))return;
    if(id==="claw-mark"&&Math.random()>=.3){mlClearStatus(target,id);return;}
    if(id==="icengon"&&!mlStacks(target,"fatigue")||id==="black-ice"&&!mlStacks(target,"icengon"))return;
    const cap=id==="armor-piercing"?clamp(Math.floor(mlEffectNumber(options.maxStacks,1)),1,2):
        settings.stackLimit==="unlimited"?Infinity:(settings.stackLimit??1);
    const stacks=Math.min(cap,(old?.stacks??0)+Math.max(1,Math.floor(mlEffectNumber(options.stacks,1))));
    let duration=mlEffectDuration(seconds);
    if(duration===0){
        duration=mlEffectDuration(settings.duration??"i");
        if(id==="embrace-goddess")duration+=Math.max(0,mlEffectNumber(options.light));
        if(id==="icengon"||id==="black-ice")duration=mlStacks(target,"fatigue");
    }
    if(id==="infinity-beans"||(mlBeans.has(id)&&mlStacks(target,"infinity-beans")))duration=Infinity;
    if(id==="plant-tether"&&Number.isFinite(duration))duration=clamp(duration,3,10);
    if(Number.isFinite(duration)&&(id==="marked"||id==="skill-disable"))duration*=1-clamp(mlEffectStat(target,"debuff_resistance")/100,0,1);
    if(duration<=0)return;
    const interval=Number.isFinite(settings.interval)&&settings.interval>0?Math.max(1,settings.interval*1000):Infinity;
    const e={definition,stacks,source,options,expires:ENGINE.clock+duration*1000,next:old?.next??ENGINE.clock+interval,interval};
    const capacity=settings.scale?mlScaledEffect(e,target):0;
    e.capacity=e.initialCapacity=capacity;
    if(id==="skill-disable")e.skill=Math.random()<.5?"special":"ultimate";
    const limits=mlCapturePoolLimits(target);
    effects.set(id,e);
    if(id==="lifelink")mlSetResource(target,"health",Math.max(...mlLinkedTargets(target).map(other=>mlEffectResource(other,"health"))));
    mlSyncPoolLimits(limits,id);
    if((id==="shield"||id==="ultimate-shield")&&capacity>(mlEffectEntry(target,"negative-shield")?.capacity??Infinity))mlClearStatus(target,"negative-shield");
    if(id==="knockback"||id==="knockback3")mlKnockback(target,source,id==="knockback"?5:15);
    if(id==="vert")mlChangeEffectResource(target,"health",mlScaledEffect(e,target,options.initialPercent,""));
    if(id==="ultimate-shield")e.convertAt=ENGINE.clock+5000;
    if(id==="infinity-beans")for(const [bean,entry] of effects)if(mlBeans.has(bean))entry.expires=Infinity;
    if(id==="goddess-blessing"){
        mlCooldownDelta(target,-(stacks-(old?.stacks??0)));
        if(stacks===5){
            mlChangeEffectResource(target,"health",mlTeamBaseStat(mlEnsureCharacterStats("c1")?"c1":source??target,"health")*.05);
            mlEffectDispel(target,"Debuff");
            mlClearStatus(target,id);
        }
    }
    if(id==="letm-cook"){
        const earned=Math.floor(stacks/10)-Math.floor((old?.stacks??0)/10);
        if(earned)mlApplyStatus(target,"invention",0,source,{stacks:earned});
    }
    if(id==="pen-testing"&&Math.random()<stacks*.1)mlApplyStatus(target,"skill-disable",0,source);
    // One-shot displacement only needs an icon when an explicit duration was requested.
    if((id==="knockback"||id==="knockback3")&&!seconds)mlClearStatus(target,id);
    if(!shared&&options.share&&id!=="lifelink"){
        for(const other of mlLinkedTargets(target)){
            if(other!==target)mlApplyStatus(other,id,seconds,source,options,true);
        }
    }
}

function mlEffectPosition(target){
    const sprite=mlEffectSprite(target);
    return sprite&&!sprite.deleted?getSpriteWorldGeometry(sprite):null;
}
function mlEffectDistance(first,second){
    const a=mlEffectPosition(first),b=mlEffectPosition(second);
    return a&&b?Math.hypot(a.x-b.x,a.y-b.y):Infinity;
}
function mlKnockback(target,source,distance){
    const sprite=mlEffectSprite(target),p=mlEffectPosition(target),origin=mlEffectPosition(source);
    if(!sprite||!p)return;
    const x=origin?p.x-origin.x:0,y=origin?p.y-origin.y:0,length=Math.hypot(x,y);
    const dest=worldPointForSprite(sprite,p.x+distance*(length?x/length:sprite.flipX),p.y+distance*(length?y/length:0));
    moveSpriteWithSolids(sprite,dest.x,dest.y);
}
function mlEffectTeam(target){return mlEffectVars(target)?.[mlEffectVar(target,"team")]??(typeof target==="string"?"party":"enemy");}
function mlEffectActors(){
    const targets=new Set([...Object.keys(ML_GAME.final),...mlEffectTargets.keys()]);
    const bodies=new Set([...targets].filter(target=>typeof target==="string").map(mlEffectBoundSprite));
    for(const sprite of getAllSprites())if(!sprite.isUI&&!bodies.has(sprite)&&sprite.variables.max_health!==undefined)targets.add(sprite);
    return [...targets].filter(target=>!target.deleted);
}
function mlActionValue(target,query){
    const has=id=>!!mlStacks(target,id);
    switch(query){
        case "can_attack":return !(has("blind")||has("freeze")||has("midnight-frost"));
        case "can_move":return !(has("freeze")||has("lux-bound"));
        case "can_special":return mlActionValue(target,"can_attack")&&mlEffectEntry(target,"skill-disable")?.skill!=="special";
        case "can_ultimate":return mlActionValue(target,"can_attack")&&mlEffectEntry(target,"skill-disable")?.skill!=="ultimate";
        case "can_spend_mana":return mlStacks(target,"midnight-frost")<2;
        case "basic_stage":return has("hyped")?3:0;
        case "attack_size":return has("swing")?1.3:1;
        case "aura_duration":{
            let ratio=1+mlEffectStat(target,"aura_duration")/100;
            for(const other of mlEffectTargets.keys()){
                const inferno=mlEffectEntry(other,"inferno");
                if(inferno&&mlEffectDistance(target,other)<=20)ratio*=mlEffectNumber(inferno.options.auraMultiplier,.5);
            }
            return ratio;
        }
        case "elemental_advantage":return !has("weakened");
        case "fire_infusion":return has("inferno");
        case "extra_affinity":return has("angels-enlightened")?mlPartyAffinity():"";
        case "light_skill_ready":return (mlEffectEntry(target,"angels-enlightened")?.hits??0)>=10;
        case "hidden":return !!mlEffectEntry(target,"stealth")?.hidden;
        case "movement":{
            if(!mlActionValue(target,"can_move"))return 0;
            const base=mlTeamBaseStat(target,"speed");
            let ratio=base>0?mlEffectStat(target,"speed")/base:1;
            for(const other of mlEffectTargets.keys()){
                if(other===target||mlEffectTeam(target)===mlEffectTeam(other))continue;
                if(mlStacks(other,"shadow-miasma")&&mlEffectDistance(target,other)<=10)ratio*=.85;
                if(mlStacks(other,"inferno")&&mlEffectDistance(target,other)<=20&&mlEffectStat(target,"defense")<mlEffectStat(other,"defense"))ratio*=.7;
            }
            return has("marked")?-ratio:ratio;
        }
        default:return "";
    }
}
function mlPartyAffinity(){
    const library=ML_GAME.library;
    if(!library)return "";
    const counts=new Map(),team=mlActiveTeam();
    for(const id of [...team.main,...team.support]){
        if(!id)continue;
        const raw=library.stats.getCharacterInfo(library.dbs.character,id).affinity;
        for(const element of (Array.isArray(raw)?raw:[raw])){
            const key=String(element??"").toLowerCase();
            if(["fire","wind","earth","water"].includes(key))counts.set(key,(counts.get(key)??0)+1);
        }
    }
    return [...counts].sort((a,b)=>b[1]-a[1])[0]?.[0]??"";
}
function mlMoveAffected(target,sprite,x,y,c){
    if(!target||!sprite||!mlActionValue(target,"can_move"))return;
    const p=getSpriteWorldGeometry(sprite),step=spriteMotionToWorld(sprite,x,y);
    let dest={x:p.x+step.x,y:p.y+step.y};
    const mark=mlEffectEntry(target,"claw-mark"),origin=mark&&mlEffectPosition(mark.source);
    if(origin){
        const dx=dest.x-origin.x,dy=dest.y-origin.y,distance=Math.hypot(dx,dy);
        if(distance>10)dest={x:origin.x+dx*10/distance,y:origin.y+dy*10/distance};
    }
    const native=worldPointForSprite(sprite,dest.x,dest.y);
    moveSpriteWithSolids(sprite,native.x,native.y,c);
}
function mlEffectDamage(target,amount,source,options={}){
    if(!target||amount<=0||mlStacks(target,"indestructible")||mlStacks(target,"invincibility"))return 0;
    const attack=!!source&&!options.indirect,skill=options.skill;
    const element=attack&&mlStacks(source,"inferno")&&["normal","basic"].includes(skill)
        ? "fire":String(options.element||"physical").toLowerCase();
    const has=(id)=>!!mlStacks(target,id);
    if(attack&&(!mlActionValue(source,"can_attack")||
        (skill==="special"&&!mlActionValue(source,"can_special"))||
        (skill==="ultimate"&&!mlActionValue(source,"can_ultimate"))))return 0;
    if(attack&&Math.random()<mlEffectStat(target,"dodge")/100)return 0;
    if(attack){
        const stealth=mlEffectEntry(source,"stealth");
        amount*=1+(mlEffectStat(source,"damage_increase")+mlEffectStat(source,element+"_damage"))/100;
        if(stealth){amount*=4;mlClearStatus(source,"stealth");}
        if(options.useDefense){
            const piercing=(has("resistance") ? .5 : 1)*Math.max(0,mlEffectStat(source,"piercing")-20*mlStacks(target,"armor-plating"));
            // Apply an optional defense curve to raw damage, with piercing subtracted first.
            amount*=100/(100+Math.max(0,mlEffectStat(target,"defense")-piercing));
        }
        const crit=options.crit??Math.random()<clamp((mlEffectStat(source,"crit_rate")-10*mlStacks(target,"firewall"))/100,0,1);
        if(crit||has("dazed"))amount*=1+mlEffectStat(source,"crit_dmg")/100;
        if(options.backside)amount*=1+(has("marked")? .1:0)+(has("vulnerable") ? .25 : 0);
        if(options.advantage&&mlActionValue(source,"elemental_advantage"))amount*=mlEffectNumber(options.advantage,1);
    }
    amount*=1-clamp(mlEffectStat(target,element+"_resistance")/100,-Infinity,1);
    if(has("plant-tether")){
        if(element==="earth"||element==="water")amount*=.25;
        if(options.dot)amount*=2.5;
    }
    amount*=1-clamp(mlEffectStat(target,"damage_reduction")/100,-Infinity,1);
    if(has("shield-break"))amount*=4;
    const empowered=options.empowered||has("armor-weakness");
    if(has("armor-weakness"))mlClearStatus(target,"armor-weakness");
    const barrier=mlEffectEntry(target,"super-shield");
    if(barrier){
        if(empowered){
            barrier.capacity-=amount;
            if(barrier.capacity<=0){
                mlClearStatus(target,"super-shield");mlApplyStatus(target,"freeze",8,source);
                mlEffectMap(target).set("shield-break",{definition:mlEffectDefinition("super-shield"),stacks:1,options:{},expires:ENGINE.clock+8000,next:Infinity});
            }
            return 0;
        }
        amount*=.25;
    }
    for(const id of ["shield","ultimate-shield"]){
        const shield=mlEffectEntry(target,id);if(!shield)continue;
        const absorbed=Math.min(shield.capacity,amount);
        shield.capacity-=absorbed;amount-=absorbed;
        if(shield.capacity<=0)mlClearStatus(target,id);
    }
    const dealt=Math.max(0,-mlChangeEffectResource(target,"health",-amount));
    if(attack&&(dealt||amount===0))mlEffectOnHit(target,source,element,dealt,options);
    return dealt;
}
function mlEffectOnHit(target,source,element,dealt,options){
    const apply=(id)=>mlApplyStatus(target,id,0,source);
    if(mlStacks(source,"inferno"))apply("burn");
    if(mlStacks(source,"black-ice")){
        if(element==="water"&&dealt>0)mlEffectDamage(target,dealt,source,{element:"dark",indirect:true});
        if(Math.random()<.2)apply("midnight-frost");
    }
    if(element==="water"&&mlStacks(target,"electrocute"))apply("freeze");
    const assassin=mlEffectEntry(source,"assassin-s-touch");
    if(assassin){
        assassin.marked??=new Set();
        if(!assassin.marked.has(target)){assassin.marked.add(target);apply("marked");}
    }
    if(mlStacks(target,"assassin-s-touch")&&dealt>0)mlEffectDamage(source,dealt*.25,target,{indirect:true});
    if(["normal","basic"].includes(options.skill)&&mlStacks(source,"holy-aura")&&Math.random()<.25){
        const buff=[...mlEffectMap(target)??[]].find(([id,e])=>id!=="infinity-beans"&&e.definition.type==="Buff");
        if(buff)mlClearStatus(target,buff[0]);
    }
    if(options.skill==="basic"){
        const form=mlEffectEntry(source,"angels-enlightened");
        if(form){
            form.hits=(form.hits??0)+1;
            form.recent??=new Set();
            form.recent.delete(target);form.recent.add(target);
        }
    }
    if(mlStacks(target,"broken-shard")&&dealt>0&&(options.glass||Math.random()<.2+.05*mlEffectNumber(options.shards))){
        mlEffectDamage(target,dealt,source,{indirect:true});
    }
    const charge=mlEffectEntry(target,"charged"),aura=String(options.aura??"").toLowerCase();
    if(charge?.stacks===5&&((aura==="lightning"&&element==="water")||(aura==="water"&&element==="lightning"))){
        const attacker=charge.source??source;
        let damage=mlEffectStat(attacker,"attack")*(aura==="lightning"?2.5:4);
        damage*=(1+.15*mlEffectNumber(options.skillLevel))*(1+.01*mlEffectStat(attacker,"piercing"));
        if(Math.random()<mlEffectStat(attacker,"crit_rate")/100)damage*=1+.01*mlEffectStat(attacker,"crit_dmg");
        const nearby=options.targets??mlEffectActors();
        const victims=aura==="lightning"?[target,...nearby.filter(other=>other!==target&&mlEffectDistance(target,other)<=mlEffectNumber(charge.options.radius,5))]:[target];
        mlClearStatus(target,"charged");
        for(const victim of new Set(victims))mlEffectDamage(victim,damage,attacker,{element:"lightning",indirect:true});
    }
    if(mlStacks(source,"swing"))mlClearStatus(source,"swing");
}

function mlTickEffect(target,id,e){
    const max=pool=>mlTeamBaseStat(target,pool),change=(pool,amount)=>mlChangeEffectResource(target,pool,amount);
    const damage=(amount,element)=>mlEffectDamage(target,amount,e.source,{element,indirect:true,dot:true});
    switch(id){
        case "burn":case "burn2":damage(mlScaledEffect(e,target),"fire");break;
        case "rapid-recovery":case "vert":change("health",mlScaledEffect(e,target));break;
        case "rouge":change("health",-mlScaledEffect(e,target));break;
        case "poison":damage(mlScaledEffect(e,target));break;
        case "electrocute":change("health",-mlScaledEffect(e,target));break;
        case "system-infiltration":change("mana",-mlScaledEffect(e,target));break;
        case "life-drain":case "mana-drain":{
            const pool=id==="life-drain"?"health":"mana";
            const lost=id==="life-drain"?damage(mlScaledEffect(e,target)):-change(pool,-mlScaledEffect(e,target));
            if(e.source&&!e.source.deleted)mlChangeEffectResource(e.source,pool,lost);
            break;
        }
        case "midnight-frost":
            change("mana",-max("mana")*.04);
            if(e.stacks>=3)change("energy",-max("energy")*.05);
            break;
        case "icengon":{
            const fatigue=mlEffectEntry(target,"fatigue");
            if(!fatigue)break;
            const limits=mlCapturePoolLimits(target);
            fatigue.stacks--;
            mlSyncPoolLimits(limits,"fatigue");
            if(fatigue.stacks<=0){mlClearStatus(target,"fatigue");mlClearStatus(target,id);}
            break;
        }
        case "jaune":
            for(const other of mlEffectActors()){
                if(mlEffectTeam(target)!==mlEffectTeam(other)&&mlEffectDistance(target,other)<=mlEffectNumber(e.options.radius,5))
                    mlEffectDamage(other,mlScaledEffect(e,target),target,{element:e.options.element||mlEffectVars(target)?.[mlEffectVar(target,"element")],indirect:true});
            }
            break;
    }
}
function mlUpdateEffects(){
    for(const [target,{effects,reviveAt}] of mlEffectTargets){
        if(target.deleted){mlEffectTargets.delete(target);continue;}
        for(const [id,e] of effects){
            if(id==="black-ice"&&!mlStacks(target,"icengon")){mlClearStatus(target,id);continue;}
            if(id==="stealth"){
                const p=mlEffectPosition(target);
                const speed=p&&e.position?Math.hypot(p.x-e.position.x,p.y-e.position.y)/Math.max(.001,(ENGINE.clock-e.position.at)/1000):0;
                e.position=p?{x:p.x,y:p.y,at:ENGINE.clock}:null;
                e.hidden=speed<=mlEffectNumber(e.options.speed,10);
            }
            while(e.next<=ENGINE.clock&&e.next<=e.expires&&effects.get(id)===e){e.next+=e.interval;mlTickEffect(target,id,e);}
            if(e.convertAt<=ENGINE.clock&&e.convertAt<=e.expires){
                mlClearStatus(target,id);mlChangeEffectResource(target,"health",e.capacity);
            }else if(e.expires<=ENGINE.clock)mlClearStatus(target,id);
        }
        if(!effects.size&&reviveAt<=ENGINE.clock)mlEffectTargets.delete(target);
    }
    for(const [bar,binding] of mlEffectBindings)if(bar.deleted||binding.context?.clone?.deleted)mlEffectBindings.delete(bar);
}
function mlEffectBarTarget(bar){
    const binding=mlEffectBindings.get(bar);return binding?mlEffectTarget(binding.target,binding.context):null;
}
function mlEffectBarBound(bar){return mlEffectBindings.has(bar);}
function mlEffectBarShields(bar){
    const target=mlEffectBarTarget(bar);
    const barrier=mlEffectEntry(target,"super-shield");
    return {
        shield:(mlEffectEntry(target,"shield")?.capacity??0)+(mlEffectEntry(target,"ultimate-shield")?.capacity??0),
        breakFraction:barrier?.initialCapacity>0?clamp(barrier.capacity/barrier.initialCapacity,0,1):0
    };
}
function mlEffectBoundSprite(target){
    for(const [bar,binding] of mlEffectBindings){
        if(!bar.deleted&&mlEffectBarTarget(bar)===target){
            const sprite=getContextSprite(binding.sprite,binding.context,false);
            if(sprite&&!sprite.deleted)return sprite;
        }
    }
    return null;
}
function mlEffectIconLayout(barWidth,barHeight,count){
    const size=Math.min(8.25,barWidth),gap=2,padding=4;
    const columns=Math.max(1,Math.floor((barWidth+gap)/(size+gap)));
    return Array.from({length:count},(_,i)=>({
        size,x:-barWidth/2+(i%columns)*(size+gap),y:-barHeight/2-padding-size-Math.floor(i/columns)*(size+gap)
    }));
}
function mlEffectIconOpacity(expires){
    const remaining=(expires-ENGINE.clock)/1000;
    if(remaining>=3)return 1;
    const elapsed=3-Math.max(0,remaining),progress=elapsed/3;
    const pulse=(1-Math.cos(elapsed*2*Math.PI))/2;
    return 1-.5*progress-(.2+.1*progress)*pulse;
}
function mlDrawEffectIcons(bar,context,scale){
    const target=mlEffectBarTarget(bar);
    const effects=[...mlEffectMap(target)?.values()??[]];
    if(!effects.length)return;
    const v=bar._uiSnapshot?.values;if(!v)return;
    const width=Math.max(1,Number(v.width)-2),height=Math.max(2,Number(v.height)||6);
    const unit=scale*bar.scale;
    const positions=mlEffectIconLayout(width,height,effects.length);
    const baseOpacity=context.globalAlpha;
    context.save();
    try{
        for(const [i,e] of effects.entries()){
            const path=typeof e.definition.icon==="string"?e.definition.icon.trim():"";
            if(path&&!mlEffectImages.has(path)){
                const asset=loadImageAsset(path);mlEffectImages.set(path,asset);asset.ready.catch(()=>{});
            }
            const image=mlEffectImages.get(path)?.image,{x,y,size}=positions[i];
            context.globalAlpha=baseOpacity*mlEffectIconOpacity(e.expires);
            if(image?.complete&&image.naturalWidth>0&&image.naturalHeight>0){
                const fit=size/Math.max(image.naturalWidth,image.naturalHeight),w=image.naturalWidth*fit,h=image.naturalHeight*fit;
                context.drawImage(image,(x+(size-w)/2)*unit,(y+(size-h)/2)*unit,w*unit,h*unit);
            }else{
                const words=String(e.definition.name??"").trim().split(/[\s-]+/);
                const initials=words.slice(0,2).map(word=>word[0]).join("").toUpperCase()||"?";
                context.fillStyle=e.definition.type==="Debuff"?"#803e4f":"#385c75";
                context.fillRect(x*unit,y*unit,size*unit,size*unit);
                uiDrawText(context,initials,(x+size/2)*unit,(y+size/2)*unit,{size:size*.52*unit,outline:0,shadow:false,glyphCenter:true});
            }
            if(e.stacks>1)uiDrawText(context,String(e.stacks),(x+size)*unit,(y+size*.82)*unit,{size:size*.45*unit,align:"right",outline:.75*unit});
        }
    }finally{context.restore();}
}
function mlEffectEvent(target,event,options,c){
    if(!target)return;
    const targets=Array.isArray(options.targets)?options.targets.map(value=>mlEffectTarget(value,c)).filter(Boolean):null;
    const damage=mlEffectNumber(options.amount),form=mlEffectEntry(target,"angels-enlightened");
    if(event==="dash"&&mlStacks(target,"inferno")){
        for(const victim of new Set(targets??[]))mlEffectDamage(victim,damage,target,{element:"fire",skill:"basic"});
    }
    if((event==="light finishing"||event==="lux bind")&&!mlActionValue(target,"light_skill_ready"))return;
    if(form&&(event==="light finishing"||event==="swap out")){
        const victims=targets??mlEffectActors().filter(other=>mlEffectTeam(other)!==mlEffectTeam(target)&&mlEffectDistance(target,other)<=mlEffectNumber(options.radius,5)*(event==="swap out"?1.5:1));
        for(const victim of new Set(victims))mlEffectDamage(victim,damage*(event==="swap out"?1.5:1),target,{element:mlPartyAffinity()||"light",skill:"special",indirect:event==="swap out"});
    }
    if(form&&event==="lux bind"){
        for(const victim of new Set(targets??form.recent??[])){
            if(victim.deleted)continue;
            mlApplyStatus(victim,"lux-bound",2,target,{element:mlPartyAffinity()});
        }
    }
    if(form&&(event==="light finishing"||event==="lux bind")){form.hits=0;form.recent?.clear();}
}
function mlEffectSpriteOpacity(sprite){
    for(const [target,state] of mlEffectTargets){
        if(state.effects.get("stealth")?.hidden&&mlEffectSprite(target)===sprite)return .45;
    }
    return 1;
}
ENGINE.frameHooks.push(mlUpdateEffects);
ENGINE.resetHooks.push(()=>{mlEffectTargets.clear();mlEffectBindings.clear();});
