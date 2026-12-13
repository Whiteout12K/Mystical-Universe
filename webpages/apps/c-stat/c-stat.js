import {loadPlayerProfile} from '../../../assets/js/player-data.js';
const STAT_ORDER=[
 "health","attack","defense","mana","mana_regen","stamina","stamina_regen",
 "crit_rate","crit_dmg","speed","piercing","healing_rate","luck",
 "gauge_gain","cooldown_red"
];

let characterDatabase={},weaponDatabase={},accessoryDatabase={},artifactDatabase={},equipmentRules={};

export async function loadJSON(path){
 try{
  const r=await fetch(path,{cache:"no-cache"});
  if(!r.ok)throw Error(`HTTP ${r.status}`);
  return await r.json();
 }catch(e){
  console.error(path,e);
  return{};
 }
}

import * as Stats from '../../../data/character-stats.mjs';
// The calculation lives in data/character-stats.mjs so JScratch's ML Game blocks use the same numbers.
const normalizeKey=Stats.normalizeKey;
const getCharacterInfo=id=>Stats.getCharacterInfo(characterDatabase,id);
const getCharacterLevel=Stats.getCharacterLevel;
const calculateCharacterStats=Stats.calculateCharacterStats;
const getCharacterEquipment=Stats.getCharacterEquipment;
const calculateFinalStats=(baseStats,equipment)=>Stats.calculateFinalStats(baseStats,equipment,{weapon:weaponDatabase,accessory:accessoryDatabase,artifact:artifactDatabase,rules:equipmentRules});
const cleanStats=Stats.cleanStats;
function num(v,f=0){
 const n=Number(v);
 return Number.isFinite(n)?n:f;
}

/* ============================================================
   PUBLIC CHARACTER STAT API
   ============================================================ */

export async function getCharacterStats(username,characterKey="c1",view="total"){
 username=String(username||"").trim();
 characterKey=String(characterKey||"c1").trim().toLowerCase();
 view=String(view||"total").trim().toLowerCase();

 if(!username)throw Error("No username.");
 if(!/^c\d+$/i.test(characterKey))throw Error("Invalid character.");

 const characterId=Number(characterKey.slice(1));

 const[
  characterDB,
  weaponDB,
  accessoryDB,
  artifactDB,
  rulesDB
 ]=await Promise.all([
  loadJSON("/images/mlg-assets/data-character.json"),
  loadJSON("/images/mlg-assets/data-weapon.json"),
  loadJSON("/images/mlg-assets/data-accessory.json"),
  loadJSON("/images/mlg-assets/data-artifact.json"),
  loadJSON("/images/mlg-assets/equipment-rules.json")
 ]);

 characterDatabase=characterDB;
 weaponDatabase=weaponDB;
 accessoryDatabase=accessoryDB;
 artifactDatabase=artifactDB;
 equipmentRules=rulesDB;

 const result=await loadPlayerProfile(username);
 if(!result)throw Error("Player Not Found.");

 const data=result?.data&&typeof result.data==="object"
  ?result.data
  :{};

 const p=data[characterKey];

 if(!p)throw Error(`The player does not have ${characterKey}.`);

 const info=getCharacterInfo(characterId);
 const level=getCharacterLevel(p);

 const baseStats=calculateCharacterStats(info,level);
 const equipment=getCharacterEquipment(p);

 const baseMap={};

 baseStats.forEach(s=>{
  baseMap[normalizeKey(s.key)]=s.current;
 });

 const calculated=calculateFinalStats(baseMap,equipment);

 const safeView=[
  "base",
  "equipment",
  "artifact",
  "total"
 ].includes(view)
  ?view
  :"total";

 const source=safeView==="equipment"
  ?calculated.mainEquipment
  :calculated[safeView];

 return{
  username:result?.username||username,
  character:{
   id:characterKey,
   character_id:String(
    info?.character_id??
    p?.character_id??
    characterKey.replace(/^c/i,"")
   ),
   name:info?.name||p?.name||characterKey,
   level,
   rarity:p?.rarity??info?.rarity??null,
   view:safeView,
   stats:cleanStats(source)
  }
 };
}

/* ============================================================
   NORMAL HTML VIEW
   ============================================================ */

function statName(name){
 const names={
  health:"Health",
  attack:"Attack",
  defense:"Defense",
  mana:"Mana",
  mana_regen:"Mana Regen (MP/s)",
  stamina:"Stamina",
  stamina_regen:"Stamina Regen (p/s)",
  crit_rate:"Crit Rate",
  crit_dmg:"Crit DMG",
  speed:"Speed",
  piercing:"Piercing",
  healing_rate:"Healing Rate",
  luck:"Luck",
  gauge_gain:"EG Gain",
  cooldown_red:"CD Red"
 };

 const key=normalizeKey(name);

 return names[key]||String(name)
  .replaceAll("_"," ")
  .replace(/\b\w/g,c=>c.toUpperCase());
}

function isPercentDisplay(name){
 return[
  "crit_rate",
  "crit_dmg",
  "healing_rate",
  "gauge_gain",
  "cooldown_red"
 ].includes(normalizeKey(name));
}

function formatNumber(v){
 const n=Number(v);

 if(!Number.isFinite(n))return"0";
 if(Number.isInteger(n))return n.toLocaleString();

 return n.toLocaleString(undefined,{maximumFractionDigits:2});
}

function formatStat(name,v){
 return`${formatNumber(v)}${isPercentDisplay(name)?"%":""}`;
}

function escapeHTML(v){
 return String(v??"")
  .replaceAll("&","&amp;")
  .replaceAll("<","&lt;")
  .replaceAll(">","&gt;")
  .replaceAll('"',"&quot;")
  .replaceAll("'","&#039;");
}

function createTotalStatRow(key,calculated){
 const base=num(calculated.base[key]);
 const equipment=num(calculated.mainEquipment[key]);
 const artifact=num(calculated.artifact[key]);
 const total=num(calculated.total[key]);

 return`
 <div class="stat">
  <span class="stat-name">${escapeHTML(statName(key))}</span>
  <span class="stat-values">
   <span class="stat-total">${escapeHTML(formatStat(key,total))}</span>
   ${equipment?`<span class="stat-equipment">+${escapeHTML(formatStat(key,equipment))}</span>`:""}
   ${artifact?`<span class="stat-artifact">+${escapeHTML(formatStat(key,artifact))}</span>`:""}
   <span class="stat-base">(${escapeHTML(formatStat(key,base))})</span>
  </span>
 </div>`;
}

export async function renderCharacterStats(username,characterKey="c1"){
 const output=await getCharacterStats(username,characterKey,"total");

 const characterId=Number(characterKey.slice(1));
 const p={};

 const info=getCharacterInfo(characterId);

 /*
  Recalculate the detailed values for the visual page.
 */

 const result=await loadPlayerProfile(username);
 const data=result?.data||{};
 const playerCharacter=data[characterKey];

 const level=getCharacterLevel(playerCharacter);
 const baseStats=calculateCharacterStats(info,level);
 const equipment=getCharacterEquipment(playerCharacter);
 const baseMap={};

 baseStats.forEach(s=>{
  baseMap[normalizeKey(s.key)]=s.current;
 });

 const calculated=calculateFinalStats(baseMap,equipment);

 const keys=Object.keys(calculated.total).sort((a,b)=>{
  const ai=STAT_ORDER.indexOf(a);
  const bi=STAT_ORDER.indexOf(b);

  if(ai<0&&bi<0)return a.localeCompare(b);
  if(ai<0)return 1;
  if(bi<0)return-1;

  return ai-bi;
 });

 document.getElementById("app").innerHTML=`
 <main class="stats-page">
  <header class="header">
   <div>
    <h1 class="title">${escapeHTML(output.character.name)}</h1>
    <p class="subtitle">${escapeHTML(characterKey.toUpperCase())}</p>
   </div>
   <div class="level">LEVEL ${output.character.level}</div>
  </header>

  <section class="panel">
   <div class="panel-title">Total Stats</div>

   <div class="legend">
    <span>Total</span>
    <span>Main Equipment</span>
    <span>Artifact</span>
    <span>Base</span>
   </div>

   <div class="stats">
    ${keys.map(key=>createTotalStatRow(key,calculated)).join("")}
   </div>
  </section>
 </main>`;

 return output;
}

/* ============================================================
   DIRECT SCRIPT MODE
   c-stat.js?username=Avery&c=c1&api=true
   ============================================================ */

export async function run(){
 const params=new URLSearchParams(location.search);
 const username=params.get("username")?.trim()||"";
 const character=params.get("c")?.trim().toLowerCase()||"c1";
 const view=params.get("view")?.trim().toLowerCase()||"total";
 const api=params.get("api")==="true";

 try{
  if(api){
   const output=await getCharacterStats(username,character,view);

   document.open();
   document.write(JSON.stringify(output,null,2));
   document.close();

   return output;
  }

  return await renderCharacterStats(username,character);
 }catch(e){
  console.error(e);

  const output={
   error:"Character Stats Error",
   message:e?.message||"Could not calculate character stats."
  };

  if(api){
   document.open();
   document.write(JSON.stringify(output,null,2));
   document.close();
  }else if(document.getElementById("app")){
   document.getElementById("app").innerHTML=`
   <div class="stats-page">
    <div class="error">
     <h2>${escapeHTML(output.error)}</h2>
     <p>${escapeHTML(output.message)}</p>
    </div>
   </div>`;
  }

  return output;
}}