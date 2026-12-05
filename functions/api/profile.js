import {tcgDecksError} from '../../data/tcg-decks.mjs';
import {currentPlayerUser,digest,playerResponse,deletePlayerSession} from '../_player-session.js';
import {readSaveText,replacePlayerSave} from '../_player-save.js';
import {localOwner} from '../../data/profile-presets.mjs';
import {verifyPassword} from '../_password.js';
const fail=(error,status)=>playerResponse({error},status);
async function bodyFor(request,limit){
 if(request.headers.get('Origin')!==new URL(request.url).origin)return null;
 if(request.headers.get('Content-Type')?.split(';')[0]!=='application/json')return null;
 try{return JSON.parse(await readSaveText(request,limit));}catch{return null;}
}
export async function onRequestDelete({request,env}){
 const body=await bodyFor(request,2048);if(!body)return fail('Use Account on this website to delete a profile.',403);
 if(!env.DB)return fail('The account database is unavailable.',503);
 const user=await currentPlayerUser(request,env);if(!user)return fail('Sign in again before deleting this account.',401);
 if(body.confirm_username!==user.username||typeof body.password!=='string')return fail('Enter your username and password to confirm deletion.',400);
 const stored=await env.DB.prepare('SELECT password FROM users WHERE id = ?').bind(user.id).first();
 if(!stored||!await verifyPassword(body.password,stored.password))return fail('Incorrect password. Nothing was deleted.',401);
 // Related preferences, sessions, and backup receipts use ON DELETE CASCADE.
 const deleted=await env.DB.prepare('DELETE FROM users WHERE id = ? AND password = ?').bind(user.id,stored.password).run();
 if(!deleted.meta.changes)return fail('Account credentials changed. Sign in again before deleting.',409);
 const response=playerResponse({success:true,username:user.username});response.headers.append('Set-Cookie','username=; Path=/; SameSite=Lax; Max-Age=0');response.headers.append('Set-Cookie',await deletePlayerSession(request,env));return response;
}
export async function onRequestPost({request,env}){
 const hostname=new URL(request.url).hostname;
 if(!localOwner('Avery',hostname))return fail('Local profile tools are available only on localhost.',403);
 const body=await bodyFor(request,1100000);if(!body)return fail('Send profile data from this localhost account page.',403);
 if(!env.DB)return fail('The local account database is unavailable.',503);
 const user=await currentPlayerUser(request,env);if(!user||!localOwner(user.username,hostname)||body.username!==user.username)return fail('Sign in to the matching local Avery or Admin database account first.',401);
 if(!body.data||typeof body.data!=='object'||Array.isArray(body.data)||typeof body.revision!=='string')return fail('Invalid profile data.',400);
 const deckError=tcgDecksError(body.data.tcg_decks);if(deckError)return fail(deckError,400);
 const text=JSON.stringify(body.data);if(new TextEncoder().encode(text).length>1024*1024)return fail('Profile data exceeds 1 MB.',413);
 if(body.revision!==await digest(user.save_data))return fail('The local database changed. Reload Account and try again.',409);
 if(text!==user.save_data&&!await replacePlayerSave(env,user,text))return fail('The local database changed. Reload Account and try again.',409);
 return playerResponse({authenticated:true,username:user.username,userId:user.id,data:body.data,revision:await digest(text)});
}
