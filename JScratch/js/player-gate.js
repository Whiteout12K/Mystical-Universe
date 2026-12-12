// Before the website's game starts, signed-out players see a warning page. They can
// create an account or sign in to save progress, or keep playing as a guest. Guests
// start from the same data a new account gets (js/data.js) and nothing is saved.
// Other JScratch projects remain opt-in.
(() => {
 let overlay,choice=null;
 const button=(label,primary)=>{
  const b=document.createElement(primary?'a':'button');b.textContent=label;
  b.style.cssText='display:inline-block;min-width:200px;margin:6px;padding:11px 22px;border-radius:8px;font:600 17px/1.3 Georgia,serif;cursor:pointer;text-decoration:none;'+
   (primary?'background:#e4c985;color:#1c1712;border:1px solid #e4c985':'background:transparent;color:#e8dfcc;border:1px solid #e8dfcc66');
  return b;
 };
 // Resolves true when the player continues as a guest.
 function show(){
  if(choice)return choice;
  overlay?.remove();
  overlay=document.createElement('section');overlay.id='player-signin';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-labelledby','player-signin-title');
  overlay.style.cssText='position:fixed;inset:0;z-index:10000;display:grid;place-content:center;justify-items:center;text-align:center;padding:24px;background:#12131a;color:#e8dfcc;font:18px/1.6 Georgia,serif;overflow:auto';
  const title=document.createElement('h1');title.id='player-signin-title';title.textContent='Mystical Legends';title.style.margin='0 0 8px';
  const warning=document.createElement('p');warning.style.cssText='max-width:30em;margin:0 0 6px';
  warning.innerHTML='<strong style="color:#e4c985">You are not signed in.</strong> Create an account to save your progress.';
  const note=document.createElement('p');note.style.cssText='max-width:30em;margin:0 0 18px;font-size:15px;opacity:.8';
  note.textContent='You can still play as a guest. Guests start with a new player’s data, and nothing is saved when you leave or refresh.';
  const create=button('Create Account',true);create.href='/webpages/create-user.html';
  const signin=button('Sign In',true);signin.href='/webpages/account.html';signin.style.background='transparent';signin.style.color='#e4c985';
  const guest=button('Continue as Guest',false);guest.type='button';
  const row=document.createElement('div');row.style.cssText='display:flex;flex-wrap:wrap;justify-content:center';row.append(create,signin);
  overlay.append(title,warning,note,row,guest);document.body.append(overlay);
  choice=new Promise(resolve=>guest.addEventListener('click',()=>{
   window.MLGameGuest=true;overlay.remove();overlay=null;choice=null;resolve(true);
  },{once:true}));
  guest.focus();
  return choice;
 }
 window.MLGamePlayerGate=async()=>{
  if(!PlayerStore.isSignedOut()){
   try{
    const response=await fetch('/api/save',{cache:'no-store',signal:AbortSignal.timeout(2500)});
    if(response.ok)PlayerStore.activateCloud(await response.json());
   }catch{}
  }
  if(PlayerStore.localAccount()){window.MLGameGuest=false;overlay?.remove();overlay=null;choice=null;return true;}
  // A guest who already chose to continue is not asked again until the page reloads.
  if(window.MLGameGuest)return true;
  return show();
 };
 // Signing out in another tab stops a signed-in game; guests keep playing.
 const check=()=>{
  if(PlayerStore.localAccount()||window.MLGameGuest||!window.MLGame?.ENGINE.running)return;
  window.MLGame.stop();show().then(guest=>{if(guest)window.MLGame.start();});
 };
 window.addEventListener('storage',check);window.addEventListener('focus',check);
})();
