// Final character stats: base stats grown by level, plus equipped weapon, accessory and artifacts.
// Shared by the Character Stats page (webpages/apps/c-stat/c-stat.js) and JScratch's ML Game blocks,
// so both always calculate the same numbers.
import {getEquipmentStatEntries,getArtifactMainStat,getArtifactSubStats,equipmentStatKey} from '../webpages/apps/c-stat/equipment-stats.js';

export {PARTY_STAT_KEYS} from './party-stat-catalog.mjs';

export const STAT_ORDER=["health","attack","defense","mana","mana_regen","stamina","stamina_regen","crit_rate","crit_dmg","speed","piercing","healing_rate","luck","gauge_gain","cooldown_red"];
export const DATA_PATHS={character:"/images/mlg-assets/data-character.json",weapon:"/images/mlg-assets/data-weapon.json",accessory:"/images/mlg-assets/data-accessory.json",artifact:"/images/mlg-assets/data-artifact.json",rules:"/images/mlg-assets/equipment-rules.json"};
const num=(v,f=0)=>{const n=Number(v);return Number.isFinite(n)?n:f;};
export const normalizeKey=equipmentStatKey;
export function rankingStatKeys(info){
    return [...new Set(["health","attack","defense","crit_rate","crit_dmg","piercing","mana",normalizeKey(info?.stat_change_by_level?.unique_stat)])].filter(key=>STAT_ORDER.includes(key));
}

// "C1", "c1" and 1 all mean c1; alter forms keep their letter ("c1b").
export function characterKey(value){
    const text=String(value??"").trim().toLowerCase();
    if(/^\d+$/.test(text))return "c"+text;
    if(!/^c\d+[a-z]?$/.test(text))throw new Error("Character must look like C1, c2 or c20b: "+value);
    return text;
}
export function getCharacterInfo(db,id){
    const key=typeof id==="number"||/^\d+$/.test(String(id))?`c${id}`:String(id).toLowerCase(),list=db?.characters;
    let info=db?.[key]??list?.[key]??(Array.isArray(list)&&/^c\d+$/.test(key)?list[Number(key.slice(1))-1]:null)??{};
    // Alter forms without their own stats use their base character's stats.
    if(!info.base_stats&&info.base_character){const base=getCharacterInfo(db,info.base_character);info={...info,base_stats:base.base_stats,stat_change_by_level:info.stat_change_by_level??base.stat_change_by_level};}
    return info;
}
function getDatabaseItem(db,id,prefix){
    const key=`${prefix}${id}`;
    if(db?.[key])return db[key];
    if(db?.items?.[key])return db.items[key];
    if(Array.isArray(db))return db.find(x=>Number(x?.id??x?.artifact_id)===Number(id))||{};
    return {};
}
export function getCharacterLevel(p){
    for(const v of [p?.level,p?.lv,p?.character_level,p?.char_level]){const n=Number(v);if(Number.isFinite(n)&&n>0)return Math.floor(n);}
    return 1;
}
// Level growth: base * (1 + weight * (level - 1)) for main stats and the unique stat; other stats stay at base.
export function calculateCharacterStats(info,level){
    const base=info?.base_stats||{},f=info?.stat_change_by_level||{},main=Array.isArray(f.main_stat)?f.main_stat:[];
    const unique=typeof f.unique_stat==="string"?f.unique_stat:null,mainWeight=num(f.main_stat_weight),uniqueWeight=num(f.unique_stat_weight);
    return Object.entries(base).reduce((rows,[key,val])=>{
        const n=Number(val);if(!Number.isFinite(n))return rows;
        const weight=main.includes(key)?mainWeight:unique===key?uniqueWeight:0;
        rows.push({key,base:n,current:level>1?n+n*weight*(level-1):n});return rows;
    },[]);
}
const firstItem=v=>Array.isArray(v)?v[0]||null:v&&typeof v==="object"?v:null;
export function getCharacterEquipment(p){
    const e=p?.equip||p?.equipment||p?.equipped||{};
    return {weapon:firstItem(e.weapon),accessory:firstItem(e.accessory),artifacts:[firstItem(e.artifact1),firstItem(e.artifact2),firstItem(e.artifact3),firstItem(e.artifact4)].filter(Boolean)};
}
function isPercentStat(type,name){
    const key=normalizeKey(name);
    if(key==="gauge_gain"||key==="cooldown_red")return false;
    if(String(type||"").trim()==="%")return true;
    if(String(type||"").trim()==="+")return false;
    return ["crit_rate","crit_dmg","healing_rate"].includes(key);
}
const isDirectAdditionalStat=name=>["gauge_gain","cooldown_red","crit_rate","crit_dmg","healing_rate"].includes(normalizeKey(name));
export function collectEquipmentStats(equipment,dbs){
    const additive={},artifactAdditive={},artifactPercent={};
    const add=(map,name,value)=>{const key=normalizeKey(name),n=Number(value);if(key&&Number.isFinite(n))map[key]=(map[key]||0)+n;};
    for(const type of ["weapon","accessory"]){
        const item=equipment[type];if(!item)continue;
        const info=getDatabaseItem(type==="weapon"?dbs.weapon:dbs.accessory,item.id,type==="weapon"?"w":"a"),level=num(item.level,info?.level||1);
        for(const stat of getEquipmentStatEntries(info,level))add(additive,stat.name,stat.value);
    }
    const rules=dbs.rules?.artifacts?.stat_scaling;
    for(const item of equipment.artifacts||[]){
        const info=getDatabaseItem(dbs.artifact,item.id,"o"),level=num(item.level,info?.level||1);
        for(const stat of [getArtifactMainStat(info,item,level,rules),...getArtifactSubStats(item,rules)].filter(Boolean)){
            if(isDirectAdditionalStat(stat.name))add(artifactAdditive,stat.name,stat.value);
            else if(isPercentStat(stat.type,stat.name))add(artifactPercent,stat.name,stat.value);
            else add(artifactAdditive,stat.name,stat.value);
        }
    }
    return {additive,artifactAdditive,artifactPercent};
}
export function calculateFinalStats(baseStats,equipment,dbs){
    const eq=collectEquipmentStats(equipment,dbs),base={},mainEquipment={},artifact={},total={};
    const keys=new Set([...Object.keys(baseStats),...Object.keys(eq.additive),...Object.keys(eq.artifactAdditive),...Object.keys(eq.artifactPercent),"gauge_gain","cooldown_red"]);
    for(const key of keys){
        const b=num(baseStats[key]),e=num(eq.additive[key]),a=num(eq.artifactAdditive[key]),p=num(eq.artifactPercent[key]),additive=b+e+a;
        base[key]=b;mainEquipment[key]=e;artifact[key]=a+additive*(p/100);total[key]=additive*(1+p/100);
    }
    return {base,mainEquipment,artifact,total};
}
export function cleanStats(stats){
    const result={},clean=value=>Number.isInteger(value)?value:Number(value.toFixed(10));
    for(const key of STAT_ORDER)if(Object.prototype.hasOwnProperty.call(stats,key)){const value=Number(stats[key]);if(Number.isFinite(value))result[key]=clean(value);}
    for(const key of Object.keys(stats)){if(Object.prototype.hasOwnProperty.call(result,key))continue;const value=Number(stats[key]);if(Number.isFinite(value))result[key]=clean(value);}
    return result;
}
// Everything at once from loaded databases and a player's save data.
export function computeCharacterStats(dbs,saveData,key){
    key=characterKey(key);
    const info=getCharacterInfo(dbs.character,key),baseKey=/^c\d+[a-z]$/.test(key)?key.replace(/[a-z]$/,""):key;
    const p=saveData?.[key]&&Object.keys(saveData[key]).length?saveData[key]:saveData?.[baseKey]||{};
    const level=getCharacterLevel(p),baseMap={};
    for(const s of calculateCharacterStats(info,level))baseMap[normalizeKey(s.key)]=s.current;
    const calculated=calculateFinalStats(baseMap,getCharacterEquipment(p),dbs);
    return {id:key,name:info?.name||p?.name||key,level,rarity:p?.rarity??info?.rarity??null,stats:cleanStats(calculated.total),breakdown:calculated};
}
