import {el} from './site-enhancements/core.js';
import {passwordError,emailError} from '../../data/player-registration.mjs';
const store=globalThis.PlayerStore;
export function accountSecurity(account){
 const section=el('section',{class:'account-fieldset account-security'}),form=el('form',{class:'account-preferences'}),email=el('input',{type:'email',autocomplete:'email',required:'',maxlength:'254'}),current=el('input',{type:'password',autocomplete:'current-password',required:'',maxlength:'128'}),next=el('input',{type:'password',autocomplete:'new-password',maxlength:'128',placeholder:'Leave blank to keep your password'}),confirm=el('input',{type:'password',autocomplete:'new-password',maxlength:'128'}),button=el('button',{type:'submit',class:'account-primary-action'},'Save Account Details'),status=el('p',{role:'status'});
 email.value=store.localAccount()?.email||'';
 section.append(el('h2',{},'Account Details'),el('p',{class:'account-help'},'Keep your email private: it is used with your username to reset your password. New passwords need at least 8 characters and 1 number.'));
 for(const [title,input]of [['Email',email],['Current password',current],['New password',next],['Confirm new password',confirm]]){const label=el('label',{},title);label.append(input);form.append(label);}
 form.append(button,status);section.append(form);
 form.onsubmit=async event=>{
  event.preventDefault();const error=emailError(email.value)||(next.value?passwordError(next.value):'')||(next.value!==confirm.value?'New passwords do not match.':'');
  if(error){status.textContent=error;return;}
  const selected=store.localAccount();if(selected?.id!==account.id||selected?.mode!==account.mode){status.textContent='The selected account changed. Reload Account.';return;}
  button.disabled=true;
  try{
   if(account.connected){
    const response=await fetch('/api/account-security',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:email.value,password:current.value,new_password:next.value})});
    const result=await response.json();if(!response.ok)throw Error(result.error||'Account details could not save.');
    if(result.username!==account.username)throw Error('The selected account changed. Reload Account.');
   }else await store.verifyOfflineCredentials(account.username,current.value);
   await store.rememberCredentials(account.username,next.value||current.value,email.value);
   current.value='';next.value='';confirm.value='';status.textContent=account.connected?'Account details saved.':'Account details saved in this browser only.';
  }catch(error){status.textContent=error.message;}finally{button.disabled=false;}
 };
 return section;
}
