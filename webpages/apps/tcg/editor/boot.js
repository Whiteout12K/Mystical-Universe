import {editorAccess} from '../shared/editor-access.js';
if(await editorAccess()){
 document.body.removeAttribute('data-editor-locked');await import('./app.js');
}else{
 const main=document.createElement('main');main.className='editor-access-message';const title=document.createElement('h1'),text=document.createElement('p'),back=document.createElement('a');title.textContent='Card Editor';text.textContent='Card editing is available to Avery’s account and in offline mode.';back.href='/webpages/apps/tcg/';back.textContent='Back to Mystical Legends Card Game';main.append(title,text,back);document.body.replaceChildren(main);
}

async function checkAccess(){if(!await editorAccess({refresh:true})){document.body.setAttribute('data-editor-locked','');if(!document.querySelector('.editor-access-message')){const message=document.createElement('p');message.className='editor-access-message';message.textContent='Card editing is available to Avery’s account and in offline mode. Your browser draft is preserved.';document.body.append(message);}}}
window.addEventListener('online',checkAccess);window.addEventListener('storage',checkAccess);
