// The website's game requires an account. Other JScratch projects remain opt-in.
(() => {
 let overlay;
 function show(){
  if(overlay)return;
  overlay=document.createElement('section');overlay.id='player-signin';
  overlay.style.cssText='position:fixed;inset:0;z-index:10000;display:grid;place-content:center;text-align:center;padding:24px;background:#12131a;color:#e8dfcc;font:18px/1.6 Georgia,serif';
  const title=document.createElement('h1');title.textContent='Mystical Legends';
  const text=document.createElement('p');text.textContent='Sign in to play and save your progress.';
  const link=document.createElement('a');link.href='/webpages/account.html';link.textContent='Open Account';link.style.color='#e4c985';
  overlay.append(title,text,link);document.body.append(overlay);
 }
 window.MLGamePlayerGate=async()=>{
  if(!PlayerStore.isSignedOut()){
   try{
    const response=await fetch('/api/save',{cache:'no-store',signal:AbortSignal.timeout(2500)});
    if(response.ok)PlayerStore.activateCloud(await response.json());
   }catch{}
  }
  if(!PlayerStore.localAccount()){show();return false;}
  overlay?.remove();overlay=null;return true;
 };
 const check=()=>{if(!PlayerStore.localAccount()){window.MLGame?.stop();show();}};
 window.addEventListener('storage',check);window.addEventListener('focus',check);
})();
