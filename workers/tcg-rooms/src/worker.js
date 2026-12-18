import {DurableObject} from 'cloudflare:workers';
import {onlineLimits,protocolVersion,validRoomCode} from '../../../webpages/apps/tcg/game/online/protocol.js';
import {newRoom,setParticipant,participantSeat,applyRoomCommand,roomView,publicFrame,publicLog,previewFor} from './game-room.js';
import {bundledLibrary,roomLibraryRevision,useRoomLibrary,latestLibrary,validOrigin} from './card-library.js';

const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
function actorKeys(request){try{const keys=JSON.parse(request.headers.get('x-tcg-actor')||'[]');return Array.isArray(keys)&&keys.length<=2&&keys.every(k=>/^(guest:[a-f0-9]{64}|user:\d+)$/.test(k))?keys:[];}catch{return[];}}
async function boundedJSON(request){const reader=request.body?.getReader();if(!reader)return{};let bytes=0,chunks=[];while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>onlineLimits.maxBodyBytes){await reader.cancel();throw Error('Request is too large.');}chunks.push(value);}const buffer=new Uint8Array(bytes);let offset=0;for(const chunk of chunks){buffer.set(chunk,offset);offset+=chunk.length;}return JSON.parse(new TextDecoder().decode(buffer));}
export class MatchRoom extends DurableObject{
 constructor(ctx,env){
  super(ctx,env);this.sql=ctx.storage.sql;
  this.sql.exec('CREATE TABLE IF NOT EXISTS room(id INTEGER PRIMARY KEY, payload TEXT NOT NULL)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS frames(sequence INTEGER PRIMARY KEY, payload TEXT NOT NULL)');
  const row=this.sql.exec('SELECT payload FROM room WHERE id=1').toArray()[0];this.room=row?JSON.parse(row.payload):null;
  // The card library this match uses (taken from the website when the match starts) and the site to take it from.
  this.sql.exec('CREATE TABLE IF NOT EXISTS cards(id INTEGER PRIMARY KEY, payload TEXT NOT NULL)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  const cards=this.sql.exec('SELECT payload FROM cards WHERE id=1').toArray()[0];this.cards=cards?JSON.parse(cards.payload):null;
  this.origin=this.sql.exec("SELECT value FROM meta WHERE key='origin'").toArray()[0]?.value||'';
  ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping','pong'));
 }
 // Every engine call for this room uses this room's cards.
 prepare(){useRoomLibrary(this.cards);}
 rememberOrigin(request){const origin=request.headers.get('x-tcg-origin')||'';if(!this.origin&&validOrigin(origin)){this.origin=origin;this.sql.exec("INSERT INTO meta(key,value) VALUES('origin',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",origin);}}
 async refreshCards(){
  if(this.room?.game||!this.origin)return;
  const latest=await latestLibrary(this.origin,{requireFresh:true});
  if(this.room?.game)return;
  if(!latest)throw Error('The latest card library is unavailable. Try Ready again shortly.');
  this.cards=latest;
 }
 view(seat,connected){return {...roomView(this.room,seat,connected),...(this.room.game?{cardRevision:roomLibraryRevision(this.cards||bundledLibrary)}:{})};}
 sockets(){return this.ctx.getWebSockets().filter(ws=>ws.readyState===1);}
 connections(exclude=null){const connected=[false,false];for(const ws of this.sockets()){if(ws===exclude)continue;const seat=ws.deserializeAttachment()?.seat;if([0,1].includes(seat))connected[seat]=true;}return connected;}
 save(next,{frame=false}={}){
  this.ctx.storage.transactionSync(()=>{
   if(next.game&&!this.room?.game){
    this.cards||=bundledLibrary;
    this.sql.exec('INSERT INTO cards(id,payload) VALUES(1,?)',JSON.stringify(this.cards));
   }
   if(frame&&next.game){next.lastFrame++;const value=publicFrame(next.game);value.label=value.label.replace(/searches for .+? into hand/g,'searches the deck and adds a card to hand');this.sql.exec('INSERT INTO frames(sequence,payload) VALUES(?,?)',next.lastFrame,JSON.stringify(value));this.sql.exec('DELETE FROM frames WHERE sequence <= ?',Math.max(0,next.lastFrame-onlineLimits.maxFrames));}
   this.sql.exec('INSERT INTO room(id,payload) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload',JSON.stringify(next));
  });this.room=next;
 }
 async schedule(){
  if(!this.room)return;const now=Date.now(),deadline=this.room.status==='ended'?(this.room.endedAt||now)+onlineLimits.retentionMs:Math.min(this.room.expiresAt,this.room.bothAwayAt?this.room.bothAwayAt+onlineLimits.abandonMs:now+onlineLimits.watchdogMs);
  const current=await this.ctx.storage.getAlarm();if(!current||Math.abs(current-deadline)>5000)await this.ctx.storage.setAlarm(Math.max(now+1000,deadline));
 }
 push(){if(!this.room)return;this.prepare();const connected=this.connections();for(const ws of this.sockets())try{const seat=ws.deserializeAttachment()?.seat;ws.send(JSON.stringify({type:'state',room:this.view(seat,connected)}));}catch{try{ws.close(1011,'Reconnect to restore the room.');}catch{}}}
 async fetch(request){
  const keys=actorKeys(request);if(!keys.length)return json({error:'A website session is required.'},401);
  this.rememberOrigin(request);
  const path=new URL(request.url).pathname;
  try{
   if(path==='/create'&&request.method==='POST'){
    if(this.room)return json({error:'Room code is already used.'},409);const body=await boundedJSON(request);if(!validRoomCode(body.code))return json({error:'Invalid room code.'},400);
    this.save(newRoom(body.code,keys));await this.schedule();return json({code:body.code,seat:0},201);
   }
   if(!this.room)return json({error:'Room not found or expired. Check the code.'},404);
   if(path==='/join'&&request.method==='POST'){
    const result=setParticipant(this.room,keys);this.save(result.room);await this.schedule();this.push();return json({code:this.room.code,seat:result.seat});
   }
   const seat=participantSeat(this.room,keys);if(seat<0)return json({error:'Join this room before opening it.'},403);
   if(path==='/socket'&&request.headers.get('Upgrade')?.toLowerCase()==='websocket'){
    const pair=new WebSocketPair(),client=pair[0],server=pair[1];
    // One live socket per seat. A reload resumes the seat instead of creating a spectator.
    for(const ws of this.sockets())if(ws.deserializeAttachment()?.seat===seat)ws.close(4001,'Opened in another tab.');
    this.ctx.acceptWebSocket(server,['seat-'+seat]);server.serializeAttachment({seat,keys,connectedAt:Date.now(),windowAt:0,count:0});
    const next=structuredClone(this.room);next.bothAwayAt=null;this.save(next);await this.schedule();this.push();
    return new Response(null,{status:101,webSocket:client});
   }
   if(path==='/view'&&request.method==='GET'){this.prepare();return json(this.view(seat,this.connections()));}
   if(path==='/cards'&&request.method==='GET'&&this.room.game)return json({revision:roomLibraryRevision(this.cards||bundledLibrary),cards:this.cards||bundledLibrary});
   if(path==='/replay'&&request.method==='GET')return json({frames:this.sql.exec('SELECT payload FROM frames ORDER BY sequence').toArray().map(r=>JSON.parse(r.payload))});
   if(path==='/log'&&request.method==='GET')return json({entries:this.room.game?publicLog(this.room.game.log,seat):[]});
   return json({error:'Unknown room endpoint.'},404);
  }catch(error){return json({error:error.message||'Unable to open this room.'},400);}
 }
 async webSocketMessage(ws,message){
  let requestId=null;
  try{
   if(typeof message!=='string'||new TextEncoder().encode(message).length>onlineLimits.maxBodyBytes)throw Error('Invalid message size.');
   const data=JSON.parse(message);requestId=data.id||null;const attachment=ws.deserializeAttachment();if(!attachment||participantSeat(this.room,attachment.keys)!==attachment.seat)throw Error('This session no longer owns a seat.');
   const now=Date.now(),second=Math.floor(now/1000);if(attachment.windowAt!==second){attachment.windowAt=second;attachment.count=0;}if(++attachment.count>onlineLimits.maxCommandsPerSecond)throw Error('Please wait before sending another action.');ws.serializeAttachment(attachment);
   if(data.type==='command'&&this.room.status==='waiting'&&
      (data.action?.kind==='configure'||(data.action?.kind==='ready'&&data.action.ready)))await this.refreshCards();
   this.prepare();
   if(data.type==='preview'){ws.send(JSON.stringify({type:'preview',id:data.id,forecast:previewFor(this.room,attachment.seat,data.action||{},data.revision)}));return;}
   if(data.type!=='command')throw Error('Unknown message type.');
   const result=applyRoomCommand(this.room,attachment.seat,data);if(!result.duplicate){this.save(result.room,{frame:!!result.room.game});}
   this.push();ws.send(JSON.stringify({type:'ack',id:data.id,revision:this.room.revision}));await this.schedule();
  }catch(error){if(this.room){this.prepare();ws.send(JSON.stringify({type:'state',room:this.view(ws.deserializeAttachment()?.seat,this.connections())}));}ws.send(JSON.stringify({type:'error',id:requestId,error:error.message||'The move could not be completed.'}));}
 }
 async disconnected(ws,code=1000,reason='Disconnected'){
  try{if(ws.readyState===1||ws.readyState===2)ws.close(code===1006?1000:code,reason.slice(0,100));}catch{}
  if(!this.room)return;const next=structuredClone(this.room);if(!this.connections(ws).some(Boolean)&&!next.bothAwayAt)next.bothAwayAt=Date.now();this.save(next);this.push();await this.schedule();
 }
 async webSocketClose(ws,code,reason){await this.disconnected(ws,code,reason);}
 async webSocketError(ws){await this.disconnected(ws,1011,'Reconnect to continue.');}
 async alarm(){
  if(!this.room)return;const now=Date.now();
  if(this.room.status==='ended'){
   if(now>=(this.room.endedAt||0)+onlineLimits.retentionMs){for(const ws of this.sockets())ws.close(1000,'Room expired.');await this.ctx.storage.deleteAll();this.room=null;return;}await this.schedule();return;
  }
  for(const ws of this.sockets()){
   const last=this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime()||ws.deserializeAttachment()?.connectedAt||0;
   if(now-last>onlineLimits.staleConnectionMs)ws.close(4000,'Connection timed out. Reconnect to continue.');
  }
  const next=structuredClone(this.room),connected=this.connections();
  if(!connected.some(Boolean))next.bothAwayAt||=now;else next.bothAwayAt=null;
  if(now>=next.expiresAt||next.bothAwayAt&&now-next.bothAwayAt>=onlineLimits.abandonMs){next.status='ended';next.endedAt=now;next.endedReason='The room closed after both players disconnected, or its 24-hour lifetime ended.';}
  this.save(next);this.push();await this.schedule();
 }
}
// Rooms are reachable only through the Pages Durable Object binding. This public
// Worker endpoint deliberately cannot accept caller-supplied identity headers.
export default {fetch(){return json({service:'Mystical Legends multiplayer',version:protocolVersion});}};
