import '../../../JScratch/js/combat.js';
import {PARTY_ELEMENTS,PARTY_STAT_GROUPS} from '../../../data/party-stat-catalog.mjs';

const {createCombat,mlEffectPools,scaleStat}=globalThis.MLCombat;
export const statGroups=PARTY_STAT_GROUPS;
export const elements=PARTY_ELEMENTS;
export const numberStats=statGroups.flatMap(group=>group.rows);
const pairs=PARTY_ELEMENTS.flatMap(({id,label})=>[
    {key:id+'_resistance',label:label+' resistance',percent:true},
    {key:id+'_damage',label:label+' damage',percent:true}
]);
export const statFields=[...numberStats,...pairs];
const manualEffectsId='damage-tester-adjustments';

function actor(baseStats,team){
    const variables={};
    for(const [stat,value] of Object.entries(baseStats)){
        variables[stat]=value;
        if(mlEffectPools.has(stat))variables['max_'+stat]=value;
    }
    return {baseStats,variables,team};
}

function makeFight(config,catalog){
    const attacker=actor(config.attacker,'attacker'),target=actor(config.target,'opponent');
    // Always replay a fresh single hit. A high roll keeps chance-based secondary
    // procs out of the examples, while the ordinary combat code still handles gates.
    const definitions={...catalog,[manualEffectsId]:{
        name:'Manual adjustments',type:'Adjustment',stat_modifiers:config.adjustments
    }};
    const combat=createCombat({
        getCatalog:()=>definitions,
        random:()=>1-Number.EPSILON,
        actors:()=>[attacker,target],
        partyAffinity:()=>config.partyAffinity??''
    });
    if(config.adjustments.length)combat.mlApplyStatus(attacker,manualEffectsId,'i',attacker);
    for(const effect of config.effects){
        const recipient=effect.side==='target'?target:attacker;
        combat.mlApplyStatus(recipient,effect.id,0,attacker,{...effect.options,stacks:effect.stacks});
    }
    return {combat,attacker,target};
}

function resolveHit(config,catalog,crit){
    const {combat,attacker,target}=makeFight(config,catalog);
    const stats=side=>Object.fromEntries(statFields.map(({key})=>[key,combat.mlCombatStat(side,key)]));
    const attackerStats=stats(attacker),targetStats=stats(target);
    const power={base:combat.mlTeamBaseStat(attacker,'combat_power'),total:combat.mlCombatStat(attacker,'combat_power')};
    const activeEffects=config.effects.map(effect=>{
        const recipient=effect.side==='target'?target:attacker;
        return combat.mlEffectEntry(recipient,effect.id)?.stacks??0;
    });
    const baseDamage=config.scaling.reduce((sum,{stat,percent})=>sum+(
        stat==='flat'?percent:scaleStat(attackerStats[stat]??combat.mlCombatStat(attacker,stat),percent)
    ),0);
    const hp=combat.mlEffectResource(target,'health'),trace={};
    const canCrit=config.hit.canCrit??!config.hit.indirect;
    const dealt=combat.mlEffectDamage(target,baseDamage,attacker,{...config.hit,canCrit,crit},trace);
    return {baseDamage,dealt,trace,hp,remaining:combat.mlEffectResource(target,'health'),attackerStats,targetStats,activeEffects,power};
}

export function previewDamage(config,catalog){
    const normal=resolveHit(config,catalog,false),critical=resolveHit(config,catalog,true);
    const critChance=normal.trace.critChance??0;
    const landChance=1-(normal.trace.dodgeChance??0);
    return {normal,critical,critChance,landChance,
        average:landChance*((1-critChance)*normal.dealt+critChance*critical.dealt)};
}
