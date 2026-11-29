import {createStarterPresetData} from './player-registration.mjs';
import {CHARACTER_BUILD_DEFAULTS_VERSION,emptyCharacterBuild} from './character-build-defaults.mjs';
export const ownerProfiles=['Avery','Admin'];
export const isLocalHost=hostname=>/^(localhost|.*\.localhost|127(?:\.\d{1,3}){3}|\[::1\]|::1)$/.test(hostname||'');
export const localOwner=(username,hostname)=>isLocalHost(hostname)&&ownerProfiles.includes(username);
export function profilePreset(current,mode,roster){
 if(!['starter','all','reset'].includes(mode))throw Error('Choose a profile preset.');
 const data=structuredClone(current),starter=createStarterPresetData();
 // Return equipped items before replacing the character selections.
 for(const [key,character]of Object.entries(data))if(/^c\d+[a-z]?$/.test(key))for(const [slot,items]of Object.entries(character?.equip||{})){
  const inventory=slot.startsWith('artifact')?'inventory2':'inventory1';data[inventory]||=[];
  for(const item of Array.isArray(items)?items:[])if(!data[inventory].some(other=>JSON.stringify(other)===JSON.stringify(item)))data[inventory].push(item);
 }
 const ids=Object.keys(roster).filter(id=>/^c\d+[a-z]?$/.test(id)),originals=ids.filter(id=>/^c\d+$/.test(id));
 data.c_owned=Array(Math.max(0,...originals.map(id=>Number(id.slice(1))))).fill(0);data.c_alter_owned={};data.character_builds={};
 for(const key of ['c_equipped_skills','c_skill1_owned','c_skill2_owned','c_skill3_owned','c_skill4_owned','c_costume_owned','c_costume_equipped'])data[key]=[];
 for(const id of new Set([...Object.keys(data).filter(id=>/^c\d+[a-z]?$/.test(id)),...ids])){
  const character=roster[id]||{},owned=mode==='all'&&ids.includes(id)||mode==='starter'&&['c1','c2','c4'].includes(id);
  const equipped=mode!=='reset'&&['c1','c2','c4'].includes(id)?starter[id]:null;
  data[id]=equipped?structuredClone(equipped):{Id:Number(id.match(/\d+/)[0]),name:character.name||id,rarity:({C:1,UN:2,R:3,SR:4,SSR:5,UR:6,LR:7}[String(character.rarity).toUpperCase()]||Number(character.rarity)||1),level:1,xp:0,star_level:0,equip:{weapon:[],accessory:[],artifact1:[],artifact2:[],artifact3:[],artifact4:[]}};
  if(!owned)continue;
  if(/^c\d+$/.test(id)){const index=Number(id.slice(1))-1;data.c_owned[index]=1;data.c_equipped_skills[index]=[1,0,0,0,0,0];}else data.c_alter_owned[id]=1;
  const build=emptyCharacterBuild();
  if(equipped){const gear=equipped.equip;build.gear={weapon:gear.weapon?.[0]?'w'+gear.weapon[0].id:'',accessory:gear.accessory?.[0]?'a'+gear.accessory[0].id:'',artifacts:[1,2,3,4].map(n=>gear['artifact'+n]?.[0]?'o'+gear['artifact'+n][0].id:''),artifactRarity:'SSR'};}
  data.character_builds[id]=build;
 }
 data.character_build_defaults_version=CHARACTER_BUILD_DEFAULTS_VERSION;
 data.mc_skill_tree_unlock=[];
 return data;
}
