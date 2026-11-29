import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {prunePublishedReviews,publishedRetentionMs} from '../functions/_review-retention.js';
import {readFileSync} from 'node:fs';
test('both queues retain pending edits and recent publications while deleting rejected and expired history',async()=>{
 const now=200000000,cutoff=now-publishedRetentionMs;
 for(const table of ['wiki_edits','skill_edits']){
  let statement,parameters;
  await prunePublishedReviews({prepare:sql=>({bind:(...args)=>({run:async()=>{statement=sql;parameters=args;}})})},table,now);
  const records=[['old-published','published',1,cutoff-1],['newly-published-old-submission','published',1,now],['boundary','published',1,cutoff],['pending','pending',1,null],['rejected','rejected',now,null],['legacy-old','published',1,null],['legacy-new','published',now,null]];
  const python=`import sqlite3,json,sys\np=json.load(sys.stdin)\ndb=sqlite3.connect(':memory:')\ndb.execute('CREATE TABLE ${table} (id TEXT,status TEXT,created_at INTEGER,published_at INTEGER)')\ndb.executemany('INSERT INTO ${table} VALUES (?,?,?,?)',p['records'])\ndb.execute(p['sql'],p['args'])\nprint(json.dumps([r[0] for r in db.execute('SELECT id FROM ${table} ORDER BY id')]))`;
  const result=spawnSync('python3',['-c',python],{input:JSON.stringify({records,sql:statement,args:parameters}),encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  assert.deepEqual(JSON.parse(result.stdout),['boundary','legacy-new','newly-published-old-submission','pending']);
 }
});
test('rejection deletes the pending record in both endpoints and cleanup runs only after insertion',()=>{
 for(const [file,table]of [['wiki-edits','wiki_edits'],['skill-edits','skill_edits']]){
  const source=readFileSync('functions/api/'+file+'.js','utf8');
  assert(source.includes(`DELETE FROM ${table} WHERE id=? AND status='pending'`));
  assert(source.indexOf('await prunePublishedReviews')>source.indexOf('INSERT INTO '+table));
 }
});
test('retention cannot operate on arbitrary tables',async()=>{await assert.rejects(()=>prunePublishedReviews({},'users'),/Unknown review queue/);});
