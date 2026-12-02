import {prunePublishedReviews} from '../_review-retention.js';
import {sameOrigin,currentPlayerUser,digest,playerResponse} from '../_player-session.js';
import {skillPath,safeSkillSource,skillReviewer as reviewer,ensureSkillEdits,skillHash,publishSkillEdit,readSkillSource} from '../_skill-edits.js';
export async function onRequestGet(context){
 try{
  const user=await reviewer(context);
  const params=new URL(context.request.url).searchParams;
  if(params.has('capabilities'))return playerResponse({canPublish:Boolean(user)});
  if(!user)return playerResponse({error:'Sign in as a skill reviewer (Avery).'},403);
  if(params.has('path')){const path=skillPath(params.get('path')),source=await readSkillSource(context,path,true);return playerResponse({source,baseHash:await skillHash(source)});}
  await ensureSkillEdits(context.env);
  const result=await context.env.DB.prepare("SELECT id,path,source,base_source,base_hash,author,status,created_at,reviewer,commit_sha FROM skill_edits WHERE status != 'rejected' ORDER BY created_at DESC LIMIT 100").all();
  return playerResponse({edits:result.results||[],reviewer:user.username});
 }catch{return playerResponse({error:'The review queue is unavailable.'},503);}
}
export async function onRequestPost(context){
 const {request,env}=context;
 if(!sameOrigin(request))return playerResponse({error:'Use this website to submit edits.'},403);
 try{
  const reader=request.body?.getReader();if(!reader)throw Error('Missing edit.');
  let size=0,chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>250000){await reader.cancel();return playerResponse({error:'Edit too large.'},413);}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}const body=JSON.parse(new TextDecoder().decode(bytes));
  await ensureSkillEdits(env);
  const user=await reviewer(context);
  if(body.action){
   if(!user)return playerResponse({error:'Reviewer sign-in required.'},403);
   const edit=await env.DB.prepare('SELECT * FROM skill_edits WHERE id=?').bind(String(body.id)).first();
   if(!edit||edit.status!=='pending')throw Error('This revision is no longer pending.');
   if(body.action==='reject'){await env.DB.prepare("DELETE FROM skill_edits WHERE id=? AND status='pending'").bind(edit.id).run();return playerResponse({message:'Revision rejected.'});}
   if(body.action!=='approve')throw Error('Unknown action.');
   const commit=await publishSkillEdit(context,edit,user);return playerResponse({message:'Published to GitHub. Deployment will update the page.',commit});
  }
  const path=skillPath(body.path);
  const html=await readSkillSource(context,path,Boolean(user));
  const safeSource=safeSkillSource(body.source,path);safeSkillSource(html,path);
  if(await skillHash(html)!==body.baseHash)throw Object.assign(Error('This file changed. Reopen it and merge your draft before saving again.'),{status:409});
  const now=Date.now(),client=await digest(request.headers.get('CF-Connecting-IP')||'unknown');
  const count=await env.DB.prepare('SELECT COUNT(*) AS count FROM skill_edits WHERE client_hash=? AND created_at>?').bind(client,now-3600000).first();
  if(!user&&count?.count>=10)return playerResponse({error:'Please wait before submitting more revisions.'},429);
  const account=user||await currentPlayerUser(request,env),edit={id:crypto.randomUUID(),path,source:safeSource,base_hash:body.baseHash};
  await env.DB.prepare('INSERT INTO skill_edits (id,path,source,base_hash,author,client_hash,created_at,base_source) VALUES (?,?,?,?,?,?,?,?)').bind(edit.id,path,safeSource,body.baseHash,account?.username||'Visitor',client,now,safeSkillSource(html,path)).run();
  await prunePublishedReviews(env.DB,'skill_edits',now);
  if(user){try{const commit=await publishSkillEdit(context,edit,user);return playerResponse({message:'Published to GitHub. Deployment will update the page.',published:true,baseHash:await skillHash(safeSource),commit,id:edit.id});}catch(error){return playerResponse({message:'Saved to the review queue. '+error.message,published:false,id:edit.id});}}
  return playerResponse({message:'Your edit was submitted for review.',published:false,id:edit.id});
 }catch(error){return playerResponse({error:error.message||'Unable to save the revision.'},error.status||400);}
}
