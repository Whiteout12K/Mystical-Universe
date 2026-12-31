// Shared Mystical Legends calculations and effect state for JScratch and Damage Tester.
(() => {
"use strict";

const effectCatalogPath="/images/mlg-assets/data-effects.json";
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const scaleStat=(stat,percent)=>stat*(percent/100);
const combatPowerWeights=Object.freeze({attack:5,defense:1,health:.3,mana:.1});
const combatPower=stat=>Object.entries(combatPowerWeights).reduce((sum,[key,weight])=>sum+weight*stat(key),0);
const mlEffectPools=new Set(["health","mana","stamina","energy"]);
const mlBeans=new Set(["rouge","jaune","vert","bleu","violet","blanc","noir"]);
const mlFixedBonuses={
    "magni-mage":{mana_regen:150},icengon:{mana_regen:150},
    "shadow-miasma":{shadow_damage:25,dodge:30,aura_duration:100},"speed-up":{attack_speed:25},
    "mana-recovery":{mana_regen:150},inferno:{mana_regen:100},
    "debuff-contagion":{debuff_resistance:-50}
};
const mlAllStats=["health","attack","defense","mana","mana_regen","stamina","stamina_regen","crit_rate","crit_dmg","speed","piercing","healing_rate","luck","gauge_gain","cooldown_red"];

const mlEffectNumber=(value,fallback=0)=>value!==""&&Number.isFinite(Number(value))?Number(value):fallback;
const mlStatKey=value=>String(value).trim().replace(/([a-z])([A-Z])/g,"$1_$2").toLowerCase().replace(/[ -]+/g,"_")
    .replace(/^dark_(damage|resistance)$/,"shadow_$1");
const mlShadowLegacyKey=key=>key.replace(/^shadow_(damage|resistance)$/,"dark_$1");
const mlReactionParents=new Map([
    ["lightning","wind"],["glass","water"],["ice","water"],
    ["plant","earth"],["nature","earth"],["true-light","light"]
]);
const mlCoreElements=new Set(["light","shadow","fire","water","wind","earth"]);
const mlDamageElement=value=>String(value||"").trim().toLowerCase().replace(/ /g,"-");
function mlDamageBaseElement(element,baseElement){
    const type=mlDamageElement(element);
    if(type==="dark")return "shadow";
    const parent=mlReactionParents.get(type);
    if(!parent)return type;
    const base=mlDamageElement(baseElement);
    return base==="dark"?"shadow":mlCoreElements.has(base)?base:parent;
}
function createCombat({
    getCatalog=()=>({}),getBaseStats=target=>target?.baseStats,
    getVariables=target=>target?.variables,variableKey=(_target,key)=>key,
    clock=()=>0,random=()=>Math.random(),goddessSource=target=>target,
    position=()=>null,distance=()=>Infinity,actors=()=>[],team=target=>target?.team,
    knockback=()=>{},partyAffinity=()=>"",onDamage=()=>{}
}={}){
    const mlEffectTargets=new Map();
    const mlEffectVars=getVariables,mlEffectVar=variableKey;
    const mlEffectPosition=position,mlEffectDistance=distance,mlEffectActors=actors;
    const mlEffectTeam=team,mlKnockback=knockback,mlPartyAffinity=partyAffinity;

    function mlEffectId(value){
        const name=String(value).trim().replace(/^\[|\]$/g,"").trim().toLowerCase();
        if(/^attack.up [iv]+$/.test(name)){
            const tier=["i","ii","iii","iv","v"].indexOf(name.split(" ").at(-1))+1;
            if(tier)return tier===1?"attack-up":"attack-up"+tier;
        }
        if(/^attack-up[1-5]$/.test(name))return name==="attack-up1"?"attack-up":name;
        if(Object.hasOwn(getCatalog()??{},name))return name;
        return Object.keys(getCatalog()??{}).find(key=>getCatalog()[key].name.toLowerCase()===name)??name;
    }
    function mlEffectDefinition(id){
        if(id==="lux-bound"&&getCatalog())return {...getCatalog()["angels-enlightened"],name:"Lux Bind",type:"Debuff"};
        return getCatalog()?.[id]??(/^attack-up[2-5]$/.test(id)?getCatalog()?.["attack-up1-5"]:null);
    }
    function mlEffectState(target){
        if(!mlEffectTargets.has(target))mlEffectTargets.set(target,{effects:new Map(),reviveAt:0});
        return mlEffectTargets.get(target);
    }
    function mlEffectMap(target){return mlEffectTargets.get(target)?.effects;}
    const mlEffectEntry=(target,id)=>mlEffectMap(target)?.get(id);
    const mlStacks=(target,id)=>mlEffectEntry(target,id)?.stacks??0;
    function mlTeamBaseStat(target,key){
        key=mlStatKey(key);
        if(key==="combat_power")return combatPower(stat=>mlTeamBaseStat(target,stat));
        if(key.startsWith("max_")&&mlEffectPools.has(key.slice(4)))key=key.slice(4);
        const saved=getBaseStats(target);
        const variable=mlEffectPools.has(key)?"max_"+key:key;
        return saved?.[key]??saved?.[mlShadowLegacyKey(key)]??mlEffectNumber(mlEffectVariable(target,variable));
    }
    function mlEffectVariable(target,key){
        const vars=mlEffectVars(target);
        return vars?.[mlEffectVar(target,key)]??vars?.[mlEffectVar(target,mlShadowLegacyKey(key))];
    }
    function mlEffectModifiers(target,stat){
        const base=mlTeamBaseStat(target,stat),effects=mlEffectMap(target);
        const variable=mlEffectPools.has(stat)?"max_"+stat:stat;
        const active=mlEffectNumber(mlEffectVariable(target,variable),base);
        let flat=0,percent=0,add=0;
        for(const [id,e] of effects??[]){
            const seen=new Set();
            for(const mod of e.definition.stat_modifiers??[]){
                if(mlStatKey(mod.stat)!==stat)continue;
                const required=mod.requires_any_effects;
                if(Array.isArray(required)&&required.length&&!required.some(id=>mlStacks(target,id)))continue;
                // Some catalog rows are repeated verbatim (Infinity Beans defense).
                const signature=JSON.stringify(mod);if(seen.has(signature))continue;seen.add(signature);
                const value=mlEffectNumber(mod.option?e.options[mod.option]:undefined,Number(mod.value))*(mod.per_stack?e.stacks:1);
                if(mod.operation==="flat")flat+=value;
                if(mod.operation==="percent")percent+=value;
                if(mod.operation==="add")add+=value;
                if(mod.operation==="from_stat")add+=mlTeamBaseStat(target,mlStatKey(mod.source))*value/100;
            }
            const bonus=mlFixedBonuses[id]?.[stat]??0;
            if(stat==="mana_regen")percent+=bonus;else add+=bonus;
            if(mlAllStats.includes(stat)){
                if(id==="holy-aura")percent+=3+Math.floor(mlEffectNumber(e.options.level)/10)*.5;
                if(id==="pen-testing")percent-=2*e.stacks;
                if(id==="infinity-beans"&&stat.endsWith("_regen"))percent+=10;
            }
            if(stat==="attack"&&/^attack-up(?:[1-5]|1-5)?$/.test(id))percent+=15*clamp(mlEffectNumber(e.options.tier,Number(id.at(-1))||1),1,5);
            if(stat==="damage_increase"&&id==="surge")add+=3*e.stacks*[...effects.values()].filter(effect=>effect.definition.type==="Buff").length;
            if(id==="lux-bound"&&stat===mlDamageBaseElement(e.options.element)+"_resistance")add-=30;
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
        stat=mlStatKey(stat);
        return target?Math.max(...mlLinkedTargets(target).map(other=>mlEffectSelfStat(other,stat))):0;
    }
    function mlEffectResource(target,pool){
        const vars=mlEffectVars(target);
        return mlEffectNumber(vars?.[mlEffectVar(target,pool)],mlEffectStat(target,pool));
    }
    function mlActiveTeamStat(target,stat){
        if(!target)return 0;
        if(stat.startsWith("max_")&&mlEffectPools.has(stat.slice(4)))return mlEffectStat(target,stat.slice(4));
        return mlEffectPools.has(stat)?mlEffectResource(target,stat):mlCombatStat(target,stat);
    }
    function mlRestorePassiveMana(target,seconds){
        const vars=mlEffectVars(target);
        if(vars?.[mlEffectVar(target,"mana")]===undefined)return;
        const health=vars[mlEffectVar(target,"health")];
        if(health!==undefined&&health<=0)return;
        const regen=mlCombatStat(target,"mana_regen");
        if(regen>0&&mlEffectResource(target,"mana")<mlCombatStat(target,"mana")){
            mlChangeEffectResource(target,"mana",regen*seconds);
        }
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
                mlEffectState(target).reviveAt=clock()+120000;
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
        const customScale=entry.options.stat!==undefined||entry.options.percent!==undefined||entry.options.basis!==undefined;
        const scaled=scaleStat(mlTeamBaseStat(basis,stat),mlEffectNumber(percent,scale?.percent??20));
        const amount=customScale?scaled:mlEffectNumber(flat,scaled);
        const shieldStrength=entry.definition.class==="shield"&&mlStacks(target,"aqua-form")?1.5:1;
        return Math.max(0,amount*shieldStrength);
    }
    function mlApplyStatus(target,id,seconds,source,options={},shared=false){
        const definition=mlEffectDefinition(id);if(!target||target.deleted||!definition)return;
        const state=mlEffectState(target),effects=state.effects,old=effects.get(id);
        const settings=definition.jscratch??{};
        options=mlEffectSettings(definition,options);
        if(id==="embrace-goddess"&&clock()<state.reviveAt)return;
        if(id==="fatigue"&&mlStacks(target,"icengon"))return;
        if(id==="claw-mark"&&random()>=.3){mlClearStatus(target,id);return;}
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
        const e={definition,stacks,source,options,expires:clock()+duration*1000,next:old?.next??clock()+interval,interval};
        const capacity=settings.scale?mlScaledEffect(e,target):0;
        e.capacity=e.initialCapacity=capacity;
        if(id==="skill-disable")e.skill=random()<.5?"special":"ultimate";
        const limits=mlCapturePoolLimits(target);
        effects.set(id,e);
        if(id==="lifelink")mlSetResource(target,"health",Math.max(...mlLinkedTargets(target).map(other=>mlEffectResource(other,"health"))));
        mlSyncPoolLimits(limits,id);
        if((id==="shield"||id==="ultimate-shield")&&capacity>(mlEffectEntry(target,"negative-shield")?.capacity??Infinity))mlClearStatus(target,"negative-shield");
        if(id==="knockback"||id==="knockback3"){
            const meters=Math.max(0,mlEffectNumber(options.meters,id==="knockback"?5:15));
            if(meters>0)mlKnockback(target,source,meters);
        }
        if(id==="vert")mlChangeEffectResource(target,"health",mlScaledEffect(e,target,options.initialPercent,""));
        if(id==="ultimate-shield")e.convertAt=clock()+5000;
        if(id==="infinity-beans")for(const [bean,entry] of effects)if(mlBeans.has(bean))entry.expires=Infinity;
        if(id==="goddess-blessing"){
            mlCooldownDelta(target,-(stacks-(old?.stacks??0)));
            if(stacks===5){
                mlChangeEffectResource(target,"health",mlTeamBaseStat(goddessSource(source??target),"health")*.05);
                mlEffectDispel(target,"Debuff");
                mlClearStatus(target,id);
            }
        }
        if(id==="letm-cook"){
            const earned=Math.floor(stacks/10)-Math.floor((old?.stacks??0)/10);
            if(earned)mlApplyStatus(target,"invention",0,source,{stacks:earned});
        }
        if(id==="pen-testing"&&random()<stacks*.1)mlApplyStatus(target,"skill-disable",0,source);
        // One-shot displacement only needs an icon when an explicit duration was requested.
        if((id==="knockback"||id==="knockback3")&&!seconds)mlClearStatus(target,id);
        if(!shared&&options.share&&id!=="lifelink"){
            for(const other of mlLinkedTargets(target)){
                if(other!==target)mlApplyStatus(other,id,seconds,source,options,true);
            }
        }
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
            case "attack_size":return 1+mlCombatStat(target,"attack_size_bonus")/100;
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
    function mlConditionalStat(target,stat){
        switch(stat){
            case "attack_size_bonus":return mlStacks(target,"swing")?30:0;
            case "incoming_piercing_reduction":return mlStacks(target,"resistance")?50:0;
            case "incoming_piercing_flat_reduction":return 20*mlStacks(target,"armor-plating");
            case "backside_damage_taken":return (mlStacks(target,"marked")?10:0)+(mlStacks(target,"vulnerable")?25:0);
            case "periodic_damage_taken":return mlStacks(target,"plant-tether")?150:0;
            case "break_damage_taken":return mlEffectNumber(mlEffectEntry(target,"shield-break")?.definition.jscratch?.breakDamageTaken);
            default:return undefined;
        }
    }
    function mlResistanceMultiplier(target,element){
        const resistance=mlEffectStat(target,element+"_resistance");
        const plant=mlStacks(target,"plant-tether")&&(element==="earth"||element==="water");
        return (1-Math.min(resistance,100)/100)*(plant ? .25 : 1);
    }
    function mlCombatStat(target,stat){
        stat=mlStatKey(stat);
        if(stat.startsWith("max_")&&mlEffectPools.has(stat.slice(4)))stat=stat.slice(4);
        if(stat==="combat_power")return combatPower(key=>mlEffectStat(target,key));
        const match=/^(.+)_(resistance|damage)$/.exec(stat);
        if(match&&stat!=="debuff_resistance"){
            const element=mlDamageBaseElement(match[1].replaceAll("_","-"));
            return match[2]==="resistance"
                ?100*(1-mlResistanceMultiplier(target,element))
                :mlEffectStat(target,element+"_damage");
        }
        return mlEffectStat(target,stat)+(mlConditionalStat(target,stat)??0);
    }
    // A fresh simulation can request the hit stages without affecting combat decisions.
    function mlEffectDamage(target,amount,source,options={},trace){
        if(!target)return 0;
        const attack=!!source&&!options.indirect,skill=options.skill;
        const element=attack&&mlStacks(source,"inferno")&&["normal","basic"].includes(skill)
            ? "fire":mlDamageElement(options.element)||"physical";
        const blocked=reason=>{
            if(trace)trace.reason=reason;
            onDamage(target,0,element,false);
            return 0;
        };
        if(amount<=0)return blocked("zero");
        if(mlStacks(target,"indestructible")||mlStacks(target,"invincibility"))return blocked("immune");
        const baseElement=mlDamageBaseElement(element,options.baseElement);
        const secondary=Array.isArray(options.secondaryElements)?[...new Set(options.secondaryElements.map(mlDamageElement).filter(key=>key&&key!==element))]:[];
        const has=(id)=>!!mlStacks(target,id);
        if(trace)Object.assign(trace,{element,baseElement,critChance:0,critical:false,critMultiplier:1,shieldAbsorbed:0});
        if(attack&&(!mlActionValue(source,"can_attack")||
            (skill==="special"&&!mlActionValue(source,"can_special"))||
            (skill==="ultimate"&&!mlActionValue(source,"can_ultimate")))){
            return blocked("blocked");
        }
        let critical=false;
        if(attack){
            const dodgeChance=clamp(mlEffectStat(target,"dodge")/100,0,1);
            if(trace)trace.dodgeChance=dodgeChance;
            if(random()<dodgeChance)return blocked("dodged");
        }
        if(attack){
            const stealth=mlEffectEntry(source,"stealth");
            amount*=1+(mlEffectStat(source,"damage_increase")+mlEffectStat(source,baseElement+"_damage"))/100;
            if(stealth){amount*=4;mlClearStatus(source,"stealth");}
            if(skill==="basic"&&mlStacks(source,"compressed-light-sword"))
                amount*=1+mlEffectNumber(mlEffectEntry(source,"compressed-light-sword").options.bonus)/100;
            if(trace)trace.afterOffense=amount;
        }
        if(source&&(options.canCrit??(attack||options.crit===true))){
            const critChance=has("dazed")?1:
                clamp((mlCombatStat(source,"crit_rate")-mlCombatStat(target,"incoming_crit_reduction"))/100,0,1);
            critical=Boolean(options.crit??(random()<critChance));
            const critMultiplier=critical?1+mlEffectStat(source,"crit_dmg")/100:1;
            amount*=critMultiplier;
            if(trace)Object.assign(trace,{critChance,critical,critMultiplier,afterCrit:amount});
        }
        if(attack){
            if(options.useDefense??true){
                const piercing=options.usePiercing===false?0:
                    (1-clamp(mlCombatStat(target,"incoming_piercing_reduction")/100,0,1))*
                    Math.max(0,mlEffectStat(source,"piercing")-mlCombatStat(target,"incoming_piercing_flat_reduction"));
                const defenseIgnored=piercing*.005;
                const defense=mlEffectStat(target,"defense");
                const effectiveDefense=defense>0?defense*(1-defenseIgnored):0;
                const attackStat=mlEffectStat(source,"attack");
                const denominator=attackStat+effectiveDefense;
                // Keep the divisor positive when pierced defense crosses -ATK.
                const minimumDenominator=attackStat*.01;
                const defenseFactor=attackStat>0
                    ?attackStat/Math.max(minimumDenominator,denominator)
                    :Number(effectiveDefense<=0);
                amount*=defenseFactor;
                if(trace)Object.assign(trace,{defenseFactor,effectiveDefense,effectivePiercing:piercing,defenseIgnored,
                    defenseLimit:attackStat>0&&denominator<minimumDenominator,afterDefense:amount});
            }
            if(options.backside)amount*=1+mlCombatStat(target,"backside_damage_taken")/100;
            if(options.advantage&&mlActionValue(source,"elemental_advantage"))amount*=mlEffectNumber(options.advantage,1);
        }
        const elementMultiplier=mlResistanceMultiplier(target,baseElement);
        amount*=elementMultiplier;
        if(options.dot)amount*=1+mlCombatStat(target,"periodic_damage_taken")/100;
        const damageReduction=Math.min(100,mlCombatStat(target,"damage_reduction"));
        amount*=(100-damageReduction)/100;
        if(trace)Object.assign(trace,{elementMultiplier,damageReduction,afterDamageReduction:amount});
        amount*=1+mlCombatStat(target,"break_damage_taken")/100;
        const hitsShield=options.healthOnly!==true;
        const barrier=hitsShield?mlEffectEntry(target,"super-shield"):null;
        const armorWeakness=hitsShield&&has("armor-weakness");
        if(armorWeakness)mlClearStatus(target,"armor-weakness");
        if(barrier){
            if(options.empowered||armorWeakness){
                if(trace)Object.assign(trace,{beforeShields:amount,breakDamage:Math.min(barrier.capacity,amount)});
                barrier.capacity-=amount;
                if(barrier.capacity<=0){
                    mlClearStatus(target,"super-shield");mlApplyStatus(target,"freeze",8,source);
                    const definition={...barrier.definition,stat_modifiers:[]};
                    mlEffectMap(target).set("shield-break",{definition,stacks:1,options:{},expires:clock()+8000,next:Infinity});
                }
                onDamage(target,amount,element,critical,secondary);
                return 0;
            }
            amount*=1-clamp(mlCombatStat(target,"unempowered_reduction")/100,0,1);
            if(trace)trace.superShield=true;
        }
        // Shields and HP share the same hit after all damage modifiers.
        const hitAmount=amount;
        if(trace)trace.beforeShields=hitAmount;
        for(const id of hitsShield?["shield","ultimate-shield"]:[]){
            const shield=mlEffectEntry(target,id);if(!shield)continue;
            const absorbed=Math.min(shield.capacity,amount);
            if(trace)trace.shieldAbsorbed+=absorbed;
            shield.capacity-=absorbed;amount-=absorbed;
            if(shield.capacity<=0)mlClearStatus(target,id);
        }
        if(trace)trace.requestedDamage=amount;
        const dealt=Math.max(0,-mlChangeEffectResource(target,"health",-amount));
        onDamage(target,hitAmount,element,critical,secondary);
        if(attack&&(dealt||amount===0))mlEffectOnHit(target,source,element,dealt,options,secondary);
        return dealt;
    }
    function mlEffectOnHit(target,source,element,dealt,options,secondary){
        const elements=new Set([element,...secondary]);
        const apply=(id)=>mlApplyStatus(target,id,0,source);
        if(mlStacks(source,"inferno"))apply("burn");
        if(mlStacks(source,"black-ice")){
            if(elements.has("water")&&dealt>0)mlEffectDamage(target,dealt,source,{element:"dark",indirect:true});
            if(random()<.2)apply("midnight-frost");
        }
        if(elements.has("water")&&mlStacks(target,"electrocute"))apply("freeze");
        if(elements.has("water")&&mlStacks(target,"absolute-zero-field"))apply("freeze");
        if(elements.has("lightning")&&mlStacks(source,"lightning-discharge")){
            apply("charged");
            apply("lightning-fracture");
        }
        const assassin=mlEffectEntry(source,"assassin-s-touch");
        if(assassin){
            assassin.marked??=new Set();
            if(!assassin.marked.has(target)){assassin.marked.add(target);apply("marked");}
        }
        if(mlStacks(target,"assassin-s-touch")&&dealt>0)mlEffectDamage(source,dealt*.25,target,{indirect:true});
        if(["normal","basic"].includes(options.skill)&&mlStacks(source,"holy-aura")&&random()<.25){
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
        if(mlStacks(target,"broken-shard")&&dealt>0&&(elements.has("glass")||options.glass||random()<.2+.05*mlEffectNumber(options.shards))){
            mlEffectDamage(target,dealt,source,{indirect:true});
        }
        const charge=mlEffectEntry(target,"charged"),aura=mlDamageElement(options.aura);
        if(charge?.stacks===5&&((aura==="lightning"&&elements.has("water"))||(aura==="water"&&elements.has("lightning")))){
            const attacker=charge.source??source;
            const baseElement=mlDamageBaseElement("lightning",aura==="lightning"
                ? options.auraBaseElement??charge.options.baseElement : options.baseElement);
            let damage=mlEffectStat(attacker,"attack")*(aura==="lightning"?2.5:4);
            damage*=1+mlEffectStat(attacker,baseElement+"_damage")/100;
            damage*=(1+.15*mlEffectNumber(options.skillLevel))*(1+.01*mlEffectStat(attacker,"piercing"));
            const nearby=options.targets??mlEffectActors();
            const victims=aura==="lightning"?[target,...nearby.filter(other=>other!==target&&mlEffectDistance(target,other)<=mlEffectNumber(charge.options.radius,5))]:[target];
            mlClearStatus(target,"charged");
            for(const victim of new Set(victims))mlEffectDamage(victim,damage,attacker,{
                element:"lightning",baseElement,indirect:true,canCrit:true
            });
        }
        if(mlStacks(source,"swing"))mlClearStatus(source,"swing");
    }

    function mlEffectEvent(target,event,options,targets){
        if(!target)return;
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

    function mlTickEffect(target,id,e){
        const max=pool=>mlTeamBaseStat(target,pool),change=(pool,amount)=>mlChangeEffectResource(target,pool,amount);
        const damage=(amount,element,healthOnly=false)=>mlEffectDamage(target,amount,e.source,{element,indirect:true,dot:true,healthOnly});
        switch(id){
            case "burn":case "burn2":damage(mlScaledEffect(e,target),"fire",true);break;
            case "rapid-recovery":case "vert":change("health",mlScaledEffect(e,target));break;
            case "rouge":change("health",-mlScaledEffect(e,target));break;
            case "poison":damage(mlScaledEffect(e,target));break;
            case "electrocute":change("health",-mlScaledEffect(e,target));break;
            case "system-infiltration":change("mana",-mlScaledEffect(e,target));break;
            case "life-drain":case "mana-drain":{
                const pool=id==="life-drain"?"health":"mana";
                const lost=id==="life-drain"?damage(mlScaledEffect(e,target),undefined,true):-change(pool,-mlScaledEffect(e,target));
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
                    const speed=p&&e.position?Math.hypot(p.x-e.position.x,p.y-e.position.y)/Math.max(.001,(clock()-e.position.at)/1000):0;
                    e.position=p?{x:p.x,y:p.y,at:clock()}:null;
                    e.hidden=speed<=mlEffectNumber(e.options.speed,10);
                }
                while(e.next<=clock()&&e.next<=e.expires&&effects.get(id)===e){e.next+=e.interval;mlTickEffect(target,id,e);}
                if(e.convertAt<=clock()&&e.convertAt<=e.expires){
                    mlClearStatus(target,id);mlChangeEffectResource(target,"health",e.capacity);
                }else if(e.expires<=clock())mlClearStatus(target,id);
            }
            if(!effects.size&&reviveAt<=clock())mlEffectTargets.delete(target);
        }
    }
    return {
        mlEffectId,mlEffectDefinition,mlEffectMap,mlEffectEntry,mlStacks,
        mlTeamBaseStat,mlCombatStat,mlEffectResource,mlActiveTeamStat,mlChangeEffectResource,mlRestorePassiveMana,
        mlClearStatus,mlApplyStatus,mlActionValue,mlLinkedTargets,
        mlEffectDamage,mlUpdateEffects,mlEffectTargets,mlEffectEvent
    };
}

globalThis.MLCombat=Object.freeze({
    createCombat,effectCatalogPath,scaleStat,mlEffectNumber,mlStatKey,mlEffectPools,mlDamageBaseElement,combatPowerWeights
});
})();
