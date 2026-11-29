import {ensureReviewRetention} from './_review-retention.js';
import {currentPlayerUser,digest} from './_player-session.js';
export const wikiBlock=/<script\b[^>]*\btype\s*=\s*["']text\/x-wiki["'][^>]*>([\s\S]*?)<\/script\s*>/i;
export function wikiPath(value){
 const path=String(value||'');
 if(!/^\/wiki\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.html$/i.test(path)||/\/wiki-(?:editor|code)\//i.test(path))throw Error('Choose an existing wiki article.');
 return path;
}
export function replaceWiki(html,source){
 if(typeof source!=='string'||!source.trim()||new TextEncoder().encode(source).length>200000||/<\/?script\b/i.test(source))throw Error('Invalid wiki content (maximum 200 KB; script tags are not allowed).');
 if(!wikiBlock.test(html))throw Error('This page is not an editable wiki article.');
 return html.replace(wikiBlock,full=>full.slice(0,full.indexOf('>')+1)+source+full.slice(full.lastIndexOf('</')));
}
export async function reviewer(context){
 const user=await currentPlayerUser(context.request,context.env);
 const allowed=String(context.env.WIKI_REVIEWERS||'Avery,Admin').split(',').map(name=>name.trim());
 return user&&allowed.includes(user.username)?user:null;
}
export async function ensureWikiEdits(env){
 await env.DB.prepare(`CREATE TABLE IF NOT EXISTS wiki_edits (id TEXT PRIMARY KEY,path TEXT NOT NULL,source TEXT NOT NULL,base_source TEXT,base_hash TEXT NOT NULL,author TEXT NOT NULL,client_hash TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',created_at INTEGER NOT NULL,reviewer TEXT,commit_sha TEXT)`).run();
 const columns=await env.DB.prepare('PRAGMA table_info(wiki_edits)').all();
 if(!columns.results.some(column=>column.name==='base_source')){
  try{await env.DB.prepare('ALTER TABLE wiki_edits ADD COLUMN base_source TEXT').run();}
  catch(error){if(!String(error.message).includes('duplicate column'))throw error;}
 }
 await ensureReviewRetention(env.DB,'wiki_edits');
}
export async function github(env,path,options={}){
 if(!env.WIKI_GITHUB_TOKEN)throw Error('Publishing needs the WIKI_GITHUB_TOKEN server secret. The edit remains in the queue.');
 const repo=env.WIKI_GITHUB_REPOSITORY||'Whiteout12K/Mystical-Universe';
 const response=await fetch('https://api.github.com/repos/'+repo+'/contents/'+path.replace(/^\//,'')+(options.method?'':'?ref='+encodeURIComponent(env.WIKI_GITHUB_BRANCH||'main')),{...options,headers:{Authorization:'Bearer '+env.WIKI_GITHUB_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'Mystical-Wiki-Editor','Content-Type':'application/json'}});
 if(!response.ok)throw Error(response.status===409?'The page changed. Reopen it before submitting again.':'GitHub publishing is unavailable ('+response.status+'). The edit remains queued.');
 return response.json();
}
export async function publishWikiEdit(context,edit,user){
 wikiPath(edit.path);
 const file=await github(context.env,edit.path);
 if(file.type!=='file'||!file.sha||!file.content)throw Error('An existing HTML page is required.');
 const html=new TextDecoder().decode(Uint8Array.from(atob(file.content.replace(/\s/g,'')),c=>c.charCodeAt(0)));
 if(await digest(html)!==edit.base_hash)throw Error('This page changed after this edit was started. Reopen it and merge the changes before publishing.');
 const updated=replaceWiki(html,edit.source),bytes=new TextEncoder().encode(updated);
 let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);
 const result=await github(context.env,edit.path,{method:'PUT',body:JSON.stringify({message:'Update wiki article: '+edit.path+' (review '+edit.id+')',content:btoa(binary),sha:file.sha,branch:context.env.WIKI_GITHUB_BRANCH||'main'})});
 await context.env.DB.prepare("UPDATE wiki_edits SET status='published',reviewer=?,commit_sha=?,published_at=? WHERE id=?").bind(user.username,result.commit.sha,Date.now(),edit.id).run();
 return result.commit.sha;
}
