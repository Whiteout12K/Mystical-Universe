export const lobbyPath='/webpages/apps/tcg/#play';
export function safeLobbyURL(value,origin){try{const url=new URL(value,origin);return url.origin===origin&&url.pathname==='/webpages/apps/tcg/'?url.href:new URL(lobbyPath,origin).href;}catch{return new URL(lobbyPath,origin).href;}}
export function listenForDuelReturn(token,onReturn,Channel=globalThis.BroadcastChannel){
 if(!Channel)return null;try{const channel=new Channel('tcg-return-'+token);channel.onmessage=event=>{if(event.data==='return'){channel.close();onReturn();}};return channel;}catch{return null;}
}
export function returnFromDuel({token,returnTo,host=window,Channel=globalThis.BroadcastChannel}){
 const url=safeLobbyURL(returnTo,host.location.origin);
 if(token&&Channel)try{const channel=new Channel('tcg-return-'+token);channel.postMessage('return');channel.close();}catch{/* Closing the duel still works when cross-tab messaging is unavailable. */}
 host.close();host.setTimeout(()=>{host.location.replace(url);},120);
}
