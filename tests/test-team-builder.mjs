import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {normalizePlan,planHash,parsePlanHash,artifactBonuses,resonanceAssessment,equipmentInteractions} from '../assets/js/site-enhancements/team-builder-model.js';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const roster=Object.fromEntries(Object.entries(read('images/mlg-assets/data-character.json')).filter(([id])=>/^c\d+$/.test(id)));
const catalogues=Object.fromEntries(['weapons','accessories','artifacts'].map((kind,i)=>[kind,read('images/mlg-assets/data-'+['weapon','accessory','artifact'][i]+'.json')]));
const data=Object.fromEntries(Object.keys(roster).map(id=>{const file=new URL('../images/mlg-assets/Characters/'+id.toUpperCase()+'/'+id+'.json',import.meta.url);return [id,existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{}];}));
test('shared plans validate IDs, duplicates, equipment restrictions and skill choices',()=>{
 const plan=normalizePlan({team:['c1','c1','c6'],support:'c6',resonance:{id:'c1',skill:'B1'},equipment:{c1:{weapon:'w1',accessory:'a1',artifacts:['o1','o1','invalid','o3']},c6:{weapon:'w1'}},technical:{c1:'T2'}},roster,catalogues,data);
 assert.deepEqual(plan.team,['c1','','c6']);assert.equal(plan.support,'');assert.equal(plan.resonance,null);assert.equal(plan.equipment.c1.weapon,'w1');assert.equal(plan.equipment.c6.weapon,'');assert.deepEqual(plan.equipment.c1.artifacts,['o1','o1','','o3']);assert.equal(plan.technical.c1,'T2');assert(!Object.hasOwn(plan.equipment,'invalid'));
 assert.deepEqual(normalizePlan({team:['__proto__','missing','c2'],resonance:{id:'__proto__',skill:'T1'}},roster,catalogues,data).team,['','','c2']);
});
test('share link round trips order, support, Resonance, equipment and personal skill',()=>{
 const plan=normalizePlan({team:['c6','c1','c5'],support:'c2',resonance:{id:'c1',skill:'T2'},technical:{c1:'T1'},equipment:{c1:{weapon:'w1',accessory:'a1',artifacts:['o1','o1','o1','o1']}}},roster,catalogues,data);
 assert.deepEqual(normalizePlan(parsePlanHash(planHash(plan)),roster,catalogues,data),plan);assert.equal(parsePlanHash('#other'),null);assert.throws(()=>parsePlanHash('#team=%broken'));assert.throws(()=>parsePlanHash('#team='+encodeURIComponent(JSON.stringify({version:99,team:[]}))));
});
test('artifact bonuses require the actual matching piece counts',()=>{
 assert.deepEqual(artifactBonuses({artifacts:['o1','','','']},catalogues.artifacts),[]);
 assert.equal(artifactBonuses({artifacts:['o1','o1','o3','o3']},catalogues.artifacts).length,2);
 assert.deepEqual(artifactBonuses({artifacts:Array(4).fill('o1')},catalogues.artifacts).map(b=>b.pieces),[2,4]);
});
test('Resonance checks species, element, owner presence and exclusive abilities',()=>{
 const assess=(team,id,skill,support='')=>resonanceAssessment(normalizePlan({team,support,resonance:{id,skill}},roster,catalogues,data),roster,data);
 assert.deepEqual(assess(['c6','c3','c5'],'c1','T1').eligible,['c6','c5']);
 assert.deepEqual(assess(['c2','c3','c5'],'c1','T2').eligible,[]);
 assert.deepEqual(assess(['c1','c3','c5'],'c1','T2').eligible,['c1']);
 assert.deepEqual(assess(['c2','c5','c6'],'c3','T1','c3').eligible,[]);
 assert(assess(['c2','c5','c6'],'c3','T1').notes.some(n=>/owner is outside/.test(n)));
 assert.deepEqual(assess(['c1','c5','c6'],'c7','T1').eligible,['c1','c5','c6']);
 const missingDetails={...data,c20:{}};
 assert.equal(resonanceAssessment({team:['c1'],resonance:{id:'c20',skill:'T1'}},roster,missingDetails).status,'Skill details unavailable');
});
test('equipment interaction notes are conditional and source-specific',()=>{
 assert(equipmentInteractions('c1',{weapon:'w1',accessory:'a1',artifacts:Array(4).fill('o1')},roster,catalogues,data).some(n=>n.id==='w1'));
 assert(!equipmentInteractions('c1',{artifacts:['o1','o1','','']},roster,catalogues,data).some(n=>n.id==='o1'));
});

test('pasted team links retain complete builds and reject invalid links',async()=>{
 const {parseTeamLink,planHash}=await import('../assets/js/site-enhancements/team-builder-model.js');
 const plan={version:1,team:['c1','c2','c3'],support:'c5',resonance:{id:'c1',skill:'T2'},loadouts:{c1:{basic:['B2'],special:['S3','S2'],ultimate:['U2'],technical:['T2']}},equipment:{c1:{weapon:'w1',accessory:'a1',artifacts:['o1','o1','o1','o1']}}};
 assert.deepEqual(parseTeamLink('  https://example.org/webpages/apps/team_builder.html'+planHash(plan)+'  '),plan);
 assert.deepEqual(parseTeamLink(planHash(plan)),plan);
 for(const invalid of ['', 'not a URL', 'https://example.org/', '#team=%7Bbad', '#team=null'])assert.throws(()=>parseTeamLink(invalid));
});

test('star levels include zero, clamp to each authored maximum, and survive shared links for mains and support',()=>{
 const plan=normalizePlan({team:['c1','c2','c3'],support:'c5',stars:{c1:0,c2:99,c3:-4,c5:7}},roster,catalogues,data);
 assert.deepEqual(plan.stars,{c1:0,c2:6,c3:0,c5:5});
 assert.deepEqual(normalizePlan(parsePlanHash(planHash(plan)),roster,catalogues,data).stars,plan.stars);
 assert.equal(normalizePlan({team:['c1']},roster,catalogues,data).stars.c1,0);
});

test('editable JSON presets preserve their skills, equipment, and star levels when loaded or shared',()=>{
 const presets=read('webpages/apps/team_presets.json');
 for(const [name,preset] of Object.entries(presets)){
  const plan=normalizePlan(preset,roster,catalogues,data);
  assert.deepEqual(plan.team,preset.team,name);
  assert.equal(plan.support,preset.support,name);
  assert.deepEqual(plan.loadouts,preset.loadouts,name);
  assert.deepEqual(plan.equipment,preset.equipment,name);
  assert.deepEqual(plan.stars,preset.stars,name);
  assert.deepEqual(normalizePlan(parsePlanHash(planHash(plan)),roster,catalogues,data),plan,name);
 }
});

test('alter forms share a character slot, inherit equipment rules, and survive full team links',()=>{
 const raw=read('images/mlg-assets/data-character.json'),forms={...roster,c1b:raw.c1b};
 const definitions={...data,c1b:{...data.c1,'Alter-Dupes':{additional:[{level:4,text:'Alter bonus'}]}}};
 const plan=normalizePlan({team:['c1b','c1','c2'],support:'c1',forms:{c1:{loadout:{basic:['B2'],special:['S3','S2'],ultimate:['U2'],technical:['T1']},stars:5}},stars:{c1b:16},equipment:{c1b:{weapon:'w1'}},loadouts:{c1b:{basic:['B1'],special:['S1b','S2'],ultimate:['U1'],technical:['T2']}}},forms,catalogues,definitions);
 assert.deepEqual(plan.team,['c1b','','c2']);assert.equal(plan.support,'');assert.equal(plan.equipment.c1b.weapon,'w1');assert.equal(plan.stars.c1b,4);
 assert.equal(plan.loadouts.c1b.technical[0],'T2');assert.equal(plan.forms.c1.stars,5);assert.equal(plan.forms.c1.loadout.basic[0],'B2');
 assert.deepEqual(normalizePlan(parsePlanHash(planHash(plan)),forms,catalogues,definitions),plan);
});
