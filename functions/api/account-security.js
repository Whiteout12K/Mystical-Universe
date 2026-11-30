import {currentPlayerUser,playerResponse,sameOrigin,createPlayerSession} from '../_player-session.js';
import {ensureAuthSchema} from '../_auth-schema.js';
import {hashPassword,verifyPassword} from '../_password.js';
import {readSaveText} from '../_player-save.js';
import {emailError,normalizeEmail,passwordError} from '../../data/player-registration.mjs';

export async function onRequestGet({request,env}) {
 if(!env.DB)return playerResponse({error:'D1 is unavailable.'},503);
 const user=await currentPlayerUser(request,env);
 if(!user)return playerResponse({error:'Sign in to manage your account.'},401);
 await ensureAuthSchema(env);
 const identity=await env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(user.id).first();
 return playerResponse({username:user.username,email:identity?.email||''});
}
export async function onRequestPost({request,env}) {
 if(!sameOrigin(request))return playerResponse({error:'Use Account on this website.'},403);
 if(!env.DB)return playerResponse({error:'D1 is unavailable.'},503);
 const user=await currentPlayerUser(request,env);
 if(!user)return playerResponse({error:'Sign in to manage your account.'},401);
 let body;try{body=JSON.parse(await readSaveText(request,4096));}catch{}
 const error=emailError(body?.email)||(body?.new_password?passwordError(body.new_password):'');
 if(error)return playerResponse({error},400);
 const row=await env.DB.prepare('SELECT password FROM users WHERE id = ?').bind(user.id).first();
 if(!row||!await verifyPassword(body?.password,row.password))return playerResponse({error:'Incorrect current password.'},401);
 await ensureAuthSchema(env);
 const email=normalizeEmail(body.email),password=body.new_password||body.password;
 const hashed=await hashPassword(password);
 const result=await env.DB.batch([
  env.DB.prepare('UPDATE users SET email = ?, password = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND password = ?').bind(email,hashed,user.id,row.password),
  env.DB.prepare('DELETE FROM jscratch_sessions WHERE user_id = ? AND EXISTS(SELECT 1 FROM users WHERE id = ? AND password = ?)').bind(user.id,user.id,hashed)
 ]);
 if(!result[0].meta.changes)return playerResponse({error:'Account details changed. Sign in again.'},409);
 const response=playerResponse({success:true,username:user.username,email});
 try{response.headers.append('Set-Cookie',await createPlayerSession(request,env,user.id,hashed));}
 catch{return playerResponse({error:'Account details changed. Sign in again.'},409);}
 return response;
}
