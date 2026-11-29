import {el,json} from './site-enhancements/core.js';
import {readCloudSave,signInPlayer,loadPlayerSession} from './player-data.js';
import {profilePreset,localOwner} from '../../data/profile-presets.mjs';
import {publishLocalAvery} from './account-profile-transfer.js';
const store=globalThis.PlayerStore;
function confirmation({title,description,username,password=false,destructive=false}){
 return new Promise(resolve=>{
  const dialog=el('dialog',{class:'account-confirmation'}),form=el('form'),heading=el('h2',{},title),info=el('p',{},description),name=el('input',{required:'',autocomplete:'off',placeholder:username,'aria-label':'Confirm username'}),secret=el('input',{type:'password',autocomplete:'current-password',required:'','aria-label':'Account password'}),message=el('p',{role:'status'}),buttons=el('div',{class:'account-backup-actions'}),cancel=el('button',{type:'button'},'Cancel'),apply=el('button',{type:'submit',class:destructive?'account-danger-action':''},title);
  form.append(heading,info,el('label',{},'Type '+username+' to confirm'),name);if(password)form.append(el('label',{},'Account password'),secret);buttons.append(cancel,apply);form.append(message,buttons);dialog.append(form);document.body.append(dialog);
  const close=value=>{dialog.close();dialog.remove();resolve(value);};cancel.onclick=()=>close(null);dialog.addEventListener('cancel',event=>{event.preventDefault();close(null);});form.onsubmit=event=>{event.preventDefault();if(name.value!==username){message.textContent='Enter the exact username.';return;}close({password:secret.value});};dialog.showModal();name.focus();
 });
}
export function profileTools(account,{preferences=account.preferences,refresh=()=>location.reload()}={}){
 const section=el('section',{class:'account-fieldset account-profile-tools'}),status=el('p',{role:'status','aria-live':'polite'}),notice=text=>{status.textContent=text;};
 let busy=false;
 const active=()=>{const selected=store.localAccount();if(selected?.username!==account.username||selected.id!==account.id||selected.mode!==account.mode)throw Error('The selected profile changed. Reopen Account.');return selected;};
 const run=async action=>{if(busy)return;busy=true;for(const button of section.querySelectorAll('button'))button.disabled=true;try{await action();}catch(error){notice(error.message);}finally{busy=false;for(const button of section.querySelectorAll('button'))button.disabled=false;}};
 if(localOwner(account.username,location.hostname)){
  section.append(el('h2',{},'Local Profile Tools'),el('p',{class:'account-help'},'Presets update this profile’s browser save and local database copy. Public data changes only when you publish it. Currencies and other progress are kept.'));
  const buttons=el('div',{class:'account-backup-actions'});
  for(const [mode,label,description]of [['starter','Starter Team','Replace character progress with Avery, Kaden, and Main Character unlocked and their preset equipment.'],['all','Unlock All Characters','Unlock every character, including alter forms. Avery, Kaden, and Main Character receive their preset equipment.'],['reset','Reset Characters','Lock all characters, reset their levels and skills, and return their equipped items to inventory.']]){
   const button=el('button',{type:'button'},label);buttons.append(button);
   button.onclick=()=>run(async()=>{
    active();const confirmed=await confirmation({title:label,description,username:account.username,password:!account.connected});if(!confirmed)return;
    const original=active(),before=store.record(original),roster=await json('/images/mlg-assets/data-character.json'),data=profilePreset(before?.data||{},mode,roster);
    let offlineOnly=false;
    if(!account.connected){
     await store.verifyOfflineCredentials(account.username,confirmed.password);
     try{await signInPlayer(account.username,confirmed.password,{requireD1:true});}catch(error){if(!/D1 is unavailable/.test(error.message))throw error;offlineOnly=true;}
    }
    if(offlineOnly){store.stage(original,data);notice('Browser profile updated. The local database is unavailable; apply this preset again after reconnecting to update its database copy.');return;}
    const session=await loadPlayerSession(),snapshot=await readCloudSave(),current=store.localAccount();
    if(!session?.connected||snapshot?.username!==account.username||current?.username!==account.username)throw Error('Sign in to the matching local database profile first.');
    const latest=store.record(current);if(current.id===original.id&&latest!==before&&JSON.stringify(latest?.data)!==JSON.stringify(before?.data))throw Error('This browser profile changed. Reload before applying a preset.');
    const response=await fetch('/api/profile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:account.username,data,revision:snapshot.revision})}),result=await response.json();if(!response.ok)throw Error(result.error||'The local database could not update.');
    if(!store.acceptRestore(result,latest,current)){notice('Local database updated. Newer browser edits were kept; reload before continuing.');return;}notice('Browser profile and local database updated.');await refresh();
   });
  }
  section.append(buttons);
  if(account.username==='Avery'){
   const publish=el('button',{type:'button',class:'account-publish-profile'},'Update Public Avery Profile');publish.onclick=()=>run(async()=>{active();publishLocalAvery(account,typeof preferences==='function'?preferences():preferences,notice);});section.append(publish,el('p',{class:'account-help'},'Opens the public website. Sign in as Avery there and confirm the replacement.'));
  }
 }
 const danger=el('div',{class:'account-danger-zone'}),remove=el('button',{type:'button',class:'account-danger-action'},'Delete Profile');danger.append(el('h2',{},'Delete Profile'),el('p',{class:'account-help'},account.connected?'Permanently delete this account and its saved progress from this server and browser.':'Remove this profile and its saved progress from this browser. Sign in online to delete an online account.'),remove);section.append(danger,status);
 remove.onclick=()=>run(async()=>{
  active();const confirmed=await confirmation({title:'Delete Profile',description:account.connected?'This permanently deletes '+account.username+' and its saved progress from this server and browser. This cannot be undone.':'This deletes '+account.username+' and its saved progress from this browser. This cannot be undone.',username:account.username,password:true,destructive:true});if(!confirmed)return;
  const selected=active();
  if(account.connected){const response=await fetch('/api/profile',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm_username:account.username,password:confirmed.password})}),result=await response.json();if(!response.ok)throw Error(result.error||'The profile could not be deleted.');}
  else await store.verifyOfflineCredentials(account.username,confirmed.password);
  store.removeProfile(selected);location.reload();
 });
 return section;
}
