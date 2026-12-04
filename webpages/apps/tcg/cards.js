// Prototype balance data, separate from the RPG character statistics.
import {abilityText,triggerLabel} from './abilities.js';
const art='/images/character_art/';
export const cards=[
 ...[
 ['avery','Avery Obtainia','light','avery_obtainia_winged.png',3,10,4,1,5,'heal'],
 ['kaden','Kaden Icelander','water','kaden_icelander_cultivator.png',3,11,4,2,5,''],
 ['ted','Teddric Tech','earth','teddric_tech_cultivator.png',2,9,3,1,6,''],
 ['river','River Grantia','water','river_grant_cultivator.png',2,9,3,1,5,'heal'],
 ['kiara','Kiara Katzol','fire','kiara_katzol_cultivator.png',3,10,5,1,4,''],
 ['pyrus','Pyrus Bourn','fire','pyrus_bourn_full.png',2,8,5,0,3,'']
 ].map(([id,name,affinity,image,generic,hp,atk,def,int,passive])=>({id,name,type:'character',affinity,image:art+image,cost:{colorless:generic,[affinity]:1},hp,atk,def,int,passive,text:passive==='heal'?'At the start of your turn, restore 1 HP to this character.':'A character can use an attached attack skill or an explicitly printed attack each turn.'})),
 ...['light','shadow','fire','water','wind','earth'].map((affinity,i)=>({id:'site-'+affinity,name:['Luminous Sanctuary','Shadow Observatory','Ember Foundry','Aquia Harbor','Sky Passage','Stone Workshop'][i],type:'location',affinity,cost:{colorless:2},hp:7,def:1,dp:2,production:{[affinity]:2},text:'While active: 2 DP. Produces 2 '+affinity+' mana each turn. After destruction, its mana source remains beneath your district.'})),
 ...[
 ['radiance','Radiant Strike','light',3,0],['frost','Glacial Edge','water',2,5],['inferno','Inferno Burst','fire',4,0],['shadow','Shadow Severance','shadow',3,4]
 ].map(([id,name,affinity,bonus,pierceInt])=>({id:'skill-'+id,name,type:'skill',affinity,cost:{colorless:1,[affinity]:1},bonus,pierceInt,text:'Attach to a character. Attack: ATK + '+bonus+'.'+(pierceInt?' If INT is at least '+pierceInt+', ignore the target’s DEF.':'')})),
 {id:'weapon-sword',name:'Runic Blade',type:'equipment',subtype:'weapon',affinity:'light',cost:{colorless:2},atk:2,text:'Play free to your armory. Equip for 2 mana. Equipped character gains +2 ATK.'},
 {id:'weapon-staff',name:'Mana Conduit',type:'equipment',subtype:'weapon',affinity:'wind',cost:{colorless:1},int:2,text:'Play free to your armory. Equip for 1 mana. Equipped character gains +2 INT.'},
 {id:'artifact-aegis',name:'Aegis Sigil',type:'equipment',subtype:'artifact',affinity:'earth',cost:{colorless:2},def:2,text:'Play free to your armory. Equip for 2 mana. Equipped character gains +2 DEF.'},
 {id:'artifact-mind',name:'Sage Insignia',type:'equipment',subtype:'artifact',affinity:'shadow',cost:{colorless:1},int:3,text:'Play free to your armory. Equip for 1 mana. Equipped character gains +3 INT.'}
];
export const districts=[
 {id:'regnum',name:'Regnum Academy',type:'district',affinity:'light',hp:24,def:2,production:{colorless:3},text:'Produces 3 colorless mana per turn. Governing effect: your characters gain +1 INT.'},
 {id:'agency',name:'IT Agency',type:'district',affinity:'earth',hp:24,def:2,production:{colorless:3},text:'Produces 3 colorless mana per turn. Governing effect: your characters gain +1 DEF.'}
];
cards.push(
 {id:'lucy',name:'Lucy Terner',type:'character',affinity:'wind',image:art+'lucy_terner_full.png',cost:{colorless:2,wind:1},hp:9,atk:4,def:1,int:4,text:'A swift fighter. May use an attached attack skill.'},
 {id:'atlas',name:'Atlas Aquia',type:'character',affinity:'water',image:art+'atlas_aquia_full.png',cost:{colorless:4,water:1},hp:14,atk:4,def:3,int:5,text:'A resilient defender. May use an attached attack skill.'},
 {id:'charlotte',name:'Charlotte Levy',type:'character',affinity:'shadow',image:art+'charlotte_levy_full.png',cost:{colorless:3,shadow:1},hp:9,atk:4,def:1,int:7,text:'Her high INT can activate the conditions of attached skill attacks.'},
 {id:'amos',name:'Amos Black',type:'character',affinity:'earth',image:art+'amos_black_military.png',cost:{colorless:2,earth:1},hp:10,atk:4,def:2,int:3,text:'A sturdy front-line character.'},
 {id:'skill-gale',name:'Gale Lance',type:'skill',affinity:'wind',cost:{wind:1,colorless:1},bonus:3,text:'Attach to a character. Attack: ATK + 3.'},
 {id:'skill-stone',name:'Stone Breaker',type:'skill',affinity:'earth',cost:{earth:1,colorless:2},bonus:4,text:'Attach to a character. Attack: ATK + 4.'},
 {id:'weapon-axe',name:'Foundry Axe',type:'equipment',subtype:'weapon',affinity:'fire',cost:{colorless:3},atk:3,text:'Play free to your armory. Equip for 3 mana. Equipped character gains +3 ATK.'},
 {id:'artifact-ward',name:'Harbor Ward',type:'equipment',subtype:'artifact',affinity:'water',cost:{colorless:1},def:1,text:'Play free to your armory. Equip for 1 mana. Equipped character gains +1 DEF.'}
);
export const catalog=Object.fromEntries([...cards,...districts].map(c=>[c.id,c]));
export const defaultDeck=()=>cards.slice(0,20).flatMap(c=>[c.id,c.id]).slice(0,39);

// Structured prototype effects. Descriptions are derived from these same fields.
const identities={avery:['LR','Radiant covenant'],kaden:['SSR','Frozen command'],ted:['SR','Workshop ingenuity'],river:['SR','Flowing sanctuary'],kiara:['UR','Harvest of embers'],pyrus:['SSR','Combustion engine'],lucy:['R','Windrunner'],atlas:['SSR','Aquia bulwark'],charlotte:['SR','Forbidden insight'],amos:['R','Unbroken guard']};
for(const c of cards){
 c.rarity=identities[c.id]?.[0]||(c.type==='skill'?'SR':c.type==='equipment'?'R':'UN');c.rules=[];
 if(c.type==='character'){
  c.signature=identities[c.id]?.[1];c.restMana={[c.affinity]:c.id==='avery'?2:1};
  if(c.id==='avery'){Object.assign(c,{hp:12,atk:5,int:8,passive:'',summonBlessing:true,useAuthoredRules:true,restBlock:2,restDP:1,allyBlockDraw:true});c.rules.push({tag:'While Resting',text:'May block once each opposing turn, reducing damage by 2. Gain +1 DP. When an ally blocks, you may spend 1 [light] mana to draw a card.'});c.flavor='“The heaven’s will, made mine.”';}
  else{
   c.summonDraw=['ted','charlotte','lucy'].includes(c.id)?1:0;c.onAttackHeal=['kiara','river'].includes(c.id)?2:0;c.guard=['kaden','atlas','amos'].includes(c.id)?1:0;c.affinityAttack=c.id==='pyrus'?2:0;
   if(c.summonDraw)c.rules.unshift({tag:'On Summon',text:'Draw 1 card.'});
   if(c.onAttackHeal)c.rules.push({tag:'On Attack',text:'Restore 2 HP to self after declaring an attack.'});
   if(c.guard)c.rules.push({tag:'Guard',text:'Take 1 less damage while defending.'});
   if(c.affinityAttack)c.rules.push({tag:'Territory',text:'Gain +2 ATK while you control an active [fire] location.'});
   if(c.passive==='heal')c.rules.push({tag:'Turn Start',text:'Restore 1 HP to self.'});
  }
 }else if(c.type==='location'){
  c.turnHeal=c.affinity==='water'?1:0;c.intAura=c.affinity==='shadow'?1:0;c.matchAttack=c.affinity==='fire'?1:0;c.summonDraw=c.affinity==='wind'?1:0;c.turnMana=c.affinity==='light'?1:0;c.guardAura=c.affinity==='earth'?1:0;
  c.rules=[{tag:'Territory',text:'While active, contributes 2 DP and produces 2 ['+c.affinity+'] mana per turn.'},{tag:'Retained Source',text:'When destroyed, keep its printed mana production beneath your district. Its DP and other effects end.'}];
  if(c.turnHeal)c.rules.push({tag:'Turn Start',text:'Restore 1 HP to your leader.'});if(c.intAura)c.rules.push({tag:'Aura',text:'Your characters gain +1 INT.'});if(c.matchAttack)c.rules.push({tag:'Aura',text:'Your [fire] characters gain +1 ATK.'});if(c.summonDraw)c.rules.push({tag:'On Play',text:'Draw 1 card.'});if(c.turnMana)c.rules.push({tag:'Turn Start',text:'While active, produce 1 additional colorless mana.'});if(c.guardAura)c.rules.push({tag:'Aura',text:'Your characters gain +1 DEF.'});
 }else if(c.type==='skill'){
  c.attackHeal=['skill-radiance','skill-gale'].includes(c.id)?1:0;
  c.rules=[{tag:'Attach',text:'Pay the printed cost to attach to one of your characters.'},{tag:'Attack',text:'Use the attached character’s attack for the turn. Deal ATK + '+c.bonus+' damage.'}];if(c.pierceInt)c.rules.push({tag:'INT Check',text:'With INT '+c.pierceInt+' or higher, ignore the recipient’s DEF.'});if(c.attackHeal)c.rules.push({tag:'After Attack',text:'Restore 1 HP to the attacking character.'});
 }else{
  c.onEquipHeal=['artifact-ward','artifact-aegis'].includes(c.id)?2:0;c.rules=[{tag:'Armory',text:'Play free. Pay the printed cost to equip. One weapon and one artifact per character.'},{tag:'Equipped',text:Object.entries({ATK:c.atk,DEF:c.def,INT:c.int}).filter(([,v])=>v).map(([k,v])=>'+'+v+' '+k).join(', ')+'. Returns to the armory when its character is defeated.'}];if(c.onEquipHeal)c.rules.push({tag:'On Equip',text:'Restore 2 HP to the equipped character.'});
 }
 c.abilities??=[...(c.summonBlessing?[
  {id:'summon-effect',trigger:'on-summon',limit:'summon',target:'self-and-ally',effects:[{type:'buff',stats:{atk:3,hp:4}}]},
  {id:'summon-attachment',trigger:'on-summon',limit:'summon',effects:[{type:'attach',cardTypes:['skill','artifact']}]}
 ]:[]),...(c.restMana?[{id:'channel',trigger:'activated',exhaust:true,effects:[{type:'mana',amounts:c.restMana}]}]:[])];
 c.rules=[...c.abilities.map(ability=>({tag:triggerLabel(ability.trigger),text:abilityText(ability),abilityId:ability.id})),...c.rules];
 c.text=c.rules.map(r=>r.tag+': '+r.text).join('\n');
}
for(const d of districts){d.rarity='SSR';d.abilities??=[];d.rules=[...d.abilities.map(ability=>({tag:triggerLabel(ability.trigger),text:abilityText(ability),abilityId:ability.id})),{tag:'Governing Effect',text:d.text},{tag:'Victory',text:'Contributes 0 DP. Your opponent must defeat both this district and your leader for a military victory.'}];d.text=d.rules.map(r=>r.tag+': '+r.text).join('\n');}
