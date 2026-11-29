import {skillSourceIds,skillSourcePath,mergeSkillSources} from '../character-skill-sources.js';
import {characterSkillDefinitions} from './character-build-model.js';
import {json, resolveCharacter} from './core.js';
let pending;
export function buildCatalog({refresh=false}={}) {
  if(refresh)pending=null;
  if (!pending) pending = Promise.all([
    json('/images/mlg-assets/data-character.json'), json('/data/skill-catalog.json'), json('/images/mlg-assets/data-effects.json'),
    json('/images/mlg-assets/data-weapon.json'), json('/images/mlg-assets/data-accessory.json'), json('/images/mlg-assets/data-artifact.json'), json('/data/character-build-rules.json')
  ]).then(([roster, catalog, effects, weapons, accessories, artifacts, guides]) => ({
    roster, effects, catalogs: {weapons, accessories, artifacts}, guides,
    character: id => { const character=resolveCharacter(roster,id); return character ? {...character,effect_targets:guides[id]?.effect_targets||character.effect_targets} : null; },
    skills: id => characterSkillDefinitions(mergeSkillSources(roster,catalog.sources,id),resolveCharacter(roster,id))
  })).catch(error => { pending = null; throw error; });
  return pending;
}

// Refresh authored skill data when opening Used by; never require an index rebuild
// for skill renames, descriptions, effect references, or star-level edits.
let refreshingSkills;
export function refreshBuildSkills(context) {
  if(refreshingSkills)return refreshingSkills;
  const sources=[...new Set(Object.keys(context.roster).filter(id=>/^c\d+[a-z]*$/i.test(id)&&(context.character(id)?.skills?.length||Number(context.character(id)?.id)===4||Object.keys(context.skills(id)).length)).flatMap(id=>skillSourceIds(context.roster,id)))];
  refreshingSkills=Promise.all(sources.map(async id=>{
    const path=id==='c4'?(context.character(id)?.skills_path||'/images/mlg-assets/Characters/C4')+'/skill-tree.json':skillSourcePath({...context.roster,[id]:{...context.character(id),...context.roster[id]}},id);
    const response=await fetch(path,{cache:'no-cache'});
    if(response.status===404)return [id,{}];
    if(!response.ok)throw Error('Skill data could not refresh.');
    const data=await response.json();
    return [id,id==='c4'?Object.fromEntries(Object.entries(data.nodes||{}).map(([key,node])=>['tree-'+key,node])):data];
  })).then(entries=>{
    const live=Object.fromEntries(entries);
    return {...context,skills:id=>characterSkillDefinitions(mergeSkillSources(context.roster,live,id),context.character(id))};
  }).finally(()=>{refreshingSkills=null;});
  return refreshingSkills;
}
