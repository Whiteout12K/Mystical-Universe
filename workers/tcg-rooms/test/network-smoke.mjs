// Real gateway + WebSocket smoke test. Creates its own disposable match only.
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import {deckPresets} from '../../../webpages/apps/tcg/shared/cards.js';
const base=process.argv[2]||'http://localhost:8793';
async function actor(){const response=await fetch(base+'/api/tcg/session');assert.equal(response.status,200);const cookie=response.headers.get('set-cookie')?.split(';')[0];assert(cookie);return{cookie,async api(path,body){const r=await fetch(base+'/api/tcg/'+path,{method:body?'POST':'GET',headers:{Cookie:cookie,Origin:base,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});assert.equal(r.status,body&&path==='rooms'?201:200);return r.json();}};}
function socket(actor,code){return new Promise((resolve,reject)=>{const ws=new WebSocket(base.replace(/^http/,'ws')+'/api/tcg/rooms/'+code+'/socket',{headers:{Origin:base,Cookie:actor.cookie}}),queue=[],waiters=[];let state;
 const next=predicate=>{const index=queue.findIndex(predicate);if(index>=0)return Promise.resolve(queue.splice(index,1)[0]);return new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('Timed out waiting for room message.')),12000);waiters.push({predicate,resolve:value=>{clearTimeout(timeout);resolve(value);}});});};
 ws.on('error',reject);ws.on('message',raw=>{if(String(raw)==='pong')return;const packet=JSON.parse(String(raw));if(packet.type==='state')state=packet.room;const index=waiters.findIndex(w=>w.predicate(packet));if(index>=0)waiters.splice(index,1)[0].resolve(packet);else queue.push(packet);});
 ws.on('open',async()=>{try{await next(p=>p.type==='state');resolve({ws,get room(){return state;},next,async command(action,revision=state.revision){const id=crypto.randomUUID();ws.send(JSON.stringify({type:'command',id,revision,action}));const result=await next(p=>p.id===id);if(result.type==='error')console.log('Rejected test command:',action.kind,result.error);return result;}});}catch(e){reject(e);}});
 });}
const sockets=[];
try{
 const a=await actor(),b=await actor(),{code}=await a.api('rooms',{});await b.api('rooms/'+code+'/join',{});const first=await socket(a,code),second=await socket(b,code);sockets.push(first.ws,second.ws);
 for(const [i,player]of [first,second].entries()){assert.equal((await player.command({kind:'configure',name:'Network QA '+i,deck:deckPresets[i]})).type,'ack');}
 assert.equal((await first.command({kind:'ready',ready:true})).type,'ack');assert.equal((await second.command({kind:'ready',ready:true})).type,'ack');await first.next(p=>p.type==='state'&&p.room.status==='playing');
 for(const player of [first,second]){assert.equal(player.room.status,'playing');assert(player.room.game.players[1-player.room.seat].hand.every(id=>id===null));}
 const owner=first.room.game.active,active=[first,second][owner],inactive=[first,second][1-owner];const before=active.room.revision;assert.equal((await inactive.command({kind:'end'})).type,'error');assert.equal(active.room.revision,before);
 assert.equal((await active.command({kind:'end'})).type,'ack');assert.equal((await active.command({kind:'end'},before)).type,'error');first.ws.close();
 const restored=await socket(a,code);sockets.push(restored.ws);assert.equal(restored.room.seat,0);assert.equal(restored.room.game.turn,2);
 assert.equal((await restored.command({kind:'forfeit'})).type,'ack');const replay=await a.api('rooms/'+code+'/replay'),log=await a.api('rooms/'+code+'/log');assert(replay.frames.length>=3);assert(log.entries.length>0);assert.equal(restored.room.status,'ended');
 console.log(JSON.stringify({ok:true,endpoint:base,privateHands:true,reconnectedSeat:true,staleCommandsRejected:true,replayFrames:replay.frames.length,logEvents:log.entries.length}));
}finally{for(const ws of sockets)ws.close();}
