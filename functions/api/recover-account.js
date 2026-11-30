import {sameOrigin,playerResponse} from '../_player-session.js';
import {readSaveText} from '../_player-save.js';
import {ensureAuthSchema,allowAuthAttempt} from '../_auth-schema.js';
import {hashPassword} from '../_password.js';
import {verifyRegistration} from '../_registration-turnstile.js';
import {emailError,normalizeEmail,passwordError} from '../../data/player-registration.mjs';

export async function onRequestPost({request,env}) {
 if(!sameOrigin(request))return playerResponse({error:'Use this website to recover your account.'},403);
 let body;try{body=JSON.parse(await readSaveText(request,4096));}catch{}
 if(!body||typeof body.username!=='string'||!body.username.trim()||body.username.length>32)return playerResponse({error:'Enter your username.'},400);
 const error=emailError(body.email)||passwordError(body.password);
 if(error)return playerResponse({error},400);
 const verification=await verifyRegistration(request,env,body['cf-turnstile-response'],'password_reset');
 if(verification)return verification;
 if(!env.DB)return playerResponse({code:'database_unavailable',error:'D1 is unavailable.'},503);
 await ensureAuthSchema(env);
 const username=body.username.trim(),email=normalizeEmail(body.email);
 if(!await allowAuthAttempt(env,request,'recovery',username,5))return playerResponse({error:'Too many recovery attempts. Try again in 15 minutes.'},429);
 const user=await env.DB.prepare('SELECT id,password,email FROM users WHERE username = ?').bind(username).first();
 if(!user?.email||normalizeEmail(user.email)!==email)return playerResponse({error:'The username and email do not match.'},401);
 const hashed=await hashPassword(body.password);
 // Both updates occur in one transaction. Concurrent recovery cannot overwrite a
 // password that changed after this request checked the credentials.
 const results=await env.DB.batch([
  env.DB.prepare('UPDATE users SET password = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND password = ? AND email = ?').bind(hashed,user.id,user.password,user.email),
  env.DB.prepare('DELETE FROM jscratch_sessions WHERE user_id = ? AND EXISTS(SELECT 1 FROM users WHERE id = ? AND password = ?)').bind(user.id,user.id,hashed)
 ]);
 if(!results[0].meta.changes)return playerResponse({error:'Account details changed. Try again.'},409);
 return playerResponse({success:true,message:'Password updated. Sign in with your new password.'});
}
