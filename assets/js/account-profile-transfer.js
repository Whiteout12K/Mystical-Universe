import {el} from './site-enhancements/core.js';
import {loadPlayerSession,readCloudSave} from './player-data.js';
import {isLocalHost} from '../../data/profile-presets.mjs';
export const PUBLIC_ACCOUNT_ORIGIN='https://mysticallegends.org';
export function validTransfer(payload){
 try{
 const preferences=payload?.preferences;
 if(preferences!==undefined&&(!preferences||typeof preferences!=='object'||Array.isArray(preferences)||Object.keys(preferences).some(key=>!['wiki_theme','avatar','background'].includes(key))||!['cookie','light','dark'].includes(preferences.wiki_theme)||![preferences.avatar,preferences.background].every(value=>Number.isInteger(value)&&value>0)))return false;
 return Boolean(payload?.username==='Avery'&&payload.data&&typeof payload.data==='object'&&!Array.isArray(payload.data)&&new TextEncoder().encode(JSON.stringify(payload.data)).length<=1024*1024);
 }catch{return false;}
}
export function matchesTransfer(event,source,origin,nonce){return event.source===source&&event.origin===origin&&event.data?.nonce===nonce;}
export function publishLocalAvery(account,preferences,status){
 const store=globalThis.PlayerStore,active=store.localAccount();
 if(!store.isLocal()||account.username!=='Avery'||active?.username!=='Avery'||active.id!==account.id)throw Error('Open the local Avery profile first.');
 const payload={username:'Avery',data:structuredClone(store.record(active)?.data||{}),preferences:{wiki_theme:preferences.wiki_theme,avatar:preferences.avatar,background:preferences.background}};
 if(!validTransfer(payload))throw Error('The local Avery profile is invalid or too large.');
 const nonce=crypto.randomUUID(),url=PUBLIC_ACCOUNT_ORIGIN+'/webpages/account.html?local-profile-transfer='+nonce+'&source='+encodeURIComponent(location.origin);
 const popup=window.open(url,'ml-profile-transfer-'+nonce);if(!popup)throw Error('Allow the account popup to update public Avery.');
 let finished=false;
 const receive=event=>{
  if(!matchesTransfer(event,popup,PUBLIC_ACCOUNT_ORIGIN,nonce)||finished)return;
  if(event.data.type==='ml-profile-transfer-ready')popup.postMessage({type:'ml-profile-transfer-data',nonce,...payload},PUBLIC_ACCOUNT_ORIGIN);
  if(event.data.type==='ml-profile-transfer-complete'){finished=true;window.removeEventListener('message',receive);clearTimeout(timeout);status('Public Avery profile updated.');}
 };
 window.addEventListener('message',receive);
 const timeout=setTimeout(()=>{window.removeEventListener('message',receive);if(!finished)status('Transfer expired. Click Update Public Avery Profile to try again.');},10*60*1000);
 status('In the public-site window, sign in as Avery and confirm the update.');
}
export async function installProfileTransferReceiver(){
 const params=new URLSearchParams(location.search),nonce=params.get('local-profile-transfer');if(!nonce||!window.opener||location.origin!==PUBLIC_ACCOUNT_ORIGIN)return;
 let source;try{const parsed=new URL(params.get('source'));if(!['http:','https:'].includes(parsed.protocol)||!isLocalHost(parsed.hostname))return;source=parsed.origin;}catch{return;}
 if(!/^[a-f0-9-]{36}$/.test(nonce))return;
 const section=el('section',{class:'account-fieldset account-transfer'}),heading=el('h2',{},'Update Public Avery Profile'),message=el('p',{role:'status','aria-live':'polite'},'Sign in as Avery to receive the localhost profile.'),button=el('button',{type:'button',disabled:''},'Replace Public Avery Profile');
 section.append(heading,el('p',{class:'account-help'},'Replaces Avery’s public game progress with the localhost copy. Other profiles are not changed.'),message,button);document.querySelector('.account-main').prepend(section);
 const player=await loadPlayerSession();if(!player?.connected||player.username!=='Avery')return;
 let pending,busy=false;
 const receive=event=>{
  if(!matchesTransfer(event,window.opener,source,nonce)||event.data.type!=='ml-profile-transfer-data'||busy||!validTransfer(event.data))return;
  pending=structuredClone(event.data);button.disabled=false;message.textContent='Local Avery profile received. Confirm below to replace the public save.';
 };
 window.addEventListener('message',receive);window.opener.postMessage({type:'ml-profile-transfer-ready',nonce},source);
 button.onclick=async()=>{
  if(!pending||busy)return;
  if(!confirm('Replace the public Avery profile with this localhost data? This replaces Avery’s current public game progress.'))return;
  busy=true;button.disabled=true;message.textContent='Updating public Avery…';
  try{
   const snapshot=await readCloudSave();if(!snapshot?.authenticated||snapshot.username!=='Avery'||snapshot.userId!==player.userId)throw Error('Sign in as Avery again before updating.');
   const response=await fetch('/api/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId:snapshot.userId,revision:snapshot.revision,data:pending.data})});
   const result=await response.json();if(!response.ok)throw Error(result.error||'The public update failed.');
   const appearance=await fetch('/api/account',{method:'POST',headers:{'Content-Type':'application/json','X-Player-Account':String(snapshot.userId)},body:JSON.stringify(pending.preferences)});
   const store=globalThis.PlayerStore,active=store.localAccount();if(active?.username==='Avery')store.acceptRestore({...snapshot,data:pending.data,revision:result.revision},store.record(active),active);
   message.textContent=appearance.ok?'Public Avery profile updated. Reload to view it.':'Game progress updated. Appearance could not sync; save appearance settings separately.';
   window.opener.postMessage({type:'ml-profile-transfer-complete',nonce},source);pending=null;window.removeEventListener('message',receive);
  }catch(error){message.textContent=error.message;button.disabled=false;}finally{busy=false;}
 };
}
