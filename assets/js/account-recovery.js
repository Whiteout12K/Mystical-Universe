import {recoverPlayer} from './player-data.js';
import {passwordError,emailError} from '../../data/player-registration.mjs';
import {registrationTurnstile} from './registration-turnstile.js';
const form=document.getElementById('recovery-form'),button=document.getElementById('recovery-submit'),message=document.getElementById('message');
let verified=false,busy=false,challenge;
form.onsubmit=async event=>{
 event.preventDefault();if(!verified||busy)return;
 const username=document.getElementById('username').value,email=document.getElementById('email').value,password=document.getElementById('password').value;
 const error=emailError(email)||passwordError(password)||(password!==document.getElementById('confirm').value?'Passwords do not match.':'');
 if(error){message.textContent=error;return;}
 busy=true;button.disabled=true;message.textContent='Updating password…';
 try{
  const result=await recoverPlayer(username,email,password,challenge.token());
  form.reset();form.hidden=true;
  message.textContent=result.connected?'Password updated. Sign in with your new password.':'Password updated for this browser’s offline profile only. The server password is unchanged.';
 }catch(error){challenge.reset();message.textContent=error.message;}
 finally{busy=false;button.disabled=!verified;}
};
try{challenge=await registrationTurnstile(document.getElementById('challenge'),(ready,text)=>{verified=ready;button.disabled=busy||!ready;if(!busy)message.textContent=text;},'password_reset');}
catch(error){message.textContent=error.message;}
