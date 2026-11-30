import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {verifyRegistration} from '../functions/_registration-turnstile.js';
import {onRequestGet as config} from '../functions/api/registration-config.js';
import {onRequestPost as create} from '../functions/api/create-user.js';
import {registrationTurnstile} from '../assets/js/registration-turnstile.js';

const env = {TURNSTILE_SECRET:'secret',TURNSTILE_SITEKEY:'public-sitekey',TURNSTILE_HOSTNAMES:'mysticallegends.org,localhost'};
const request = (host='mysticallegends.org') => new Request(`https://${host}/api/create-user`, {headers:{'CF-Connecting-IP':'192.0.2.1'}});

test('public config exposes only the sitekey and fails closed until configured',async()=>{
 const response=config({request:request(),env});
 assert.deepEqual(await response.json(),{required:true,sitekey:'public-sitekey'});
 assert.equal(response.headers.get('Cache-Control'),'no-store');
 assert.equal(config({request:request(),env:{}}).status,503);
 assert.equal(config({request:request('unexpected.test'),env}).status,503);
 assert.deepEqual(await config({request:request('localhost'),env:{}}).json(),{required:false,sitekey:''});
});
test('missing and oversized tokens never reach Cloudflare or the account database',async t=>{
 const mock=t.mock.method(globalThis,'fetch',()=>{throw new Error('Should not fetch');});
 for(const token of [undefined,null,{},'', ' ', 'x'.repeat(2049)]) assert.equal((await verifyRegistration(request(),env,token)).status,403);
 assert.equal(mock.mock.callCount(),0);
});
test('verification requires strict success, signup action and the exact hosted domain',async t=>{
 const mock=t.mock.method(globalThis,'fetch');
 for(const result of [{success:false},{success:'true',action:'signup',hostname:'mysticallegends.org'},
  {success:true,action:'login',hostname:'mysticallegends.org'},
  {success:true,action:'signup',hostname:'localhost'},
  {success:true,action:'signup',hostname:'other.test'}]){
  mock.mock.mockImplementation(async()=>Response.json(result));
  assert.equal((await verifyRegistration(request(),env,'token')).status,403);
 }
 mock.mock.mockImplementation(async(url,options)=>{
  assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  assert.equal(options.body.get('secret'),'secret');assert.equal(options.body.get('response'),'token');
  assert.equal(options.body.get('remoteip'),'192.0.2.1');
  return Response.json({success:true,action:'signup',hostname:'mysticallegends.org'});
 });
 assert.equal(await verifyRegistration(request(),env,'token'),null);
});
test('service errors fail closed and local development needs no challenge',async t=>{
 const mock=t.mock.method(globalThis,'fetch');
 for(const implementation of [async()=>{throw new Error('network');},async()=>new Response('invalid json'),async()=>new Response('',{status:500})]){
  mock.mock.mockImplementation(implementation);
  const response=await verifyRegistration(request(),env,'token');assert.equal(response.status,503);
  assert.equal((await response.json()).code,'verification_unavailable');
 }
 assert.equal(await verifyRegistration(request('localhost'),{},undefined),null);
 assert.equal(await verifyRegistration(request('127.0.0.1'),{},undefined),null);
 assert.equal((await verifyRegistration(request('localhost.evil.test'),env,'token')).status,503);
});
test('actual signup writes nothing before verification and rejects a used token',async t=>{
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());sql.exec(readFileSync('migrations/schema.sql','utf8'));
 sql.exec('CREATE TABLE registration_limits(ip TEXT PRIMARY KEY,window_start INTEGER,account_count INTEGER)');
 const db={prepare(query){const s=sql.prepare(query),bind=(...args)=>({first:async()=>s.get(...args)??null,all:async()=>({results:s.all(...args)}),run:async()=>({meta:s.run(...args)})});return {...bind(),bind};}};
 const context=(username,token)=>({env:{...env,DB:db},request:new Request('https://mysticallegends.org/api/create-user',{
  method:'POST',headers:{Origin:'https://mysticallegends.org','Content-Type':'application/json'},
  body:JSON.stringify({username,password:'password1',email:'player@example.test','cf-turnstile-response':token})})});
 const used=new Set();t.mock.method(globalThis,'fetch',async(url,{body})=>{
  const token=body.get('response');if(used.has(token))return Response.json({success:false,'error-codes':['timeout-or-duplicate']});
  used.add(token);return Response.json({success:true,action:'signup',hostname:'mysticallegends.org'});
 });
 assert.equal((await create(context('NewPlayer'))).status,403);
 assert.equal(sql.prepare('SELECT count(*) n FROM users').get().n,0);
 assert.equal(sql.prepare('SELECT count(*) n FROM registration_limits').get().n,0);
 assert.equal((await create(context('NewPlayer','fresh-token'))).status,200);
 assert.equal((await create(context('OtherPlayer','fresh-token'))).status,403);
 assert.equal(sql.prepare('SELECT count(*) n FROM users').get().n,1);
});

test('browser enables signup only after verification and clears single-use tokens for retry',async t=>{
 const previous=new Map(['location','document','window'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
 t.after(()=>{for(const [key,descriptor] of previous){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}});
 let callbacks,resets=0;
 Object.defineProperty(globalThis,'location',{configurable:true,value:{hostname:'mysticallegends.org'}});
 Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({remove(){}}),head:{append(script){queueMicrotask(()=>script.onload());}}}});
 Object.defineProperty(globalThis,'window',{configurable:true,value:{turnstile:{render(container,options){callbacks=options;return 'signup-widget';},reset(id){assert.equal(id,'signup-widget');resets++;}}}});
 t.mock.method(globalThis,'fetch',async()=>Response.json({required:true,sitekey:'public-sitekey'}));
 const states=[],container={hidden:true},challenge=await registrationTurnstile(container,(ready)=>states.push(ready));
 assert.equal(container.hidden,false);assert.equal(challenge.token(),'');assert.equal(states.at(-1),false);
 callbacks.callback('fresh');assert.equal(challenge.token(),'fresh');assert.equal(states.at(-1),true);
 callbacks['expired-callback']();assert.equal(challenge.token(),'');assert.equal(states.at(-1),false);
 callbacks.callback('next');challenge.reset();assert.equal(challenge.token(),'');assert.equal(resets,1);
 callbacks['error-callback']();assert.equal(states.at(-1),false);
});
