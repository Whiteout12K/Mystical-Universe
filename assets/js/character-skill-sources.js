// Unqualified skill IDs belong to the receiving character; c20.B1 is explicit.
export function parseSkillReference(value){
 const match=String(value).match(/^(c\d+[a-z]*)\.([A-Za-z][\w-]*)$/i);
 return match?{characterId:match[1].toLowerCase(),skillId:match[2]}:null;
}
export function localSkillId(value){return parseSkillReference(value)?.skillId||String(value);}
function ownSourceIds(roster,id,seen=new Set()){
 if(seen.has(id))return [];seen.add(id);
 const character=roster[id]||{},base=character.base_character;
 return [...(base?ownSourceIds(roster,base,seen):[]),...(!base||character.skill_file?[id]:[])];
}
function listedSkills(roster,id){
 const character=roster[id]||{},base=roster[character.base_character]||{};
 const skills=Array.isArray(character.skills)?character.skills:[...(base.skills||[]).map(key=>character.skill_overrides?.[key]||key),...(character.additional_skills||[])];
 return [...skills,...Object.values(character.skill_overrides||{}),...(character.skill_variants||[]).flatMap(variant=>Object.values(variant.skill_overrides||{}))];
}
// Include reference sources for fetching, without merging their unqualified keys.
export function skillSourceIds(roster,id,seen=new Set()){
 if(seen.has(id))return [];seen.add(id);
 const own=ownSourceIds(roster,id),sources=[...own];
 for(const owner of new Set([...own,id]))for(const key of listedSkills(roster,owner)){
  const reference=parseSkillReference(key);
  if(reference&&roster[reference.characterId])sources.push(...skillSourceIds(roster,reference.characterId,seen));
 }
 return [...new Set(sources)];
}
export function skillSourcePath(roster,id){
 const base=String(id).match(/^c\d+/i)?.[0]||id;
 return roster[id]?.skill_file||`${roster[id]?.skills_path||'/images/mlg-assets/Characters/'+base.toUpperCase()}/${id}.json`;
}
export function mergeSkillSources(roster,sources,id){
 const result=Object.assign({},...ownSourceIds(roster,id).map(key=>sources[key]||{}));
 for(const key of listedSkills(roster,id)){
  const reference=parseSkillReference(key);if(!reference)continue;
  const owner=roster[reference.characterId];if(!owner)continue;
  const definitions=Object.assign({},...ownSourceIds(roster,reference.characterId).map(source=>sources[source]||{}));
  const sourceKey=Object.keys(definitions).find(key=>key.toLowerCase()===reference.skillId.toLowerCase());
  if(!sourceKey)continue;
  result[key]={...definitions[sourceKey],skill_source:{character_id:reference.characterId,skill_id:sourceKey,name:owner.name||owner.nickname||reference.characterId,skills_path:owner.skills_path||roster[owner.base_character]?.skills_path||'/images/mlg-assets/Characters/'+reference.characterId.toUpperCase()}};
 }
 return result;
}

export function groupInheritedSkills(keys){
 const unique=[...new Set(keys)];
 return [...unique.filter(key=>!parseSkillReference(key)&&!/(?:^|-)Dupes$/i.test(key)),...unique.filter(key=>!parseSkillReference(key)&&/(?:^|-)Dupes$/i.test(key)),...unique.filter(key=>parseSkillReference(key))];
}
