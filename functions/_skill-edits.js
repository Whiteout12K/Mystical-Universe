import {normalizeValueDocument} from '../assets/js/dynamic-values.js';
import {equipmentEditors,validateEquipment,serializeEquipment} from '../assets/js/equipment-editor-model.js';
import {validateEffects,serializeEffects} from '../assets/js/effect-editor-model.js';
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
 if(!context.env.WIKI_GITHUB_TOKEN)throw Object.assign(Error('Online saving requires the WIKI_GITHUB_TOKEN server secret. Your draft has not been published.'),{status:503});
 skillPath(edit.path);const source=safeSkillSource(edit.source,edit.path),file=await github(context.env,edit.path);
 if(file.type!=='file'||!file.sha||!file.content)throw Error('Only existing skill and Codex files can be edited.');
 const original=new TextDecoder().decode(Uint8Array.from(atob(file.content.replace(/\s/g,'')),c=>c.charCodeAt(0)));
 const baseHash=await skillHash(source),originalHash=await skillHash(original);
 if(originalHash===baseHash)return {commit:null,source:original,baseHash};
 if(originalHash!==edit.base_hash)throw Object.assign(Error('This file changed. Reload and merge your changes before saving again.'),{status:409});
 let binary='';for(const byte of new TextEncoder().encode(source))binary+=String.fromCharCode(byte);
 const result=await github(context.env,edit.path,{method:'PUT',body:JSON.stringify({message:(edit.path.startsWith('/images/mlg-assets/data-')?'Update game codex: ':'Update character skills: ')+edit.path,content:btoa(binary),sha:file.sha,branch:context.env.WIKI_GITHUB_BRANCH||'main'})});
 return {commit:result.commit.sha,source,baseHash};
}
