import {dynamicValue} from '../assets/js/dynamic-values.js';

export const playableSkillSlots = Object.freeze({
    basic:["basic",0,"B1"], special1:["special",0,"S1"], special2:["special",1,"S2"],
    technical:["technical",0,"T1"], ultimate:["ultimate",0,"U1"]
});
export function equipStarterSkills(save){
    for(const id of ["c1","c2","c10"]){
        const index=Number(id.slice(1))-1;
        if(!save.c_owned?.[index])continue;
        const loadout=save.character_builds?.[id]?.loadout;
        if(!loadout)continue;
        for(const [group,slot,key] of Object.values(playableSkillSlots)){
            const category={basic:1,special:2,ultimate:3,technical:4}[group];
            const owned=save[`c_skill${category}_owned`]??=[];
            (owned[index]??=[])[Number(key.slice(1))-1]=1;
            if(!(loadout[group]??=[])[slot])loadout[group][slot]=key;
        }
        const equipped=(save.c_equipped_skills??=[])[index]??=[];
        const slots=[loadout.basic[0],...loadout.special.slice(0,2),loadout.ultimate[0],...loadout.technical.slice(0,2)];
        for(const [slot,key] of slots.entries()){
            const number=/^[BSUT](\d+)$/.exec(key)?.[1];
            if(number)equipped[slot]=Number(number);
        }
    }
    return save;
}
// Shared by the game HUD and the website's equipment picker.
export const skillElements = record => record?.combat?.elements ?? [];
export const skillElementColorKey = element => element === "shadow" ? "dark" : element;
export const skillLevel = (save, character, id, record) => {
    const level = Number(save?.skill_levels?.[character]?.[id] ?? save?.default_skill_level ?? 1);
    return Math.min(record?.max_level ?? 10, Math.max(1, Math.floor(level) || 1));
};
export const skillValue = (record, key, level) => dynamicValue(record, key, level) ?? 0;
