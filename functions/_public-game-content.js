// Public authored game JSON: same source as the editor, with a bounded edge cache.
// The deployed asset must exist, so the GitHub credential cannot expose unpublished files.
import {skillPath,readSkillSource} from './_skill-edits.js';
const contentCache=()=>globalThis.caches?.default;
function cacheKey(url,path){
 const key=new URL('/api/game-content-cache',url);key.searchParams.set('path',path);
 return new Request(key,{method:'GET'});
}
function publicResponse(source,label,ttl){
 return new Response(source,{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age='+ttl,'X-Game-Content':label,'X-Content-Type-Options':'nosniff'}});
}
function noBrowserCache(response){
 const headers=new Headers(response.headers);headers.set('Cache-Control','no-store');
 return new Response(response.body,{status:response.status,headers});
}
export async function invalidatePublicGameContent(context,path){
 try{await contentCache()?.delete(cacheKey(context.request.url,skillPath(path)));}catch{/* A short edge TTL still bounds staleness. */}
}
export async function publicGameContent(context){
 const url=new URL(context.request.url),path=url.pathname;
 if(['localhost','127.0.0.1','::1','[::1]'].includes(url.hostname))return context.next();
 try{skillPath(path);}catch{return context.next();}
 if(!context.env.WIKI_GITHUB_TOKEN)return context.next();
 const cache=contentCache(),key=cacheKey(context.request.url,path);
 try{const hit=await cache?.match(key);if(hit)return noBrowserCache(hit);}catch{}
 const deployed=await context.env.ASSETS.fetch(new Request(new URL(path,context.request.url),{method:'GET'}));
 if(!deployed.ok)return deployed;
 // Do not permit arbitrary repository reads or unpublished/non-JSON assets.
 if(!/application\/json|text\/plain/i.test(deployed.headers.get('Content-Type')||''))return deployed;
 try{
  const source=await readSkillSource(context,path,true);
  JSON.parse(source);
  const response=publicResponse(source,'published',45);
  if(cache)try{await cache.put(key,response.clone());}catch{}
  return noBrowserCache(response);
 }catch{
  const response=publicResponse(await deployed.text(),'deployed',10);
  if(cache)try{await cache.put(key,response.clone());}catch{}
  return noBrowserCache(response);
 }
}
