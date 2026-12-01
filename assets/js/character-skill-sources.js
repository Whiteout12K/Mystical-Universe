// Forms may own a small skill file and inherit the rest from their base character.
export function skillSourceIds(roster,id,seen=new Set()){
 if(seen.has(id))return [];seen.add(id);
 const character=roster[id]||{},base=character.base_character;
 const inherited=base?skillSourceIds(roster,base,seen):[];
 return [...inherited,...(!base||character.skill_file?[id]:[])];
}
export function skillSourcePath(roster,id){
 const base=String(id).match(/^c\d+/i)?.[0]||id;
 return roster[id]?.skill_file||`${roster[id]?.skills_path||'/images/mlg-assets/Characters/'+base.toUpperCase()}/${id}.json`;
}
export function mergeSkillSources(roster,sources,id){return Object.assign({},...skillSourceIds(roster,id).map(key=>sources[key]||{}));}
