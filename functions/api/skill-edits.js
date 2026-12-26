import {sameOrigin,playerResponse} from '../_player-session.js';
import {readEditRequest} from '../_edit-request.js';
import {skillPath,safeSkillSource,skillReviewer,skillHash,publishSkillEdit,readSkillSource} from '../_skill-edits.js';
export async function onRequestGet(context){
 try{
  const user=await skillReviewer(context),params=new URL(context.request.url).searchParams;
  if(params.has('capabilities'))return playerResponse({canPublish:!!user});
  if(!user)return playerResponse({error:'Only Avery can edit skills.'},403);
  if(!params.has('path'))return playerResponse({error:'Skill changes publish directly; no approval queue.'},400);
  const path=skillPath(params.get('path')),source=await readSkillSource(context,path,true);
  return playerResponse({source,baseHash:await skillHash(source)});
 }catch(error){return playerResponse({error:error.message||'Unable to load skill source.'},error.status||400);}
}
export async function onRequestPost(context){
 if(!sameOrigin(context.request))return playerResponse({error:'Use this website to save skills.'},403);
 try{
  const user=await skillReviewer(context);
  if(!user)return playerResponse({error:'Only Avery can edit skills.'},403);
  const body=await readEditRequest(context.request),path=skillPath(body.path),source=safeSkillSource(body.source,path),id=crypto.randomUUID();
  if(body.action)throw Error('Skill changes do not use an approval queue.');
  const commit=await publishSkillEdit(context,{id,path,source,base_hash:body.baseHash},user);
  return playerResponse({message:'Published to GitHub. Deployment will update the page.',published:true,id,commit,baseHash:await skillHash(source)});
 }catch(error){return playerResponse({error:error.message||'Unable to publish skills.'},error.status||400);}
}
