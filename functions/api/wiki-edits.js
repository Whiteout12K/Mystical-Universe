import {prunePublishedReviews} from '../_review-retention.js';
import {sameOrigin,currentPlayerUser,digest,playerResponse} from '../_player-session.js';
import {readEditRequest} from '../_edit-request.js';
import {replaceWiki,isWikiReviewer,ensureWikiEdits,publishWikiEdit,readWikiArticle} from '../_wiki-edits.js';

const fields='id,path,author,status,created_at,reviewer,commit_sha';
const details=fields+',source,base_source,base_hash';
const errorResponse=error=>playerResponse({error:error.message||'Unable to save the revision.'},error.status||400);
export async function onRequestGet(context){
 try{
  const user=await currentPlayerUser(context.request,context.env),canReview=isWikiReviewer(user),params=new URL(context.request.url).searchParams;
  if(params.has('capabilities'))return playerResponse({canSuggest:!!user,canReview,username:user?.username||null});
  if(!user)return playerResponse({error:'Sign in to suggest wiki edits.'},401);
  if(params.has('path')){const article=await readWikiArticle(context,params.get('path'),canReview);return playerResponse({source:article.source,baseHash:article.baseHash,canReview});}
  if(!canReview)return playerResponse({error:'Sign in as Avery or Admin to review suggestions.'},403);
  await ensureWikiEdits(context.env);
  if(params.has('id')){const edit=await context.env.DB.prepare('SELECT '+details+' FROM wiki_edits WHERE id=?').bind(params.get('id')).first();return edit?playerResponse({edit}):playerResponse({error:'Suggestion no longer exists.'},404);}
  const state=params.get('status')||'pending',query=(params.get('q')||'').trim().slice(0,100),offset=Math.max(0,Math.min(100000,Number.parseInt(params.get('offset'),10)||0));
  if(!['pending','published','publishing','all'].includes(state))throw Error('Invalid review filter.');
  const where=state==='all'?"status IN ('pending','published','publishing')":"status=?",binds=state==='all'?[]:[state];
  const filter=query?' AND (instr(lower(path),lower(?))>0 OR instr(lower(author),lower(?))>0)':'';if(query)binds.push(query,query);
  const {results=[]}=await context.env.DB.prepare('SELECT '+fields+' FROM wiki_edits WHERE '+where+filter+' ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET ?').bind(...binds,offset).all();
  return playerResponse({edits:results.slice(0,50),hasMore:results.length>50,offset,reviewer:user.username});
 }catch(error){return errorResponse(error);}
}
async function applyReview(context,user,id,action,merged){
 const db=context.env.DB;
 if(action==='reject'||action==='remove'){
  const status=action==='reject'?'pending':'published';
  const result=await db.prepare('DELETE FROM wiki_edits WHERE id=? AND status=?').bind(id,status).run();
  if(!result.meta.changes)throw Error('Suggestion is no longer '+status+'.');
  return {id,ok:true,message:action==='reject'?'Suggestion discarded.':'Published history removed (article unchanged).'};
 }
 const edit=await db.prepare('SELECT * FROM wiki_edits WHERE id=? AND status=?').bind(id,'pending').first();
 if(!edit)throw Error('Suggestion is no longer pending.');
 // Claim first so another reviewer cannot discard or approve during publication.
 const claim=await db.prepare("UPDATE wiki_edits SET status='publishing',published_at=? WHERE id=? AND status='pending'").bind(Date.now(),id).run();
 if(!claim.meta.changes)throw Error('Suggestion is being reviewed elsewhere.');
 try{
  const revision=merged?{...edit,source:merged.source,base_hash:merged.baseHash,base_source:null}:edit;
  const commit=await publishWikiEdit(context,revision,user);
  return {id,ok:true,message:commit?'Published to GitHub.':'Article already contains this source.',commit};
 }catch(error){await db.prepare("UPDATE wiki_edits SET status='pending',published_at=NULL WHERE id=? AND status='publishing'").bind(id).run();throw error;}
}
export async function onRequestPost(context){
 const {request,env}=context;
 if(!sameOrigin(request))return playerResponse({error:'Use this website to submit edits.'},403);
 try{
  const user=await currentPlayerUser(request,env);
  if(!user)return playerResponse({error:'Sign in to suggest wiki edits.'},401);
  const canReview=isWikiReviewer(user),body=await readEditRequest(request);
  await ensureWikiEdits(env);
  if(body.action){
   if(!canReview)return playerResponse({error:'Reviewer sign-in required.'},403);
   if(!['approve','reject','remove','merge'].includes(body.action))throw Error('Unknown action.');
   const ids=[...new Set(Array.isArray(body.ids)?body.ids:[body.id])];
   if(!ids.length||ids.length>10||ids.some(id=>typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id)))throw Error('Choose up to ten suggestions.');
   if(body.action==='merge'&&(ids.length!==1||typeof body.source!=='string'||typeof body.baseHash!=='string'))throw Error('Choose one merged revision.');
   const results=[];
   for(const id of ids){try{results.push(await applyReview(context,user,id,body.action==='merge'?'approve':body.action,body.action==='merge'?body:null));}catch(error){results.push({id,ok:false,message:error.message});}}
   return playerResponse({results,message:results.filter(result=>result.ok).length+' of '+ids.length+' suggestions processed.'});
  }
  const article=await readWikiArticle(context,body.path,canReview);
  replaceWiki(article.html,body.source);
  if(article.baseHash!==body.baseHash&&await digest(article.html)!==body.baseHash)throw Object.assign(Error('This article changed. Reopen it before submitting your edit.'),{status:409});
  if(body.source===article.source)throw Error('There are no changes to submit.');
  const now=Date.now(),client=await digest(request.headers.get('CF-Connecting-IP')||'unknown');
  const existing=await env.DB.prepare("SELECT id,source,base_hash FROM wiki_edits WHERE path=? AND author=? AND status='pending' ORDER BY created_at DESC LIMIT 1").bind(body.path,user.username).first();
  if(existing?.source===body.source&&existing.base_hash===article.baseHash)return playerResponse({message:'This suggestion is already pending.',id:existing.id});
  const count=await env.DB.prepare('SELECT COUNT(*) AS count FROM wiki_edits WHERE author=? AND created_at>?').bind(user.username,now-3600000).first();
  if(!canReview&&count?.count>=10)return playerResponse({error:'Please wait before submitting more suggestions.'},429);
  const id=crypto.randomUUID();
  await env.DB.prepare('INSERT INTO wiki_edits (id,path,source,base_hash,author,client_hash,created_at,base_source) VALUES (?,?,?,?,?,?,?,?)').bind(id,body.path,body.source,article.baseHash,user.username,client,now,article.source).run();
  await prunePublishedReviews(env.DB,'wiki_edits',now);
  if(canReview){try{const result=await applyReview(context,user,id,'approve');return playerResponse({message:'Published to GitHub. Deployment will update the page.',published:true,id,commit:result.commit,baseHash:await digest(body.source)});}catch(error){return playerResponse({message:'Saved to the review queue. '+error.message,published:false,id});}}
  return playerResponse({message:'Your suggestion was submitted for review.',published:false,id});
 }catch(error){return errorResponse(error);}
}
