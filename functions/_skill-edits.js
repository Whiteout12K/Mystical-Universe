import {normalizeValueDocument} from '../assets/js/dynamic-values.js';
import {equipmentEditors,validateEquipment,serializeEquipment} from '../assets/js/equipment-editor-model.js';
import {validateEffects,serializeEffects} from '../assets/js/effect-editor-model.js';
import {ensureReviewRetention} from './_review-retention.js';
import {currentPlayerUser,digest} from './_player-session.js';
import {github} from './_wiki-edits.js';
import {parseDocument,serializeDocument} from '../assets/js/skill-editor-model.js';
export function skillPath(value){
 if(value==='/images/mlg-assets/data-effects.json'||Object.values(equipmentEditors).some(config=>value==='/images/mlg-assets/'+config.file))return value;
 const match=String(value||'').match(/^\/images\/mlg-assets\/Characters\/(C\d+)\/(c\d+[a-z]?)\.json$/);
 if(!match||match[1].toLowerCase()!==match[2].match(/^c\d+/)?.[0])throw Error('Choose an existing character skill file.');
 return value;
}
export function safeSkillSource(source,path=''){
 if(typeof source!=='string'||new TextEncoder().encode(source).length>200000)throw Error('Skill documents must be at most 200 KB.');
 const data=normalizeValueDocument(parseDocument(source),{catalog:path.startsWith('/images/mlg-assets/data-')});
 function check(value){
  if(typeof value==='string'){
   if(/<[a-z!/]/i.test(value.replace(/<[^>]+>/g,'')))throw Error('Incomplete HTML tag in skill text.');
   for(const tag of value.matchAll(/<([^>]+)>/g)){
    if(!/^\/?(?:b|strong|i|em|u|s|small|sup|sub|span|br|p|div|ul|ol|li)(?:\s+(?:class|style|data-dmg)=(?:"[^"]*"|'[^']*'))*\s*\/?$/i.test(tag[1])||/url\s*\(|expression\s*\(|javascript:|@import|\\/i.test(tag[1]))throw Error('Skill text contains unsupported HTML. Use the editor formatting controls.');
   }
  }else if(value&&typeof value==='object')for(const child of Object.values(value))check(child);
 }
 check(data);const equipmentKind=Object.keys(equipmentEditors).find(kind=>path==='/images/mlg-assets/'+equipmentEditors[kind].file);if(equipmentKind)return serializeEquipment(validateEquipment(data,equipmentKind),equipmentKind,source);return path==='/images/mlg-assets/data-effects.json'?serializeEffects(validateEffects(data),source):serializeDocument(data);
}
export async function skillReviewer(context){const user=await currentPlayerUser(context.request,context.env);return user?.username==='Avery'?user:null;}
export async function ensureSkillEdits(env){
 await env.DB.prepare(`CREATE TABLE IF NOT EXISTS skill_edits (id TEXT PRIMARY KEY,path TEXT NOT NULL,source TEXT NOT NULL,base_source TEXT NOT NULL,base_hash TEXT NOT NULL,author TEXT NOT NULL,client_hash TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',created_at INTEGER NOT NULL,reviewer TEXT,commit_sha TEXT)`).run();
 const columns=await env.DB.prepare('PRAGMA table_info(skill_edits)').all();
 if(!columns.results.some(column=>column.name==='base_source')){try{await env.DB.prepare('ALTER TABLE skill_edits ADD COLUMN base_source TEXT').run();}catch(error){if(!String(error.message).includes('duplicate column'))throw error;}}
 await env.DB.prepare('CREATE INDEX IF NOT EXISTS skill_edits_client_time ON skill_edits(client_hash,created_at)').run();
 await env.DB.prepare('CREATE INDEX IF NOT EXISTS skill_edits_created ON skill_edits(created_at)').run();
 await ensureReviewRetention(env.DB,'skill_edits');
}
export async function skillHash(source){return digest(JSON.stringify(parseDocument(source)));}
export async function readSkillSource(context,path,live=false){
 skillPath(path);
 if(live&&context.env.WIKI_GITHUB_TOKEN){
  const file=await github(context.env,path);
  if(file.type!=='file'||!file.sha||!file.content)throw Error('Only existing skill files can be edited.');
  return new TextDecoder().decode(Uint8Array.from(atob(file.content.replace(/\s/g,'')),c=>c.charCodeAt(0)));
 }
 let url=new URL(path,context.request.url),asset;
 for(let hop=0;hop<4;hop++){
  asset=await context.env.ASSETS.fetch(url);
  if(![301,302,307,308].includes(asset.status))break;
  const next=new URL(asset.headers.get('Location'),url);
  if(next.origin!==new URL(context.request.url).origin)throw Error('Invalid skill redirect.');
  url=next;
 }
 if(!asset.ok)throw Error('Only existing skill files can be edited.');
 return asset.text();
}
export async function publishSkillEdit(context,edit,user){
 if(user?.username!=='Avery')throw Error('Only Avery can publish skill changes.');
 skillPath(edit.path);const source=safeSkillSource(edit.source,edit.path),file=await github(context.env,edit.path);
 if(file.type!=='file'||!file.sha||!file.content)throw Error('Only existing character files can be edited.');
 const original=new TextDecoder().decode(Uint8Array.from(atob(file.content.replace(/\s/g,'')),c=>c.charCodeAt(0)));
 if(await skillHash(original)!==edit.base_hash)throw Error('This character changed. Reload and merge your changes before submitting again.');
 let binary='';for(const byte of new TextEncoder().encode(source))binary+=String.fromCharCode(byte);
 const result=await github(context.env,edit.path,{method:'PUT',body:JSON.stringify({message:'Update character skills: '+edit.path+' (review '+edit.id+')',content:btoa(binary),sha:file.sha,branch:context.env.WIKI_GITHUB_BRANCH||'main'})});
 await context.env.DB.prepare("UPDATE skill_edits SET status='published',reviewer=?,commit_sha=?,published_at=? WHERE id=?").bind(user.username,result.commit.sha,Date.now(),edit.id).run();return result.commit.sha;
}
