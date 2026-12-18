import {describe,it,expect} from 'vitest';
import {env,runInDurableObject,runDurableObjectAlarm} from 'cloudflare:test';
import {cardDatabase,catalog,deckPresets} from '../../../webpages/apps/tcg/shared/cards.js';
import {cardLibraryRevision} from '../../../webpages/apps/tcg/shared/card-library.js';
import {newRoom,setParticipant,applyRoomCommand,projectGame,participantSeat} from '../src/game-room.js';
import {onlineLimits} from '../../../webpages/apps/tcg/game/online/protocol.js';
const host=['guest:'+'a'.repeat(64)],guest=['guest:'+'b'.repeat(64)];
const command=(r,seat,action,id=crypto.randomUUID())=>applyRoomCommand(r,seat,{id,revision:r.revision,action}).room;
function started(){let r=setParticipant(newRoom('ABCD23',host),guest).room;for(let i=0;i<2;i++){r=command(r,i,{kind:'configure',name:'Tester '+i,deck:deckPresets[i]});r=command(r,i,{kind:'ready',ready:true});}return r;}
describe('authoritative matches',()=>{
 it('accepts simultaneous independent lobby choices without a stale-board interruption',()=>{let r=setParticipant(newRoom('ABCD23',host),guest).room;const revision=r.revision;for(let seat=0;seat<2;seat++)r=applyRoomCommand(r,seat,{id:'configure-'+seat,revision,action:{kind:'configure',name:'Concurrent '+seat,deck:deckPresets[seat]}}).room;const readyRevision=r.revision;for(let seat=0;seat<2;seat++)r=applyRoomCommand(r,seat,{id:'ready-'+seat,revision:readyRevision,action:{kind:'ready',ready:true}}).room;expect(r.status).toBe('playing');});
 it('starts two valid decks and never sends opposing hands or ordered decks',()=>{const r=started(),view=projectGame(r.game,0);expect(r.status).toBe('playing');expect(view.players[0].hand).toEqual(r.game.players[0].hand);expect(view.players[1].hand.every(c=>c===null)).toBe(true);expect(view.players[1].deck.every(c=>c===null)).toBe(true);expect(view.players[0].deck).toEqual([...r.game.players[0].deck].sort());});
 it('rejects outsiders, invalid decks, stale moves and wrong turns without changing the room',()=>{const r=started(),before=JSON.stringify(r);expect(()=>command(r,1-r.game.active,{kind:'end'})).toThrow();expect(()=>applyRoomCommand(r,0,{id:'stale',revision:-1,action:{kind:'end'}})).toThrow();expect(()=>command(r,0,{kind:'configure',deck:{}})).toThrow();expect(()=>setParticipant(r,['guest:'+'c'.repeat(64)])).toThrow();expect(JSON.stringify(r)).toBe(before);});
 it('retries a command exactly once and links account identity to a guest seat',()=>{let r=started(),seat=r.game.active;r=command(r,seat,{kind:'end'},'retry');const result=applyRoomCommand(r,seat,{id:'retry',revision:r.revision-1,action:{kind:'end'}});expect(result.duplicate).toBe(true);expect(result.room.revision).toBe(r.revision);const linked=setParticipant(r,[...host,'user:1']).room;expect(participantSeat(linked,['user:1'])).toBe(0);});
});
describe('Durable Object runtime',()=>{
 it('serves the persisted match library to participants across reloads',async()=>{
  const stub=env.ROOMS.getByName(crypto.randomUUID()),headers={'x-tcg-actor':JSON.stringify(host)};
  await stub.fetch('https://room/create',{method:'POST',headers,body:JSON.stringify({code:'ABCD23'})});
  const snapshot=structuredClone(cardDatabase),current=started();
  const leader=Object.values(snapshot.cards).find(entry=>entry.game?.id===current.game.players[0].characters[0].id);
  leader.name+=' (Match revision)';
  const revision=cardLibraryRevision(snapshot);
  await runInDurableObject(stub,async(instance,state)=>{
   instance.cards=snapshot;
   instance.save(current);
   const {MatchRoom}=await import('../src/worker.js');
   const restored=new MatchRoom(state,env);
   expect(restored.view(0,[false,false]).cardRevision).toBe(revision);
  });
  expect((await stub.fetch('https://room/cards',{headers:{'x-tcg-actor':JSON.stringify(['guest:'+'c'.repeat(64)])}})).status).toBe(403);
  const result=await(await stub.fetch('https://room/cards',{headers})).json();
  expect(result.revision).toBe(revision);
  expect(result.cards).toEqual(snapshot);
 });
 it('persists rooms, connects private sockets, and expires an abandoned room with an alarm',async()=>{
  const stub=env.ROOMS.getByName(crypto.randomUUID()),headers={'x-tcg-actor':JSON.stringify(host)};
  expect((await stub.fetch('https://room/create',{method:'POST',headers,body:JSON.stringify({code:'ABCD23'})})).status).toBe(201);
  expect((await stub.fetch('https://room/view',{headers})).status).toBe(200);
  expect((await stub.fetch('https://room/view')).status).toBe(401);
  const response=await stub.fetch('https://room/socket',{headers:{...headers,Upgrade:'websocket'}});expect(response.status).toBe(101);const ws=response.webSocket;ws.accept();const first=await new Promise(resolve=>ws.addEventListener('message',e=>resolve(JSON.parse(e.data)),{once:true}));expect(first.room.seat).toBe(0);expect(first.room.players[0].connected).toBe(true);ws.close();
  await runInDurableObject(stub,async(instance,state)=>{instance.room.bothAwayAt=Date.now()-onlineLimits.abandonMs-1;await instance.save(instance.room);});
  await runDurableObjectAlarm(stub);
  const result=await(await stub.fetch('https://room/view',{headers})).json();expect(result.status).toBe('ended');
 });
});

describe('engine and transport coverage',()=>{
 it('forecasts and broadcasts an immediate targeted hit to both sockets',async()=>{
  const stub=env.ROOMS.getByName(crypto.randomUUID());
  const headers=keys=>({'x-tcg-actor':JSON.stringify(keys)});
  await stub.fetch('https://room/create',{method:'POST',headers:headers(host),body:JSON.stringify({code:'ABCD23'})});
  const room=started(),game=room.game,seat=game.active;
  const d=Object.values(catalog).find(c=>c.type==='character'&&c.attacks?.some(a=>a.targeted&&!a.condition));
  const attack=d.attacks.find(a=>a.targeted&&!a.condition);
  const own=game.players[seat],foe=game.players[1-seat];
  const make=(uid,id)=>({...structuredClone(own.characters[0]),uid,id,leader:false,hp:30,rested:false,attacked:false,skills:[],equipment:[],statuses:[],modifiers:[]});
  own.characters.push(make('socket-attacker',d.id));
  foe.locations.push(make('socket-target',Object.values(catalog).find(c=>c.type==='location').id));
  own.mana={light:9,shadow:9,fire:9,water:9,wind:9,earth:9,colorless:9};
  await runInDurableObject(stub,instance=>instance.save(room));
  const next=(socket,match)=>new Promise(resolve=>{
   const receive=event=>{const packet=JSON.parse(event.data);if(match(packet)){socket.removeEventListener('message',receive);resolve(packet);}};
   socket.addEventListener('message',receive);
  });
  const sockets=[];
  try{
   for(const keys of [host,guest]){
    const result=await stub.fetch('https://room/socket',{headers:{...headers(keys),Upgrade:'websocket'}});
    const socket=result.webSocket,initial=next(socket,packet=>packet.type==='state');
    sockets.push(socket);socket.accept();await initial;
   }
   const attacker=sockets[seat],action={kind:'attack',uid:'socket-attacker',attackId:'card:'+attack.id,targetCount:1};
   const preview=next(attacker,packet=>packet.id==='preview-hit');
   attacker.send(JSON.stringify({type:'preview',id:'preview-hit',revision:room.revision,action}));
   const forecast=(await preview).forecast;
   expect(forecast.rows.map(row=>row.uid)).toEqual(['socket-target']);
   const states=sockets.map(socket=>next(socket,packet=>packet.type==='state'&&packet.room.revision>room.revision));
   const ack=next(attacker,packet=>packet.id==='hit');
   attacker.send(JSON.stringify({type:'command',id:'hit',revision:room.revision,action:{...action,targetUid:'socket-target'}}));
   expect((await ack).type).toBe('ack');
   for(const [viewer,message] of (await Promise.all(states)).entries()){
    const state=message.room.game;
    expect(state.pending).toBe(null);
    expect(state.players[1-seat].locations[0].hp).toBe(30-forecast.rows[0].damage);
    expect(state.players[1-viewer].hand.every(id=>id===null)).toBe(true);
   }
  }finally{for(const socket of sockets)socket.close();}
 });
 it('plays a complete strategic game using only accepted server commands',async()=>{
  const {chooseAIAction}=await import('../../../webpages/apps/tcg/game/ai.js');
  const {decisionOwner}=await import('../../../webpages/apps/tcg/game/automation.js');
  let r=started(),moves=0,used=new Map();
  while(r.status==='playing'&&moves++<500){const seat=decisionOwner(r.game),key=r.game.turn+':'+seat;if(!used.has(key))used.set(key,new Set());const action=chooseAIAction(r.game,{used:used.get(key)});expect(action).toBeTruthy();if(action.key)used.get(key).add(action.key);const a={...action,...action.options};r=command(r,seat,a);for(let i=0;i<2;i++)expect(projectGame(r.game,i).players[1-i].hand.every(id=>id===null)).toBe(true);}
  expect(r.status).toBe('ended');expect(r.game.winner).not.toBe(null);expect(moves).toBeGreaterThan(5);
 });
 it('rehydrates SQL state and socket attachments with a fresh room instance',async()=>{
  const {MatchRoom}=await import('../src/worker.js');const stub=env.ROOMS.getByName(crypto.randomUUID()),headers={'x-tcg-actor':JSON.stringify(host)};
  await stub.fetch('https://room/create',{method:'POST',headers,body:JSON.stringify({code:'ABCD23'})});
  const result=await stub.fetch('https://room/socket',{headers:{...headers,Upgrade:'websocket'}}),ws=result.webSocket;ws.accept();await new Promise(resolve=>ws.addEventListener('message',resolve,{once:true}));
  const incoming=new Promise(resolve=>ws.addEventListener('message',e=>resolve(JSON.parse(e.data)),{once:true}));
  await runInDurableObject(stub,async(instance,state)=>{const fresh=new MatchRoom(state,env);expect(fresh.room.code).toBe('ABCD23');await fresh.webSocketMessage(state.getWebSockets()[0],JSON.stringify({type:'command',id:'rehydrated',revision:0,action:{kind:'configure',name:'After reload',deck:deckPresets[0]}}));});
  const packet=await incoming;expect(packet.room.players[0].name).toBe('After reload');expect(packet.room.players[0].connected).toBe(true);ws.close();
 });
});
