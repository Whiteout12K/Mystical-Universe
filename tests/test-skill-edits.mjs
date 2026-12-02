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

test('Avery can publish successive saves while deployed assets still contain the old file',async t=>{
 const {onRequestGet}=await import('../functions/api/skill-edits.js');
 const path='/images/mlg-assets/Characters/C1/c1.json',published=[],inserts=[];
 let live=source,sha='original-sha';
 const env={WIKI_GITHUB_TOKEN:'test-only-token',ASSETS:{fetch:async()=>new Response(source)},DB:{prepare:sql=>({
  all:async()=>({results:[{name:'base_source'},{name:'published_at'}]}),run:async()=>({}),
  bind:(...args)=>({first:async()=>sql.includes('FROM jscratch_sessions')?{id:1,username:'Avery'}:{count:0},run:async()=>{if(sql.startsWith('INSERT'))inserts.push(args);return {};}})
 })}};
 t.mock.method(globalThis,'fetch',async(url,options={})=>{
  assert.match(String(url),/^https:\/\/api.github.com\/repos\//);
  if(options.method==='PUT'){
   const body=JSON.parse(options.body);assert.equal(body.sha,sha);
   live=new TextDecoder().decode(Uint8Array.from(atob(body.content),c=>c.charCodeAt(0)));sha='sha-'+(published.length+1);published.push(live);
   return Response.json({commit:{sha}});
  }
  return Response.json({type:'file',sha,content:btoa(live)});
 });
 const headers={Origin:'https://test',Cookie:'username=Avery; jscratch_session=11111111-1111-1111-1111-111111111111'};
 const post=body=>onRequestPost({env,request:new Request('https://test/api/skill-edits',{method:'POST',headers,body:JSON.stringify(body)})});
 const first=await post({path,source:source.replace('Strike','First save'),baseHash:await skillHash(source)});
 assert.equal(first.status,200);const one=await first.json();assert.equal(one.published,true);assert.equal(one.baseHash,await skillHash(live));
 const second=await post({path,source:source.replace('Strike','Second save'),baseHash:one.baseHash});
 assert.equal(second.status,200);const two=await second.json();assert.equal(two.published,true);assert.equal(published.length,2);assert.equal(JSON.parse(live).B1.name,'Second save');
 const latest=await onRequestGet({env,request:new Request('https://test/api/skill-edits?path='+encodeURIComponent(path),{headers})});
 const latestBody=await latest.json();assert.equal(latestBody.baseHash,two.baseHash);assert.equal(JSON.parse(latestBody.source).B1.name,'Second save');
 const stale=await post({path,source:source.replace('Strike','Stale save'),baseHash:await skillHash(source)});
 assert.equal(stale.status,409);assert.equal(inserts.length,2);assert.equal(published.length,2);
});
test('Avery receives an explicit queued result if publication is unavailable',async()=>{
 const env={ASSETS:{fetch:async()=>new Response(source)},DB:{prepare:sql=>({all:async()=>({results:[{name:'base_source'},{name:'published_at'}]}),run:async()=>({}),bind:()=>({first:async()=>sql.includes('FROM jscratch_sessions')?{id:1,username:'Avery'}:{count:0},run:async()=>({})})})}};
 const response=await onRequestPost({env,request:new Request('https://test/api/skill-edits',{method:'POST',headers:{Origin:'https://test',Cookie:'username=Avery; jscratch_session=11111111-1111-1111-1111-111111111111'},body:JSON.stringify({path:'/images/mlg-assets/Characters/C1/c1.json',source,baseHash:await skillHash(source)})})});
 const result=await response.json();assert.equal(response.status,200);assert.equal(result.published,false);assert.match(result.message,/review queue/);assert(!result.baseHash);
});
test('source access is restricted and capability checks do not create queue tables',async()=>{
 const {onRequestGet}=await import('../functions/api/skill-edits.js');
 const env={DB:{prepare:()=>{throw Error('Unexpected database query');}}};
 const capabilities=await onRequestGet({env,request:new Request('https://test/api/skill-edits?capabilities=1')});
 assert.deepEqual(await capabilities.json(),{canPublish:false});
 const sourceRead=await onRequestGet({env,request:new Request('https://test/api/skill-edits?path=/images/mlg-assets/Characters/C1/c1.json')});assert.equal(sourceRead.status,403);
});

test('older skill queues acquire the original-source column before inserting edits',async()=>{
 const {ensureSkillEdits}=await import('../functions/_skill-edits.js');
 const statements=[];
 await ensureSkillEdits({DB:{prepare:sql=>({all:async()=>({results:[{name:'published_at'}]}),run:async()=>statements.push(sql)})}});
 assert(statements.includes('ALTER TABLE skill_edits ADD COLUMN base_source TEXT'));
});
