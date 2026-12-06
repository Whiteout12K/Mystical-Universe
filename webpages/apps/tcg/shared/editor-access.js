export function canEditCards({account=null,hostname='',online=true}={}){
 return account?.username==='Avery'||['localhost','127.0.0.1','[::1]','::1'].includes(hostname)||online===false||!!account&&account.authenticated===true&&account.connected===false;
}
let pending;
export function editorAccess({refresh=false}={}){
 if(refresh)pending=null;
 return pending??=(async()=>{const context={hostname:location.hostname,online:navigator.onLine};if(canEditCards(context))return true;try{const {loadPlayerSession}=await import('../../../../assets/js/player-data.js');return canEditCards({...context,account:await loadPlayerSession()});}catch{return false;}})();
}
export async function updateEditorLinks(root=document){const allowed=await editorAccess();for(const link of root.querySelectorAll('[data-tcg-editor-link],[data-tcg-editor-only]')){link.hidden=!allowed;link.setAttribute('aria-hidden',String(!allowed));}return allowed;}
