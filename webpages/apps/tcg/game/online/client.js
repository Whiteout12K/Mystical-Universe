import {onlineLimits,normalizeRoomCode,supportedRoomCode} from './protocol.js';
export async function roomAPI(path,{method='GET',body}={}){
 const response=await fetch('/api/tcg/'+path,{method,credentials:'same-origin',cache:'no-store',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000)});
 let data;try{data=await response.json();}catch{throw Error('The room service did not respond. Try again.');}if(!response.ok)throw Error(data.error||'Unable to open this room.');return data;
}
export function readGuestPreferences(){try{const value=document.cookie.split(';').map(s=>s.trim()).find(s=>s.startsWith('ml_tcg_prefs='))?.slice(13);return value?JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(value))))):{};}catch{return{};}}
export function writeGuestPreferences(value){try{const encoded=encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify(value)))));if(encoded.length>3500)throw Error('Deck preference is too large for a cookie.');document.cookie='ml_tcg_prefs='+encoded+'; Path=/; SameSite=Lax; Max-Age=2592000'+(location.protocol==='https:'?'; Secure':'');return true;}catch{return false;}}
export function rememberRoom(code){document.cookie='ml_tcg_room='+code+'; Path=/; SameSite=Lax; Max-Age=2592000'+(location.protocol==='https:'?'; Secure':'');}
export function rememberedRoom(){const value=document.cookie.split(';').map(s=>s.trim()).find(s=>s.startsWith('ml_tcg_room='))?.slice(12);return supportedRoomCode(value)?value:'';}
export class OnlineClient{
 constructor(code,{onState=()=>{},onStatus=()=>{},onError=()=>{}}={}){this.code=normalizeRoomCode(code);this.onState=onState;this.onStatus=onStatus;this.onError=onError;this.room=null;this.pending=new Map();this.busy=false;this.closed=false;this.attempt=0;this.heartbeat=0;this.timer=0;this.socket=null;this.reconnect=()=>{if(!this.closed&&(!this.socket||this.socket.readyState>1))this.connect();};window.addEventListener('online',this.reconnect);document.addEventListener('visibilitychange',this.reconnect);this.pagehide=()=>this.close();window.addEventListener('pagehide',this.pagehide);}
 async start(){await roomAPI('session');await roomAPI('rooms/'+this.code+'/join',{method:'POST',body:{}});this.connect();}
 connect(){
  if(this.closed||this.socket?.readyState===0||this.socket?.readyState===1)return;clearTimeout(this.timer);this.onStatus('Connecting…');
  const url=new URL('/api/tcg/rooms/'+this.code+'/socket',location.href);url.protocol=location.protocol==='https:'?'wss:':'ws:';
  const socket=new WebSocket(url);this.socket=socket;
  socket.onopen=()=>{if(this.closed){socket.close();return;}this.attempt=0;this.onStatus('Connected');clearInterval(this.heartbeat);socket.send('ping');this.heartbeat=setInterval(()=>{if(socket.readyState===1)socket.send('ping');},onlineLimits.heartbeatMs);for(const request of this.pending.values())if(request.packet.type==='command')socket.send(JSON.stringify(request.packet));};
  socket.onmessage=event=>{if(event.data==='pong')return;let data;try{data=JSON.parse(event.data);}catch{return;}
   if(data.type==='state'){this.room=data.room;this.onState(data.room);return;}
   const request=this.pending.get(data.id);if(request){clearTimeout(request.timeout);this.pending.delete(data.id);if(request.packet.type==='command')this.busy=false;data.type==='error'?request.reject(Error(data.error)):request.resolve(data.forecast||data);this.onStatus('Connected');}else if(data.type==='error')this.onError(Error(data.error));
  };
  socket.onclose=event=>{clearInterval(this.heartbeat);this.socket=null;if(this.closed)return;if(event.code===4001){this.closed=true;this.onStatus('Opened in another tab');for(const r of this.pending.values())r.reject(Error('This room is open in another tab.'));this.pending.clear();this.busy=false;return;}this.onStatus(navigator.onLine?'Reconnecting…':'Offline · Reconnecting when available');this.timer=setTimeout(()=>this.connect(),Math.min(15000,1000*2**Math.min(this.attempt++,4)));};
  socket.onerror=()=>this.onStatus('Connection interrupted · Reconnecting…');
 }
 request(type,action,revision=this.room?.revision){
  if(!this.room||this.socket?.readyState!==1)return Promise.reject(Error('Wait for the room to reconnect.'));
  if(type==='command'&&this.busy)return Promise.reject(Error('Your previous action is still being confirmed.'));
  const packet={type,id:crypto.randomUUID(),revision,action};if(type==='command')this.busy=true;
  return new Promise((resolve,reject)=>{
   const clear=()=>{this.pending.delete(packet.id);if(type==='command')this.busy=false;};
   const timeout=setTimeout(()=>{clear();this.onStatus('Confirmation timed out · Check the latest board');reject(Error('Confirmation timed out. Reconnect to check the latest board before trying again.'));},20000);
   this.pending.set(packet.id,{packet,resolve,reject,timeout});
   try{this.socket.send(JSON.stringify(packet));}catch(error){clearTimeout(timeout);clear();reject(error);}
  });
 }
 command(action,revision){return this.request('command',action,revision);}
 preview(uid,attackId,targetCount,options={},revision){return this.request('preview',{uid,attackId,targetCount,...options},revision);}
 async frames(){return(await roomAPI('rooms/'+this.code+'/replay')).frames;}
 async log(){return(await roomAPI('rooms/'+this.code+'/log')).entries;}
 close(){this.closed=true;clearTimeout(this.timer);clearInterval(this.heartbeat);window.removeEventListener('online',this.reconnect);document.removeEventListener('visibilitychange',this.reconnect);window.removeEventListener('pagehide',this.pagehide);this.socket?.close(1000,'Leaving the room');for(const r of this.pending.values()){clearTimeout(r.timeout);r.reject(Error('Room connection closed.'));}this.pending.clear();this.busy=false;}
}
