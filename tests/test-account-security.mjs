import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {hashPassword,verifyPassword,isPasswordHash} from '../functions/_password.js';
import {registrationError,passwordError,emailError} from '../data/player-registration.mjs';
import {onRequestPost as login} from '../functions/api/login.js';
import {onRequestPost as recover} from '../functions/api/recover-account.js';
import {onRequestGet as load} from '../functions/api/save.js';
import {onRequestGet as security,onRequestPost as update} from '../functions/api/account-security.js';
import {onRequestGet as me} from '../functions/api/me.js';

function fixture(t){
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());sql.exec(readFileSync('migrations/schema.sql','utf8'));
 sql.exec(`INSERT INTO users(username,password,email,save_data) VALUES('Avery','1234','owner@example.test','{"coins":99}'),('Other','4321','other@example.test','{}')`);
 const env={DB:{prepare(query){const s=sql.prepare(query),bind=(...args)=>({first:async()=>s.get(...args)??null,all:async()=>({results:s.all(...args)}),run:async()=>({meta:s.run(...args)})});return {...bind(),bind};},async batch(statements){sql.exec('BEGIN');try{const results=[];for(const stmt of statements)results.push(await stmt.run());sql.exec('COMMIT');return results;}catch(error){sql.exec('ROLLBACK');throw error;}}}};
 const context=(body,cookie='',host='http://localhost:8788')=>({env,request:new Request(host+'/api/test',{
  method:body===undefined?'GET':'POST',headers:{Cookie:cookie,Origin:host,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})})});
 const signin=async(username='Avery',password='1234')=>{const response=await login(context({username,password}));assert.equal(response.status,200);return response.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');};
 return {sql,env,context,signin};
}
test('new passwords require 8 characters and a number; email is validated',()=>{
 assert.ok(passwordError('short1'));assert.ok(passwordError('password'));assert.equal(passwordError('password1'),'');assert.equal(passwordError('12345678'),'');
 assert.equal(registrationError('Avery',' spaces1 '),'');assert.ok(emailError('bad'));assert.equal(emailError('owner@example.test'),'');
});
test('hashes are salted and verify exact passwords without exposing plaintext',async()=>{
 const a=await hashPassword(' secret123 '),b=await hashPassword(' secret123 ');
 assert.ok(isPasswordHash(a));assert.notEqual(a,b);assert.ok(!a.includes('secret123'));
 assert.equal(await verifyPassword(' secret123 ',a),true);assert.equal(await verifyPassword('secret123',a),false);
 assert.equal(await verifyPassword(a,a),false);assert.equal(await verifyPassword('anything','pbkdf2-broken'),false);
});
test('maintenance hashes are compatible with Workers password verification',async()=>{
 const source="import runpy; m=runpy.run_path('scripts/migrate-account-security.py'); print(m['password_hash']('migration-test1'))";
 const encoded=execFileSync('python3',['-B','-c',source],{encoding:'utf8'}).trim();
 assert.equal(await verifyPassword('migration-test1',encoded),true);
});
test('legacy D1 sign-in upgrades plaintext, and username cookies alone cannot access account data',async t=>{
 const f=fixture(t),cookie=await f.signin();
 const row=f.sql.prepare('SELECT password,save_data FROM users WHERE username=?').get('Avery');assert.ok(isPasswordHash(row.password));assert.equal(row.save_data,'{"coins":99}');
 assert.equal((await me(f.context(undefined,'username=Avery'))).status,401);
 assert.equal((await security(f.context(undefined,'username=Avery'))).status,401);
 const response=await security(f.context(undefined,cookie));assert.equal((await response.json()).email,'owner@example.test');
 const snapshot=await(await load(f.context(undefined,cookie))).json();assert.equal(snapshot.email,'owner@example.test');assert.equal(snapshot.password,undefined);
 assert.equal((await login(f.context({username:'Avery',password:'wrong123'}))).status,401);
 assert.equal((await login(f.context({username:'Avery',password:'1234'}))).status,200);
});
test('email recovery preserves game progress, changes password and revokes old sessions',async t=>{
 const f=fixture(t),cookie=await f.signin();
 assert.equal((await recover(f.context({username:'Avery',email:'wrong@example.test',password:'newpass1'}))).status,401);
 assert.equal((await recover(f.context({username:'Avery',email:'OWNER@example.test',password:'newpass1'}))).status,200);
 assert.equal((await(await load(f.context(undefined,cookie))).json()).authenticated,false);
 assert.equal((await login(f.context({username:'Avery',password:'1234'}))).status,401);
 assert.equal((await login(f.context({username:'Avery',password:'newpass1'}))).status,200);
 assert.equal(f.sql.prepare('SELECT save_data FROM users WHERE username=?').get('Avery').save_data,'{"coins":99}');
});
test('recovery is limited and public recovery requires a password_reset Turnstile action',async t=>{
 const f=fixture(t),body={username:'Avery',email:'wrong@example.test',password:'newpass1'};
 for(let i=0;i<5;i++)assert.equal((await recover(f.context(body))).status,401);
 assert.equal((await recover(f.context(body))).status,429);
 Object.assign(f.env,{TURNSTILE_SECRET:'secret',TURNSTILE_SITEKEY:'sitekey',TURNSTILE_HOSTNAMES:'mysticallegends.org'});
 t.mock.method(globalThis,'fetch',async()=>Response.json({success:true,hostname:'mysticallegends.org',action:'signup'}));
 assert.equal((await recover(f.context({...body,'cf-turnstile-response':'token'},'','https://mysticallegends.org'))).status,403);
});
test('account details require current password and never overwrite another account',async t=>{
 const f=fixture(t),cookie=await f.signin(),body={email:'changed@example.test',password:'wrong',new_password:'newpass1'};
 assert.equal((await update(f.context(body,cookie))).status,401);
 const response=await update(f.context({...body,password:'1234'},cookie));assert.equal(response.status,200);
 assert.equal(f.sql.prepare('SELECT email FROM users WHERE username=?').get('Avery').email,'changed@example.test');
 assert.equal(f.sql.prepare('SELECT email FROM users WHERE username=?').get('Other').email,'other@example.test');
 assert.equal((await me(f.context(undefined,cookie))).status,401);
});
test('offline profiles support email recovery and preserve their game saves',async()=>{
 const map=new Map(),localStorage={getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,String(value)),removeItem:key=>map.delete(key)};
 const context=vm.createContext({localStorage,crypto:webcrypto,TextEncoder,structuredClone,location:{hostname:'localhost'}});
 vm.runInContext(readFileSync('JScratch/js/player-store.js','utf8'),context);const store=context.PlayerStore;
 await store.createOfflineAccount('Avery','password1',{coins:99},'OWNER@example.test');const account=store.localAccount();
 assert.equal(account.email,'owner@example.test');assert.equal(map.get('jscratch:player:v1:profile:Avery').includes('password1'),false);
 await assert.rejects(store.recoverOfflineAccount('Avery','wrong@example.test','newpass1'));
 await store.recoverOfflineAccount('Avery','owner@example.test','newpass1');assert.equal(store.localAccount(),null);
 await assert.rejects(store.signInOffline('Avery','password1'));await store.signInOffline('Avery','newpass1');assert.equal(store.record(account).data.coins,99);
});

test('website game gate warns signed-out players and lets them continue as guests',async()=>{
 const listeners={},nodes=[];
 const node=()=>{const handlers={};return {style:{},handlers,setAttribute(){},append(){},remove(){},focus(){},addEventListener:(name,fn)=>handlers[name]=fn};};
 const made=[];let account=null,stops=0,starts=0;
 const context=vm.createContext({AbortSignal,document:{createElement:()=>{const n=node();made.push(n);return n;},body:{append:n=>nodes.push(n)}},
  PlayerStore:{isSignedOut:()=>!account,localAccount:()=>account,activateCloud(){}},
  fetch:async()=>{throw Error('offline');},window:{addEventListener:(name,fn)=>listeners[name]=fn,MLGame:{ENGINE:{running:false},stop:()=>stops++,start:()=>starts++}}});
 vm.runInContext(readFileSync('JScratch/js/player-gate.js','utf8'),context);
 let settled=false;const gate=context.window.MLGamePlayerGate().then(v=>{settled=true;return v;});
 await new Promise(r=>setTimeout(r,0));assert.equal(nodes.length,1);assert.equal(settled,false);
 const guest=made.find(n=>n.textContent==='Continue as Guest');guest.handlers.click();
 assert.equal(await gate,true);assert.equal(context.window.MLGameGuest,true);
 assert.equal(await context.window.MLGamePlayerGate(),true);assert.equal(nodes.length,1);
 listeners.storage();assert.equal(stops,0);
 account={username:'offline',id:'local'};assert.equal(await context.window.MLGamePlayerGate(),true);assert.equal(context.window.MLGameGuest,false);
 context.window.MLGame.ENGINE.running=true;account=null;listeners.storage();assert.equal(stops,1);assert.equal(nodes.length,2);
});
