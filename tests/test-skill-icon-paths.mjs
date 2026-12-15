import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,readdirSync} from 'node:fs';
import vm from 'node:vm';
import {skillElementColorKey,skillElements} from '../data/playable-skills.mjs';
const root=new URL('../',import.meta.url);
const roster=JSON.parse(readFileSync(new URL('images/mlg-assets/data-character.json',root),'utf8'));
const html=readFileSync(new URL('webpages/game-c.html',root),'utf8');
const source=html.slice(html.indexOf('function getSkillIcon('),html.indexOf('function getSkillFile('));
const context={characterData:roster.c11,characterRoster:roster};
vm.createContext(context);vm.runInContext(source,context);
const icon=(key,path=roster.c11.skills_path)=>context.getSkillIcon(key,path);

test('all three subordinates resolve distinct existing basic and special artwork',()=>{
 const paths=new Set();
 for(const variant of roster.c11.skill_variants){
  for(const key of Object.values(variant.skill_overrides)){
   const path=icon(key);paths.add(path);
   assert(path.endsWith('/'+key.toLowerCase()+'.svg'));
   assert(existsSync(new URL(path.slice(1),root)),path);
  }
 }
 assert.equal(paths.size,6);
});
test('shared trio icons and original generic aliases exist with matching case',()=>{
 for(const key of ['B1','S1','S2','U1','T1']){
  const path=icon(key);assert(existsSync(new URL(path.slice(1),root)),path);
  // A directory listing catches casing mismatches even on macOS.
  assert(readdirSync(new URL("images/mlg-assets/Characters/C11/skill_b/",root)).includes(key.toLowerCase()+".svg"));
  const svg=readFileSync(new URL(path.slice(1),root),'utf8');
  assert.match(svg,/<svg/);assert.doesNotMatch(svg,/<(?:image|script)\b/);
 }
 assert.equal(icon('Dupes'),'/images/mlg-assets/Stars/dupe.svg');
});
test('inherited variants retain their owner and normal C1/C10 paths stay unchanged',()=>{
 assert.equal(icon('C11.B1-2',roster.c1.skills_path),roster.c11.skills_path+'/skill_b/b1-2.svg');
 for(const id of ['c1','c10'])assert.equal(icon('S1',roster[id].skills_path),roster[id].skills_path+'/skill_b/s1.svg');
});
test('build loadout buttons preserve variant suffixes, including inherited skills',()=>{
 const code=readFileSync(new URL('assets/js/site-enhancements/character-build-ui.js',root),'utf8');
 const body=code.slice(code.indexOf('function skillIconButton('),code.indexOf('export function loadoutControls'));
 const el=(tag,attrs={})=>({tag,attrs,style:{},children:[],setAttribute(key,value){this.attrs[key]=value;},append(child){this.children.push(child)},addEventListener(){}});
 const state={el,skillElements,skillElementColorKey};vm.createContext(state);vm.runInContext(body,state);
 for(const key of ['B1-1','B1-2','B1-3','S1-1','S1-2','S1-3']){
  const button=state.skillIconButton(roster.c11,{[key]:{name:key}},key);
  assert.equal(button.children[0].attrs.src,roster.c11.skills_path+'/skill_b/'+key.toLowerCase()+'.svg');
 }
 const key='C11.S1-3',defs={[key]:{name:'Towering Tornado',skill_source:{name:'Tom',skills_path:roster.c11.skills_path,skill_id:'S1-3'}}};
 assert.equal(state.skillIconButton(roster.c1,defs,key).children[0].attrs.src,roster.c11.skills_path+'/skill_b/s1-3.svg');
 const kaden=JSON.parse(readFileSync(new URL('images/mlg-assets/Characters/C2/c2.json',root),'utf8'));
 const dual=state.skillIconButton(roster.c2,kaden,'U2');
 assert.match(dual.attrs['aria-label'],/water \+ shadow/);
 assert.equal(dual.children[1].children[0].style.color,'var(--mlg-element-dark, #fff)');
});
