import {ownsCharacter} from '../../../data/character-build-defaults.mjs';
import {parseSkillReference} from '../character-skill-sources.js';
import {availableSkills,skillGroups} from './character-build-model.js';

export function accountSkillAvailability(data,roster,id,definitions,variant=0){
 const character=roster[id]||{};
 return Object.fromEntries(skillGroups.map(group=>[group.key,availableSkills(character,definitions,group.prefix,variant).filter(key=>{
  if(!ownsCharacter(data,id))return false;
  const reference=parseSkillReference(key),owner=reference?.characterId||id,skill=reference?.skillId||key;
  if(!ownsCharacter(data,owner))return false;
  const match=skill.match(/^([BSUT])(\d+)/i);if(!match)return false;
  const type={B:1,S:2,U:3,T:4}[match[1].toUpperCase()],index=Number(roster[owner]?.id||owner.match(/^c(\d+)/)?.[1])-1;
  const owned=Number(data['c_skill'+type+'_owned']?.[index]?.[Number(match[2])-1])>0;
  // Preserve the existing default basic for the character's own kit only.
  return owned||(!reference&&skill==='B1');
 })]));
}
export function restrictAccountPlan(plan,data,roster,definitions){
 const restrict=(id,loadout)=>{
  const allowed=accountSkillAvailability(data,roster,id,definitions[id]||{},loadout?.variant||0);
  return {...loadout,...Object.fromEntries(skillGroups.map(group=>[group.key,(loadout?.[group.key]||[]).map(key=>allowed[group.key].includes(key)?key:'')]))};
 };
 const loadouts=Object.fromEntries(Object.entries(plan.loadouts||{}).map(([id,loadout])=>[id,restrict(id,loadout)]));
 const forms=Object.fromEntries(Object.entries(plan.forms||{}).map(([id,form])=>[id,{...form,loadout:restrict(id,form.loadout)}]));
 const r=plan.resonance,allowed=r&&accountSkillAvailability(data,roster,r.id,definitions[r.id]||{});
 return {...plan,loadouts,forms,technical:Object.fromEntries(Object.entries(loadouts).map(([id,loadout])=>[id,loadout.technical?.[0]||''])),resonance:r&&allowed.technical.includes(r.skill)?r:null};
}
