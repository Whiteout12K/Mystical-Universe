// A small vocabulary of effect families and editable starting points.
export {effectGroups} from '../shared/effects.js';
export const recipes=[
 {id:'cycle',name:'Discard any card to draw two',group:'Cards & minions',ability:{name:'New Perspective',trigger:'activated',target:'self',limit:'turn',discardCost:{amount:1,filter:{}},effects:[{type:'draw',amount:2}]}},
 {id:'recycle-skill',name:'Discard a Skill for damage',group:'Cards & minions',ability:{name:'Spellburst',trigger:'activated',target:'enemy-character',limit:'turn',discardCost:{amount:1,filter:{type:'skill'}},effects:[{type:'damage',amount:3}]}},
 {id:'bodies',name:'Two facedown bodies',group:'Cards & minions',ability:{name:'Facedown Reinforcements',trigger:'activated',target:'self',limit:'turn',cost:{colorless:2},effects:[{type:'summon-minions',amount:2,hp:3,def:1,atk:0}]}},
 {id:'draw',name:'Draw two cards',group:'Cards & minions',ability:{name:'Fresh Plans',trigger:'activated',target:'self',limit:'turn',cost:{colorless:2},effects:[{type:'draw',amount:2}]}},
 {id:'reclaim',name:'Recover a skill',group:'Cards & minions',ability:{name:'Recall',trigger:'activated',target:'self',effects:[{type:'recover',filter:{type:'skill'},destination:'hand'}]}},
 {id:'mill',name:'Mill the opposing deck',group:'Cards & minions',ability:{name:'Lost Pages',trigger:'activated',target:'self',cost:{shadow:1},effects:[{type:'mill',amount:2,owner:'opponent'}]}},
 {id:'bounce',name:'Return an opposing body',group:'Cards & minions',ability:{name:'Recall Wave',trigger:'activated',target:'enemy-character',cost:{water:2},effects:[{type:'return-hand'}]}},
 {id:'ward',name:'Heal + shield an ally',group:'Combat & protection',ability:{name:'Protective Recovery',trigger:'activated',target:'self-or-ally',cost:{light:1},effects:[{type:'heal',amount:2},{type:'shield',amount:2,duration:'next-turn'}]}},
 {id:'rally',name:'Strengthen the team',group:'Combat & protection',ability:{name:'Rally',trigger:'activated',target:'all-allies',cost:{colorless:2},effects:[{type:'buff',stats:{atk:1,def:1},duration:'turn'}]}},
 {id:'ready',name:'Ready another ally',group:'Combat & protection',ability:{name:'Second Wind',trigger:'activated',target:'ally',cost:{wind:2},effects:[{type:'ready'}]}},
 {id:'shatter',name:'Break shield, then deal damage',group:'Combat & protection',ability:{name:'Shatter',trigger:'activated',target:'enemy',cost:{fire:2},effects:[{type:'shield-break'},{type:'damage',amount:2}]}},
 {id:'channel',name:'Rest to create mana',group:'Mana & attachments',ability:{name:'Channel',trigger:'activated',target:'self',exhaust:true,effects:[{type:'mana',amounts:{water:1}}]}},
 {id:'burn',name:'Apply burning damage',group:'Statuses',ability:{name:'Embers',trigger:'activated',target:'enemy-character',cost:{fire:1},effects:[{type:'status',id:'burn',amount:2,turns:2}]}},
 {id:'cleanse',name:'Cleanse + restore HP',group:'Statuses',ability:{name:'Purify',trigger:'activated',target:'self-or-ally',cost:{water:1},effects:[{type:'cleanse'},{type:'heal',amount:2}]}}
];
export function addRecipe(entry,row,id){const recipe=recipes.find(r=>r.id===id);if(!recipe)throw Error('Choose an effect recipe.');const ability=structuredClone(recipe.ability);ability.id='effect-'+id+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6);entry.game.abilities??=[];entry.game.abilities.push(ability);const linked=[row.abilityId,...(row.abilityIds||[])].filter(Boolean);delete row.abilityId;delete row.abilityIds;row.abilityIds=[...new Set([...linked,ability.id])];row.generated=true;return ability;}
