import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {profilePreset,localOwner} from '../data/profile-presets.mjs';
import {createInitialData,createStarterPresetData} from '../data/player-registration.mjs';
import {initializeOwnedCharacterBuilds} from '../data/character-build-defaults.mjs';
import {onRequestPost as login} from '../functions/api/login.js';
import {onRequestDelete as remove,onRequestPost as update} from '../functions/api/profile.js';
const roster=JSON.parse(readFileSync('images/mlg-assets/data-character.json','utf8'));
test('starter preset restores three equipped characters and survives build initialization',()=>{
 const initial=createInitialData(),preset=profilePreset({...initial,silver_coin:123,flags:{keep:true}},'starter',roster);
 assert.equal(preset.silver_coin,123);assert.deepEqual(preset.flags,{keep:true});assert.deepEqual(preset.c_owned.flatMap((v,i)=>v?[i+1]:[]),[1,2,4]);
 assert.deepEqual(initial.active_team,{main:['c1','c2','c10'],support:['c3']});
 for(const id of [1,2,3,10])assert.equal(initial.c_owned[id-1],1);
 for(const id of ['c1','c2','c4']){assert.ok(preset[id].equip.weapon.length);assert.ok(preset[id].equip.artifact4.length);assert.ok(preset.character_builds[id].gear.weapon);}
 assert.equal(initializeOwnedCharacterBuilds(preset),preset);assert.equal(initial.c1.equip.weapon.length,0);assert.ok(createStarterPresetData().c1.equip.weapon.length);
});
test('all preset includes alter ownership and reset returns gear while retaining currencies',()=>{
 const all=profilePreset({...createInitialData(),silver_coin:77},'all',roster);
 for(const id of Object.keys(roster).filter(id=>/^c\d+[a-z]?$/.test(id))){assert.ok(/^c\d+$/.test(id)?all.c_owned[Number(id.slice(1))-1]:all.c_alter_owned[id],id);assert.ok(all.character_builds[id]);}
 const reset=profilePreset(all,'reset',roster);assert.ok(reset.c_owned.every(value=>value===0));assert.deepEqual(reset.c_alter_owned,{});assert.deepEqual(reset.character_builds,{});assert.equal(reset.silver_coin,77);assert.ok(reset.inventory1.length);assert.ok(reset.inventory2.length);assert.equal(reset.c1.equip.weapon.length,0);
});
test('local owner controls exclude other usernames and hosted domains',()=>{
 assert.equal(localOwner('Avery','localhost'),true);assert.equal(localOwner('Admin','127.0.0.1'),true);assert.equal(localOwner('Other','localhost'),false);assert.equal(localOwner('Avery','mysticallegends.org'),false);assert.equal(localOwner('Avery','localhost.evil.test'),false);
});
function fixture(t){
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());sql.exec('PRAGMA foreign_keys=ON');sql.exec(readFileSync('migrations/schema.sql','utf8'));
 sql.exec(`INSERT INTO users(username,password,save_data) VALUES ('Avery','1111','{"coins":10}'),('Admin','2222','{"coins":20}'),('Other','3333','{}')`);
 const env={DB:{prepare(query){const statement=sql.prepare(query),bind=(...args)=>({first:async()=>statement.get(...args)??null,all:async()=>({results:statement.all(...args)}),run:async()=>({meta:statement.run(...args)})});return {...bind(),bind};}}};
 const context=(method,body,cookie='',origin='http://localhost:8788')=>({env,request:new Request(origin+'/api/profile',{method,headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)})});
 async function session(username='Avery',password='1111'){const response=await login(context('POST',{username,password}));assert.equal(response.status,200);return response.headers.getSetCookie().map(cookie=>cookie.split(';')[0]).join('; ');}
 return {sql,env,context,session};
}
test('delete requires a real session, matching username and password, and cascades only that profile',async t=>{
 const f=fixture(t),cookie=await f.session();f.sql.exec(`INSERT INTO user_account_preferences(user_id) VALUES (1),(2)`);
 assert.equal((await remove(f.context('DELETE',{confirm_username:'Avery',password:'1111'},'username=Avery'))).status,401);
 assert.equal((await remove(f.context('DELETE',{confirm_username:'Admin',password:'1111'},cookie))).status,400);
 assert.equal((await remove(f.context('DELETE',{confirm_username:'Avery',password:'wrong'},cookie))).status,401);
 const result=await remove(f.context('DELETE',{confirm_username:'Avery',password:'1111'},cookie));assert.equal(result.status,200);assert.equal(f.sql.prepare('SELECT count(*) n FROM users WHERE username=?').get('Avery').n,0);
 assert.equal(f.sql.prepare('SELECT count(*) n FROM users').get().n,2);assert.equal(f.sql.prepare('SELECT count(*) n FROM user_account_preferences').get().n,1);assert.equal(f.sql.prepare('SELECT count(*) n FROM jscratch_sessions').get().n,0);
});
test('local database replacement is owner-only, revision checked, and unavailable on public hosts',async t=>{
 const f=fixture(t),cookie=await f.session();const {digest}=await import('../functions/_player-session.js');
 const body={username:'Avery',revision:await digest('{"coins":10}'),data:{coins:99}};
 assert.equal((await update(f.context('POST',body,cookie,'https://mysticallegends.org'))).status,403);
 assert.equal((await update(f.context('POST',{...body,username:'Admin'},cookie))).status,401);
 assert.equal((await update(f.context('POST',{...body,revision:'stale'},cookie))).status,409);
 assert.equal((await update(f.context('POST',body,cookie))).status,200);assert.equal(JSON.parse(f.sql.prepare('SELECT save_data FROM users WHERE id=1').get().save_data).coins,99);
 const other=await f.session('Other','3333');assert.equal((await update(f.context('POST',{...body,username:'Other'},other))).status,401);
});
test('browser profile deletion removes only its saves and preferences',async()=>{
 const storage=new Map(),localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,String(value)),removeItem:key=>storage.delete(key)},context=vm.createContext({localStorage,crypto:webcrypto,TextEncoder,structuredClone,location:{hostname:'localhost'}});
 vm.runInContext(readFileSync('JScratch/js/player-store.js','utf8'),context);const store=context.PlayerStore;
 await store.createOfflineAccount('Other','2222',{coins:20});const other=store.localAccount();await store.createOfflineAccount('Avery','1111',{coins:10});const avery=store.localAccount();storage.set('jscratch:player:v1:preferences:'+avery.id,'{}');
 store.removeProfile(avery);assert.equal(store.localAccount(),null);assert.equal(store.record(other).data.coins,20);assert.equal(store.record(avery),null);assert.equal(storage.has('jscratch:player:v1:preferences:'+avery.id),false);
});
test('public transfers require exact window, origin, nonce and Avery payload identity',async()=>{
 const {matchesTransfer,validTransfer}=await import('../assets/js/account-profile-transfer.js');const popup={};
 const event={source:popup,origin:'https://mysticallegends.org',data:{nonce:'channel'}};
 assert.equal(matchesTransfer(event,popup,event.origin,'channel'),true);assert.equal(matchesTransfer(event,{},event.origin,'channel'),false);assert.equal(matchesTransfer(event,popup,'https://evil.test','channel'),false);assert.equal(matchesTransfer(event,popup,event.origin,'wrong'),false);
 assert.equal(Boolean(validTransfer({username:'Other',data:{}})),false);assert.equal(Boolean(validTransfer({username:'Avery',data:{coins:3}})),true);
});
test('public registration reserves owner names while existing authenticated owners retain access',async t=>{
 const {onRequestPost:create}=await import('../functions/api/create-user.js');const f=fixture(t);
 assert.equal((await create(f.context('POST',{username:'Avery',password:'1111'},'','https://game.test'))).status,403);
 assert.equal((await create(f.context('POST',{username:'admin',password:'1111'},'','https://game.test'))).status,403);
 Object.assign(f.env,{TURNSTILE_SECRET:'test-secret',TURNSTILE_SITEKEY:'test-sitekey',TURNSTILE_HOSTNAMES:'game.test'});
 t.mock.method(globalThis,'fetch',async()=>Response.json({success:true,hostname:'game.test',action:'signup'}));
 const cookie=await f.session();assert.equal((await create(f.context('POST',{username:'Admin',password:'password2',email:'player@example.test','cf-turnstile-response':'test-token'},cookie,'https://game.test'))).status,409);
});
