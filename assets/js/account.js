import {profileTools} from './account-profile-tools.js';
import {accountSecurity} from './account-security.js';
import {installProfileTransferReceiver} from './account-profile-transfer.js';
import {loadAccountPreferences,saveAccountPreferences} from './account-preferences.js';
import {el,link,json} from './site-enhancements/core.js';
import {playerBackups} from './account-backups.js';
import {loadPlayerSession,signInPlayer,signOutPlayer} from './player-data.js';
const host=document.getElementById('account-settings');
function signIn(){
 const form=el('form',{class:'account-signin'});form.append(el('h2',{},'Sign in to your account'),el('p',{},'Your profile choices and wiki theme will be saved to your account.'));
 const username=el('input',{id:'account-login-username',name:'username',autocomplete:'username',required:''}),password=el('input',{id:'account-login-password',name:'password',type:'password',autocomplete:'current-password',required:''}),button=el('button',{type:'submit'},'Sign in'),message=el('p',{role:'status'});
 const recovered=new URL(location.href).searchParams.get('recovered');
 if(recovered==='online')message.textContent='Password updated. Sign in with your new password.';
 if(recovered==='offline')message.textContent='Offline password updated for this browser only. The server password is unchanged.';
 form.append(el('label',{for:username.id},'Username'),username,el('label',{for:password.id},'Password'),password,button,message,link('New user?','/webpages/create-user.html'),link('Forgot?','/webpages/forgot.html'));form.onsubmit=async event=>{event.preventDefault();button.disabled=true;message.textContent='Signing in…';try{await signInPlayer(username.value,password.value);location.reload();}catch(error){message.textContent=error.message;button.disabled=false;}};host.replaceChildren(form);
}
async function start(){
 try{
 const account=await loadAccountPreferences();if(!account.authenticated){signIn();return;}
 const styles=await json('/images/mlg-assets/account-styles.json');let preferences={...account.preferences},editing=false;
 const form=el('form',{class:'account-preferences'}),preview=el('section',{class:'account-preview','aria-label':'Profile preview'}),avatar=el('img',{alt:'Selected profile image',width:'112',height:'112'}),heading=el('div');heading.append(el('h2',{},account.username),el('p',{class:'account-connection'},account.connected?'Synced account':'Saved on this device'),link('View game profile ↗','/webpages/apps/view.html?username='+encodeURIComponent(account.username)));const signOut=el('button',{type:'button',class:'account-action-link'},'Sign out');signOut.onclick=async()=>{await signOutPlayer();location.reload();};const profileActions=el('div',{class:'account-profile-actions'});profileActions.append(signOut);heading.append(profileActions);if(!account.connected){const retry=el('button',{type:'button',class:'account-action-link'},'Sign in again');retry.onclick=signIn;profileActions.append(retry);if(account.offlineRegistration)profileActions.append(link('Register online','/webpages/create-user.html?username='+encodeURIComponent(account.username)));}preview.append(avatar,heading);
 const submit=el('button',{type:'submit',class:'account-primary-action'},'Save changes'),message=el('p',{role:'status','aria-live':'polite'});
 const updatePreview=()=>{avatar.src=styles.avatar['img_'+preferences.avatar];const background=styles.background['img_'+preferences.background];preview.style.backgroundImage=background?`url("${background}")`:'';};
 const fieldset=(title,description)=>{const section=el('fieldset',{class:'account-fieldset'});section.append(el('legend',{},title),el('p',{class:'account-help'},description));form.append(section);return section;};
 const theme=fieldset('Wiki appearance','Choose how wiki pages appear while you’re signed in.');const themeOptions=el('div',{class:'account-theme-options'});
 for(const [value,title]of [['cookie','Use browser preference'],['light','Light'],['dark','Dark']]){const label=el('label',{class:'account-theme-option'}),radio=el('input',{type:'radio',name:'wiki_theme',value});radio.checked=preferences.wiki_theme===value;label.append(radio,document.createTextNode(title));themeOptions.append(label);}theme.append(themeOptions);
 function picker(group,title,description){const section=fieldset(title,description),options=el('div',{class:group==='avatar'?'account-avatar-options':'account-background-options'});for(const [key,path]of Object.entries(styles[group]).filter(([key])=>/^img_\d+$/.test(key))){const id=Number(key.slice(4)),label=el('label',{class:'account-style-option'}),radio=el('input',{type:'radio',name:group,value:String(id)});radio.checked=preferences[group]===id;const name=styles.labels?.[group]?.[key]||title+' '+id;radio.setAttribute('aria-label',name);label.append(radio);if(path)label.append(el('img',{src:path,alt:'',loading:'lazy',decoding:'async'}));else label.append(el('span',{class:'account-default-background','aria-hidden':'true'}));label.append(el('span',{},name));options.append(label);}section.append(options);}
 picker('avatar','Profile image','Shown in the navigation and on your game profile.');picker('background','Profile background','Choose the artwork behind your profile.');
 const bar=el('div',{class:'account-save-bar'});bar.append(submit,message);form.append(bar);host.replaceChildren(preview,form,accountSecurity(account),playerBackups(account),profileTools(account,{preferences:()=>preferences,refresh:async()=>{await loadAccountPreferences({refresh:true});await start();}}));updatePreview();
 form.addEventListener('change',()=>{editing=true;const data=new FormData(form);preferences={wiki_theme:data.get('wiki_theme'),avatar:Number(data.get('avatar')),background:Number(data.get('background'))};updatePreview();message.textContent='You have unsaved changes.';});
 form.addEventListener('submit',async event=>{event.preventDefault();submit.disabled=true;message.textContent='Saving…';try{const result=await saveAccountPreferences(preferences);preferences={...result.preferences};editing=false;message.textContent=result.pendingPreferences?'Account preferences saved in this browser.':'Account preferences saved.';}catch(error){message.textContent=error.message;}finally{submit.disabled=false;}});
 const reconnect=async()=>{
  if(!form.isConnected){window.removeEventListener('online',reconnect);window.removeEventListener('focus',reconnect);return;}
  if(editing||submit.disabled)return;
  try{
   const session=await loadPlayerSession();
   if(!form.isConnected||editing||submit.disabled||!session||session.connected===account.connected)return;
   await loadAccountPreferences({refresh:true});
   if(form.isConnected&&!editing)void start();
  }catch{}
 };
 window.addEventListener('online',reconnect);window.addEventListener('focus',reconnect);
 }catch(error){const message=el('p',{role:'status'},error.message||'Account settings could not load.'),retry=el('button',{type:'button'},'Try again');retry.onclick=async()=>{host.replaceChildren(el('p',{role:'status'},'Loading your account…'));try{await loadAccountPreferences({refresh:true});}catch{}start();};host.replaceChildren(message,retry);}
}
if(host){start();installProfileTransferReceiver().catch(console.error);}
