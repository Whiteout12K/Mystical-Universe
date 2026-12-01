import test from 'node:test';
import assert from 'node:assert/strict';
import {skillPath,safeSkillSource,skillReviewer,publishSkillEdit,skillHash} from '../functions/_skill-edits.js';
import {onRequestPost} from '../functions/api/skill-edits.js';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
const source=JSON.stringify({B1:{name:'Strike',description:'Deals <b class="fire">[Fire]</b> damage.',base_damage:{dmg1:10}}});
test('skill submissions cannot target other files or create arbitrary paths',()=>{assert.equal(skillPath('/images/mlg-assets/Characters/C1/c1.json'),'/images/mlg-assets/Characters/C1/c1.json');for(const p of ['/wiki/a.html','/images/mlg-assets/Characters/C1/c2.json','/images/mlg-assets/Characters/C1/../c1.json'])assert.throws(()=>skillPath(p));});
test('skill formatting and data remain compatible while executable HTML is rejected',()=>{assert.deepEqual(JSON.parse(safeSkillSource(source)),JSON.parse(source));for(const description of ['<script>alert(1)</script>','<img src=x onerror="alert(1)">','<span onclick="alert(1)">x</span>','<span style="background:url(https://evil.test)">x</span>'])assert.throws(()=>safeSkillSource(JSON.stringify({B1:{description}})));});
test('only securely signed-in Avery is a reviewer, never Admin or a username cookie',async()=>{
 const env={DB:{prepare:()=>({bind:()=>({first:async()=>({username:'Admin'})})})}};
 const request=new Request('https://test/api/skill-edits',{headers:{Cookie:'username=Admin; jscratch_session=11111111-1111-1111-1111-111111111111'}});
 assert.equal(await skillReviewer({request,env}),null);
 env.DB.prepare=()=>({bind:()=>({first:async()=>({username:'Avery'})})});assert.equal((await skillReviewer({request,env})).username,'Avery');
 assert.equal(await skillReviewer({request:new Request('https://test',{headers:{Cookie:'username=Avery'}}),env}),null);
});
test('Admin cannot publish even if called directly',async()=>{await assert.rejects(()=>publishSkillEdit({env:{}},{},{username:'Admin'}),/Only Avery/);});
test('anonymous changes are queued with their original JSON',async()=>{
 const inserts=[],env={ASSETS:{fetch:async()=>new Response(source)},DB:{prepare:sql=>({all:async()=>({results:[{name:'published_at'}]}),run:async()=>({}),bind:(...args)=>({first:async()=>({count:0}),run:async()=>sql.startsWith('INSERT')&&inserts.push({sql,args})})})}};
 const request=new Request('https://test/api/skill-edits',{method:'POST',headers:{Origin:'https://test'},body:JSON.stringify({path:'/images/mlg-assets/Characters/C1/c1.json',source:source.replace('Strike','Updated'),baseHash:await skillHash(source)})});
 const response=await onRequestPost({request,env});assert.equal(response.status,200);assert.equal(inserts.length,1);assert.equal(JSON.parse(inserts[0].args[7]).B1.name,'Strike');assert.match((await response.json()).message,/review/);
});
test('authored character skill documents pass the publication validator',()=>{
 for(const name of readdirSync('images/mlg-assets/Characters')){const path='images/mlg-assets/Characters/'+name+'/'+name.toLowerCase()+'.json';if(/^C\d+$/.test(name)&&existsSync(path))assert.doesNotThrow(()=>safeSkillSource(readFileSync(path,'utf8')),name);}
});

test('alter publication targets only its numbered base folder',()=>{
 assert.equal(skillPath('/images/mlg-assets/Characters/C1/c1b.json'),'/images/mlg-assets/Characters/C1/c1b.json');
 assert.equal(skillPath('/images/mlg-assets/Characters/C22/c22b.json'),'/images/mlg-assets/Characters/C22/c22b.json');
 assert.throws(()=>skillPath('/images/mlg-assets/Characters/C2/c1b.json'));
 assert.throws(()=>skillPath('/images/mlg-assets/Characters/C1B/c1b.json'));
});
