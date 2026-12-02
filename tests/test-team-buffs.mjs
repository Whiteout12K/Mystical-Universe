import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeTeamBuffs,parseBuffPercentages} from '../assets/js/site-enhancements/team-buff-model.js';
const makePlan=()=>({team:['c1','c2'],support:'c3',loadouts:{c1:{basic:['B1']},c2:{basic:['B1']},c3:{technical:['T1']}},stars:{c1:0,c2:0,c3:0},equipment:{}});
function fixture(skills,effects={},catalogs={}){
 const roster={c1:{name:'One',skills:['B1','S1','T1','Dupes'],affiliation:['Cohort A']},c2:{name:'Two',skills:['B1','T1','Dupes'],affiliation:['Cohort B']},c3:{name:'Three',skills:['B1','T1','Dupes'],affiliation:['Cohort A']}};
 return {roster,effects,catalogs,character:id=>roster[id],skills:id=>skills[id]||{}};
}
const value=(result,id,stat)=>result.find(row=>row.id===id).totals.find(row=>row.stat===stat)?.value||0;
test('max skill values combine self buffs with team buffs without mixing damage and attack',()=>{
 const context=fixture({c1:{B1:{name:'Self',description:'Increases attack by <b><span data-dmg="value1"></span>%</b>.',dynamic_values:{value1:{base:10,scaling:'skill-level'}},level_multiplier:.1}},c2:{B1:{name:'Party',description:'Increases attack for all allies and self by +20%. Increases damage for all allies and self by +15%.'}}});
 const result=analyzeTeamBuffs(context,makePlan());
 assert.equal(value(result,'c1','attack'),39);assert.equal(value(result,'c2','attack'),20);assert.equal(value(result,'c1','damage'),15);
});
test('support contributes only Technical and selected Star Levels gate passives',()=>{
 const context=fixture({c1:{B1:{},Dupes:{additional:[{level:2,text:'Increase attack by +30%.'}]}},c3:{B1:{description:'The team gains +90% attack.'},T1:{description:'The team gains +10% damage increase.'}}});
 const plan=makePlan();let result=analyzeTeamBuffs(context,plan);assert.equal(value(result,'c1','damage'),10);assert.equal(value(result,'c1','attack'),0);
 plan.stars.c1=2;result=analyzeTeamBuffs(context,plan);assert.equal(value(result,'c1','attack'),30);
});
test('element damage and enemy resistance reduction stay separate from damage coefficients',()=>{
 const context=fixture({c1:{B1:{description:'Deals 250% of attack as fire damage. Increases [Fire] damage by +25%. Reduces opponent [Fire] resistance by -20%.'}}});
 const result=analyzeTeamBuffs(context,makePlan());assert.equal(value(result,'c1','attack'),0);assert.equal(value(result,'c1','fire_damage'),25);assert.equal(value(result,'c1','fire_resistance_reduction'),20);assert.equal(value(result,'c2','fire_resistance_reduction'),20);
});
test('tiered effects use their highest tier and duplicate effect applications do not add twice',()=>{
 const context=fixture({c1:{B1:{description:'Self gains [Boost].'}},c2:{B1:{description:'Grants [Boost] to all allies and self.'}}},{boost:{name:'Boost',type:'Buff',description:'Increases attack by +15%/+30%/+45%.'}});
 const result=analyzeTeamBuffs(context,makePlan());assert.equal(value(result,'c1','attack'),45);assert.equal(value(result,'c2','attack'),45);
});
test('finite effect stacks use the provider cap and structured modifiers do not duplicate prose',()=>{
 const context=fixture({c1:{B1:{description:'Gain [Touch] for self and all allies up to a max of 25 stacks.'}}},{touch:{name:'Touch',type:'Buff',description:'Increase crit rate and damage by +1% per stack.',stat_modifiers:[{stat:'critRate',operation:'add',value:1,per_stack:true},{stat:'critDmg',operation:'add',value:1,per_stack:true}]}});
 const result=analyzeTeamBuffs(context,makePlan());for(const id of ['c1','c2']){assert.equal(value(result,id,'crit_rate'),25);assert.equal(value(result,id,'crit_damage'),25);assert.equal(value(result,id,'damage'),0);}
});
test('infinite and stat-based formulas remain outside finite totals',()=>{
 const context=fixture({c1:{B1:{description:'Gain [Flash]. Gain [Prince].'}}},{flash:{name:'Flash',type:'Buff',description:'Increases attack by +1% per stack (Infinite Stacks).'},prince:{name:'Prince',type:'Buff',description:'Gain crit rate equal to 0.5% of defense.',stat_modifiers:[{stat:'critRate',operation:'from_stat',source:'defense',value:.5}]}});
 const result=analyzeTeamBuffs(context,makePlan());assert.equal(value(result,'c1','attack'),0);assert.equal(value(result,'c1','crit_rate'),0);assert(result[0].unresolved.some(row=>/limit/.test(row.reason)));assert(result[0].unresolved.some(row=>/stats/.test(row.reason)));
});
test('equipment passives and unlocked set bonuses contribute without unequipped items',()=>{
 const context=fixture({}, {}, {weapons:{w1:{name:'Weapon',reference_sections:[{title:'Passives',paragraphs:['Increase attack by +20%.']}]}},artifacts:{o1:{name:'Set',set_bonuses:[{pieces:2,description:['Increase attack by +15%.']},{pieces:4,description:['Increase damage by +30%.']}]}}});
 const plan=makePlan();plan.equipment.c1={weapon:'w1',artifacts:['o1','o1']};const result=analyzeTeamBuffs(context,plan);assert.equal(value(result,'c1','attack'),35);assert.equal(value(result,'c1','damage'),0);assert.equal(value(result,'c2','attack'),0);
});
test('named cohorts restrict recipients and count actual main-team members',()=>{
 const context=fixture({c1:{T1:{description:'Plants a banner which boosts all Cohort A cohort members.',additional:[{text:'+15% damage increase for each same cohort member in the party (max 3 stacks).'}]}}});
 const plan=makePlan();plan.loadouts.c1={technical:['T1']};const result=analyzeTeamBuffs(context,plan);assert.equal(value(result,'c1','damage'),15);assert.equal(value(result,'c2','damage'),0);
});
test('base and explicitly additional point bonuses sum at the documented cap',()=>{
 const parsed=parseBuffPercentages('Damage of skills increases by +10%. Gain an additional +5% damage increase for each point in the light meter.',{owner:'c1',context:'The light meter can reach a maximum of 20 points.'},makePlan());
 assert.equal(parsed.modifiers.find(row=>row.stat==='damage').value,110);
});
test('unequipped abilities do not contribute',()=>{
 const context=fixture({c1:{B1:{description:'Deals 100% of attack as damage.'},S1:{description:'Increase attack by +100%.'}}});assert.equal(value(analyzeTeamBuffs(context,makePlan()),'c1','attack'),0);
});
test('damage belonging to one skill and alternate charge levels do not inflate all-skill bonuses',()=>{
 const context=fixture({c1:{B1:{name:'Held Beam',description:'Hold to increase damage.',additional:[{text:'+25% damage.'},{text:'+50% damage.'},{text:'+100% damage.'}]}}});
 const result=analyzeTeamBuffs(context,makePlan());assert.equal(value(result,'c1','damage'),0);assert.equal(value(result,'c1','specific:c1:B1'),100);
});
test('enemy damage taken is vulnerability, not player damage reduction',()=>{
 const context=fixture({c1:{B1:{description:'Hit opponents gain Freeze. Further hits increase their damage taken by +100%.'}}});
 const result=analyzeTeamBuffs(context,makePlan());assert.equal(value(result,'c1','damage_reduction'),0);assert.equal(value(result,'c2','damage_vulnerability'),100);
});
test('attack mentioned as the subject of a damage bonus is not an attack-stat buff',()=>{
 const parsed=parseBuffPercentages('The damage of the special element attack increases by +10% for each level of the Basic Skill.',{owner:'c1',skill:'T1',name:'Ability'},makePlan());
 assert(!parsed.modifiers.some(row=>row.stat==='attack'));assert.equal(parsed.modifiers.find(row=>row.stat==='specific:c1:T1').value,100);
});
test('instead upgrades replace weaker bonuses, and damage reduction does not negate movement speed',()=>{
 const context=fixture({c1:{B1:{description:'Gain +20% damage reduction.',additional:[{text:'Instead, gain +50% damage reduction, +150% movement speed.'}]}}});
 const result=analyzeTeamBuffs(context,makePlan());assert.equal(value(result,'c1','damage_reduction'),50);assert.equal(value(result,'c1','movement_speed'),150);
});
test('a water attack applying absorbed-element resistance reduction is not necessarily Water shred',()=>{
 const parsed=parseBuffPercentages('Opponents hit by the water ball have resistance to absorbed elements reduced by -20%.',{owner:'c1'},makePlan());
 assert.equal(parsed.modifiers[0].stat,'conditional_element_resistance_reduction');
});
test('off-field-only self bonuses do not apply to an on-field character',()=>{
 const context=fixture({c1:{B1:{description:'While off-field, gain +50% damage increase.'}},c2:{B1:{description:'While off-field, all allies gain +20% attack.'}}});
 const result=analyzeTeamBuffs(context,makePlan());assert.equal(value(result,'c1','damage'),0);assert.equal(value(result,'c1','attack'),20);
});
test('damage reduction nouns never become general damage bonuses',()=>{
 const parsed=parseBuffPercentages('Greatly increases speed (+25%), height and damage reduction (+50%), and ranged damage (+10%).',{owner:'c1'},makePlan());
 assert.equal(parsed.modifiers.find(row=>row.stat==='damage_reduction').value,50);assert(!parsed.modifiers.some(row=>row.stat==='damage'));
 const direct=parseBuffPercentages('The team gains damage reduction by +20%.',{owner:'c1'},makePlan());assert.equal(direct.modifiers[0].stat,'damage_reduction');
});
test('active character bonds contribute once, and multielement bonuses retain both elements',()=>{
 const context=fixture({});const bond={name:'Bond',with:['c2'],effect:'+10% [Dark] and [Light] damage, Crit Dmg +15%.'};
 context.roster.c1.character_synergies=[bond];context.roster.c2.character_synergies=[{...bond,with:['c1']}];
 const result=analyzeTeamBuffs(context,makePlan());assert.equal(value(result,'c1','dark_damage'),10);assert.equal(value(result,'c1','light_damage'),10);assert.equal(value(result,'c1','crit_damage'),15);
});
test('resonance grants self bonuses to eligible main characters without duplicate personal grants',()=>{
 const context=fixture({c3:{T1:{name:'Resonance Buff',description:'Increase attack by +20%.'}}});
 const plan=makePlan();plan.support='';plan.resonance={id:'c3',skill:'T1'};
 const result=analyzeTeamBuffs(context,plan);assert.equal(value(result,'c1','attack'),20);assert.equal(value(result,'c2','attack'),20);
});
test('Star Level dynamic values stay fixed while ordinary skills use maximum level',()=>{
 const context=fixture({c1:{B1:{},Dupes:{additional:[{level:2,text:'Increase attack by <span data-dmg="value1"></span>%.'}],dynamic_values:{value1:{base:20,scaling:'fixed'}}}}});
 const plan=makePlan();plan.stars.c1=2;assert.equal(value(analyzeTeamBuffs(context,plan),'c1','attack'),20);
});
test('sharing one effect does not share separate self-only effects',()=>{
 const context=fixture({c1:{B1:{description:'Gain [Power] for self.',additional:[{text:'Grant [Shield] for self and all allies.'}]}}},{power:{name:'Power',description:'Increase attack by +30%.'},shield:{name:'Shield',description:'Increase damage reduction by +20%.'}});
 const result=analyzeTeamBuffs(context,makePlan());assert.equal(value(result,'c1','attack'),30);assert.equal(value(result,'c2','attack'),0);assert.equal(value(result,'c2','damage_reduction'),20);
});
