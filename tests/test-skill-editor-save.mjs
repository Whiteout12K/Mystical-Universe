import test from 'node:test';
import assert from 'node:assert/strict';
import {submitSkillSave,completeSkillSave} from '../assets/js/skill-editor-save.js';

test('publication advances the base without marking newer edits saved',async()=>{
 const entry={data:{B1:{name:'First'}},saved:'old',baseSaved:'{}'};
 const snapshot=JSON.stringify(entry.data);entry.data.B1.name='Newer edit';
 completeSkillSave(entry,snapshot,{published:true,baseHash:'latest'});
 assert.equal(entry.baseHash,'latest');assert.equal(entry.saved,snapshot);
 assert.notEqual(JSON.stringify(entry.data),entry.saved);
 let sent;
 await submitSkillSave({path:'/file.json',source:'{}',baseSaved:'old',baseHash:entry.baseHash,fetcher:async(_,options)=>{sent=JSON.parse(options.body);return Response.json({published:true,baseHash:'next',id:'edit',message:'Published'});}});
 assert.equal(sent.baseHash,'latest');
});
test('queued revisions keep their publication base and draft protection',()=>{
 const entry={data:{},baseHash:'original'};
 completeSkillSave(entry,'{}',{published:false});
 assert.equal(entry.pendingReview,true);assert.equal(entry.baseHash,'original');
});
test('non-JSON responses and conflicts are reported without changing the document',async()=>{
 const request={path:'/file.json',source:'{}',baseSaved:'{}',baseHash:'hash'};
 await assert.rejects(submitSkillSave({...request,fetcher:async()=>new Response('<html>Error</html>',{status:503})}),/invalid response/);
 await assert.rejects(submitSkillSave({...request,fetcher:async()=>Response.json({error:'File changed'},{status:409})}),/File changed/);
});
test('timed out saves abort their request and leave clear recovery instructions',async()=>{
 await assert.rejects(submitSkillSave({path:'/file.json',source:'{}',baseHash:'hash',timeoutMs:5,fetcher:(_,options)=>new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError'))))}),/timed out.*draft.*review queue/);
});

test('draft batching retains the original document when navigation occurs before flushing',async()=>{
 const {readFileSync}=await import('node:fs'),{runInNewContext}=await import('node:vm');
 const source=readFileSync('assets/js/skill-editor.js','utf8');
 const code=source.slice(source.indexOf('let draftTimer,'),source.indexOf('function updateSaveButton()'));
 const writes=[],entries={c1:{data:{B1:{name:'Latest text'}},saved:'{}'},effects:{data:{},saved:'{}'}};
 const context={sourceId:'c1',current:()=>entries[context.sourceId],storageKey:id=>'draft:'+id,storageFailed:false,status:()=>{},localStorage:{setItem:(...args)=>writes.push(args),removeItem:key=>writes.push([key])},setTimeout:()=>1,clearTimeout:()=>{}};
 runInNewContext(code+'scheduleDraft();',context);assert.equal(writes.length,0);
 entries.c1.data.B1.name='Newer text';context.sourceId='effects';runInNewContext('flushDraft()',context);
 assert.equal(writes.length,1);assert.equal(writes[0][0],'draft:c1');assert.equal(JSON.parse(writes[0][1]).B1.name,'Newer text');
});
test('successful HTTP without a revision confirmation is not treated as saved',async()=>{
 await assert.rejects(submitSkillSave({path:'/file.json',source:'{}',baseHash:'hash',fetcher:async()=>Response.json({})}),/did not confirm/);
});
