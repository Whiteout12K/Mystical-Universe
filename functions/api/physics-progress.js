import {currentPlayerUser,playerResponse,sameOrigin} from '../_player-session.js';
import {readSaveText} from '../_player-save.js';
export const allowedPhysicsUser = user => user?.username === 'Avery';
async function ensure(env){
 await env.DB.prepare(`CREATE TABLE IF NOT EXISTS physics_progress (
 user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 question_id TEXT NOT NULL, payload TEXT NOT NULL, updated INTEGER NOT NULL,
 PRIMARY KEY(user_id,question_id))`).run();
}
async function auth({request,env}){
 if(!env.DB)return {response:playerResponse({error:'D1 unavailable'},503)};
 const user=await currentPlayerUser(request,env);
 if(!user)return {response:playerResponse({error:'Sign in'},401)};
 if(!allowedPhysicsUser(user))return {response:playerResponse({error:'Forbidden'},403)};
 return {user};
}
async function load(env,user){
 const result=await env.DB.prepare('SELECT question_id,payload FROM physics_progress WHERE user_id=?').bind(user.id).all();
 return playerResponse({username:user.username,userId:user.id,entries:Object.fromEntries(result.results.map(r=>[r.question_id,JSON.parse(r.payload)]))});
}
export async function onRequestGet(context){
 const {user,response}=await auth(context);if(response)return response;
 if(new URL(context.request.url).searchParams.get('access')==='1')return playerResponse({username:user.username,userId:user.id});
 await ensure(context.env);return load(context.env,user);
}
function valid(id,e){
 return /^[a-z][a-z0-9-]{1,63}$/.test(id)&&e&&typeof e==='object'&&
 Number.isInteger(e.attempts)&&e.attempts>=0&&e.attempts<=100000&&Number.isInteger(e.correct)&&e.correct>=0&&e.correct<=e.attempts&&
 ['none','work','skilled'].includes(e.mark)&&typeof e.saved==='boolean'&&typeof e.lastCorrect==='boolean'&&typeof e.note==='string'&&e.note.length<=2000&&
 (e.guidedRead===undefined||typeof e.guidedRead==='boolean')&&Number.isSafeInteger(e.updated)&&e.updated>=0&&e.updated<=Date.now()+300000;
}
export async function onRequestPost(context){
 const {request,env}=context;
 if(!sameOrigin(request))return playerResponse({error:'Wrong origin'},403);
 if(request.headers.get('Content-Type')?.split(';')[0]!=='application/json')return playerResponse({error:'JSON required'},415);
 const {user,response}=await auth(context);if(response)return response;
 let entries;try{entries=JSON.parse(await readSaveText(request,1000000))?.entries;}catch{}
 if(!entries||typeof entries!=='object'||Array.isArray(entries))return playerResponse({error:'Invalid progress'},400);
 const rows=Object.entries(entries);if(rows.length>1000||rows.some(([id,e])=>!valid(id,e)))return playerResponse({error:'Invalid question record'},400);
 await ensure(env);
 // Per-question last-write-wins for scoring and notes. Guided reading is
 // monotonic: an older device or cached client cannot erase a reviewed step.
 const sql=`INSERT INTO physics_progress(user_id,question_id,payload,updated) VALUES(?,?,?,?)
 ON CONFLICT(user_id,question_id) DO UPDATE SET
 payload=CASE WHEN excluded.updated>=physics_progress.updated
 THEN json_patch(physics_progress.payload,excluded.payload)
 ELSE json_patch(physics_progress.payload,'{"guidedRead":true}') END,
 updated=MAX(excluded.updated,physics_progress.updated)
 WHERE excluded.updated>=physics_progress.updated OR json_extract(excluded.payload,'$.guidedRead')=1`;
 for(let i=0;i<rows.length;i+=50)await env.DB.batch(rows.slice(i,i+50).map(([id,e])=>env.DB.prepare(sql).bind(user.id,id,JSON.stringify({attempts:e.attempts,correct:e.correct,lastCorrect:e.lastCorrect,mark:e.mark,saved:e.saved,note:e.note,updated:e.updated,...(e.guidedRead===true?{guidedRead:true}:{})}),e.updated)));
 return load(env,user);
}
