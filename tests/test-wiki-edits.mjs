import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {wikiPath,replaceWiki,reviewer,publishWikiEdit} from '../functions/_wiki-edits.js';
import {digest} from '../functions/_player-session.js';
import {onRequestPost} from '../functions/api/wiki-edits.js';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const html='<html><head><script src="/safe.js"></script></head><body><script type="text/x-wiki">Old source</script></body></html>';
test('only existing article-shaped paths can be submitted',()=>{
 assert.equal(wikiPath('/wiki/char/avery_obtainia.html'),'/wiki/char/avery_obtainia.html');
 for(const path of ['/wiki/../index.html','/index.html','/wiki/wiki-editor/index.html','/wiki/wiki-code/test.html','/wiki/a.html?x=1','https://evil.test/wiki/a.html'])assert.throws(()=>wikiPath(path));
});
test('only the text block changes and executable script breakouts are rejected',()=>{
 assert.equal(replaceWiki(html,'New {{Spoiler|source}}'),html.replace('Old source','New {{Spoiler|source}}'));
 for(const source of ['</script><script>alert(1)</script>','<ScRiPt src="x">','', 'a'.repeat(200001)])assert.throws(()=>replaceWiki(html,source));
 assert.throws(()=>replaceWiki('<html>No wiki block</html>','text'));
});
test('a forged username cookie is not reviewer authentication',async()=>{
 assert.equal(await reviewer({request:new Request('https://test/api/wiki-edits',{headers:{Cookie:'username=Avery'}}),env:{}}),null);
});
test('cross-origin changes fail before touching storage',async()=>{
 const response=await onRequestPost({request:new Request('https://test/api/wiki-edits',{method:'POST',headers:{Origin:'https://evil.test'}}),env:{}});
 assert.equal(response.status,403);
});
test('publishing requires a token and refuses to overwrite newer repository content',async()=>{
 const edit={id:'revision',path:'/wiki/char/a.html',source:'New',base_hash:await digest(html)},user={username:'Avery'};
 await assert.rejects(()=>publishWikiEdit({env:{}},edit,user),/WIKI_GITHUB_TOKEN/);
 const oldFetch=globalThis.fetch;
 try{globalThis.fetch=async()=>Response.json({type:'file',sha:'sha',content:btoa(html.replace('Old source','Updated elsewhere'))});
 await assert.rejects(()=>publishWikiEdit({env:{WIKI_GITHUB_TOKEN:'test'}},edit,user),/changed after/);
 }finally{globalThis.fetch=oldFetch;}
});
test('approval updates an existing GitHub file using its SHA and records the commit',async()=>{
 const oldFetch=globalThis.fetch,calls=[],writes=[];
 try{globalThis.fetch=async(url,options)=>{calls.push({url,options});return Response.json(options.method?{commit:{sha:'new-commit'}}:{type:'file',sha:'existing-sha',content:btoa(html)});};
 const env={WIKI_GITHUB_TOKEN:'test',DB:{prepare:sql=>({bind:(...args)=>({run:async()=>writes.push({sql,args})})})}};
 await publishWikiEdit({env},{id:'revision',path:'/wiki/char/a.html',source:'New source',base_hash:await digest(html)},{username:'Admin'});
 const payload=JSON.parse(calls[1].options.body);assert.equal(payload.sha,'existing-sha');assert.equal(atob(payload.content),html.replace('Old source','New source'));assert.equal(writes[0].args[0],'Admin');
 }finally{globalThis.fetch=oldFetch;}
});
test('visitor edits are queued with original-page checks and never published',async()=>{
 const inserts=[];
 const env={ASSETS:{fetch:async()=>new Response(html)},DB:{prepare:sql=>({all:async()=>({results:[{name:'base_source'}]}),bind:(...args)=>({first:async()=>({count:0}),run:async()=>sql.startsWith('INSERT')&&inserts.push({sql,args})}),run:async()=>({})})}};
 const request=new Request('https://test/api/wiki-edits',{method:'POST',headers:{Origin:'https://test','Content-Type':'application/json'},body:JSON.stringify({path:'/wiki/char/a.html',source:'Visitor revision',baseHash:await digest(html)})});
 const response=await onRequestPost({request,env}),data=await response.json();
 assert.equal(response.status,200);assert.match(data.message,/submitted for review/);assert.equal(inserts.length,1);assert.equal(inserts[0].args[2],'Visitor revision');assert.equal(inserts[0].args[4],'Visitor');
});
test('missing or non-wiki assets cannot create pages through submissions',async()=>{
 const env={ASSETS:{fetch:async()=>new Response('missing',{status:404})},DB:{prepare:()=>({all:async()=>({results:[{name:'base_source'}]}),run:async()=>({})})}};
 const request=new Request('https://test/api/wiki-edits',{method:'POST',headers:{Origin:'https://test'},body:JSON.stringify({path:'/wiki/char/new.html',source:'New page',baseHash:'x'})});
 assert.equal((await onRequestPost({request,env})).status,400);
});
