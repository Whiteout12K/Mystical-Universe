import {ensureReviewRetention} from './_review-retention.js';
import {digest} from './_player-session.js';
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
export const isWikiReviewer=user=>['Avery','Admin'].includes(user?.username);
export async function existingWikiPath(context,value){
 const path=wikiPath(value),response=await context.env.ASSETS.fetch(new URL('/wiki/article-index.json',context.request.url));
 if(!response.ok)throw Error('Wiki article index is unavailable.');
 const {pages}=await response.json();
 if(!Array.isArray(pages)||!pages.some(page=>page.path===path||page.path+'.html'===path))throw Error('Choose an existing indexed wiki article.');
 return path;
}
const decodeGitHub=content=>new TextDecoder().decode(Uint8Array.from(atob(content.replace(/\s/g,'')),c=>c.charCodeAt(0)));
export async function readWikiArticle(context,path,live=false){
 await existingWikiPath(context,path);let html;
 if(live&&context.env.WIKI_GITHUB_TOKEN){const file=await github(context.env,path);if(file.type!=='file'||!file.sha||!file.content)throw Error('Only existing wiki pages can be edited.');html=decodeGitHub(file.content);}
 else{let url=new URL(path,context.request.url),asset;for(let hop=0;hop<4;hop++){asset=await context.env.ASSETS.fetch(url);if(![301,302,307,308].includes(asset.status))break;const next=new URL(asset.headers.get('Location'),url);if(next.origin!==new URL(context.request.url).origin)throw Error('Invalid wiki redirect.');url=next;}if(!asset.ok)throw Error('Only existing wiki pages can be edited.');html=await asset.text();}
 const source=wikiBlock.exec(html)?.[1];if(source==null)throw Error('This page is not an editable wiki article.');return {html,source,baseHash:await digest(source)};
}
export async function ensureWikiEdits(env){
 await env.DB.prepare(`CREATE TABLE IF NOT EXISTS wiki_edits (id TEXT PRIMARY KEY,path TEXT NOT NULL,source TEXT NOT NULL,base_source TEXT,base_hash TEXT NOT NULL,author TEXT NOT NULL,client_hash TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',created_at INTEGER NOT NULL,reviewer TEXT,commit_sha TEXT)`).run();
 const columns=await env.DB.prepare('PRAGMA table_info(wiki_edits)').all();
 if(!columns.results.some(column=>column.name==='base_source')){
  try{await env.DB.prepare('ALTER TABLE wiki_edits ADD COLUMN base_source TEXT').run();}
  catch(error){if(!String(error.message).includes('duplicate column'))throw error;}
 }
 await ensureReviewRetention(env.DB,'wiki_edits');
 await env.DB.prepare('CREATE INDEX IF NOT EXISTS wiki_edits_status_time ON wiki_edits(status,created_at,id)').run();
 await env.DB.prepare('CREATE INDEX IF NOT EXISTS wiki_edits_author_time ON wiki_edits(author,created_at)').run();
 await env.DB.prepare('CREATE INDEX IF NOT EXISTS wiki_edits_path_author ON wiki_edits(path,author,status)').run();
 await env.DB.prepare("UPDATE wiki_edits SET status='pending',published_at=NULL WHERE status='publishing' AND published_at<?").bind(Date.now()-600000).run();
}
export async function github(env,path,options={}){
 if(!env.WIKI_GITHUB_TOKEN)throw Error('Publishing needs the WIKI_GITHUB_TOKEN server secret. The edit remains in the queue.');
 const repo=env.WIKI_GITHUB_REPOSITORY||'Whiteout12K/Mystical-Universe';
 const response=await fetch('https://api.github.com/repos/'+repo+'/contents/'+path.replace(/^\//,'')+(options.method?'':'?ref='+encodeURIComponent(env.WIKI_GITHUB_BRANCH||'main')),{...options,headers:{Authorization:'Bearer '+env.WIKI_GITHUB_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'Mystical-Wiki-Editor','Content-Type':'application/json'}});
 if(!response.ok)throw Error(response.status===409?'The page changed. Reopen it before submitting again.':'GitHub publishing is unavailable ('+response.status+'). The edit remains queued.');
 return response.json();
}
export async function publishWikiEdit(context,edit,user){
 if(!isWikiReviewer(user))throw Error('Reviewer sign-in required.');
 await existingWikiPath(context,edit.path);
 const file=await github(context.env,edit.path);
 if(file.type!=='file'||!file.sha||!file.content)throw Error('An existing HTML page is required.');
 const html=decodeGitHub(file.content),current=wikiBlock.exec(html)?.[1];
 if(current==null)throw Error('This page is no longer an editable wiki article.');
 const updated=replaceWiki(html,edit.source),currentHash=await digest(current);
 if(current===edit.source){await context.env.DB.prepare("UPDATE wiki_edits SET status='published',reviewer=?,published_at=?,source=? WHERE id=? AND status='publishing'").bind(user.username,Date.now(),edit.source,edit.id).run();return null;}
 if(currentHash!==edit.base_hash&&current!==edit.base_source&&await digest(html)!==edit.base_hash)throw Error('This page changed. Review its latest source and merge before publishing.');
 const bytes=new TextEncoder().encode(updated);
 let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);
 const result=await github(context.env,edit.path,{method:'PUT',body:JSON.stringify({message:'Update wiki article: '+edit.path+' (review '+edit.id+')',content:btoa(binary),sha:file.sha,branch:context.env.WIKI_GITHUB_BRANCH||'main'})});
 await context.env.DB.prepare("UPDATE wiki_edits SET status='published',reviewer=?,commit_sha=?,published_at=?,source=?,base_source=?,base_hash=? WHERE id=? AND status='publishing'").bind(user.username,result.commit.sha,Date.now(),edit.source,current,currentHash,edit.id).run();
 return result.commit.sha;
}
