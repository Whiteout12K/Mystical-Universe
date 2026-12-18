import {currentPlayerUser,digest} from '../../_player-session.js';
import {onlineLimits,randomRoomCode,normalizeRoomCode,supportedRoomCode} from '../../../webpages/apps/tcg/game/online/protocol.js';
const guestCookie='ml_tcg_guest',cookieAge=60*60*24*30;
function response(data,status=200,cookie=null){const headers={'Cache-Control':'no-store',Vary:'Cookie'};if(cookie)headers['Set-Cookie']=cookie;return Response.json(data,{status,headers});}
export async function onRequest({request,env}){
 const url=new URL(request.url),origin=request.headers.get('Origin');
 if(origin&&origin!==url.origin)return response({error:'Use the Mystical Legends website to join a game.'},403);
 if((request.method==='POST'||request.headers.get('Upgrade')?.toLowerCase()==='websocket')&&origin!==url.origin)return response({error:'A same-origin website request is required.'},403);
 const guest=(request.headers.get('Cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(guestCookie+'='))?.slice(guestCookie.length+1);
 const token=/^[a-f0-9]{64}$/.test(guest||'')?guest:[...crypto.getRandomValues(new Uint8Array(32))].map(n=>n.toString(16).padStart(2,'0')).join('');
 const cookie=guest===token?null:guestCookie+'='+token+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+cookieAge+(url.protocol==='https:'?'; Secure':'');
 const user=await currentPlayerUser(request,env),keys=[...(user?['user:'+user.id]:[]),'guest:'+await digest(token)];
 const path=url.pathname.replace(/^\/api\/tcg\/?/,'').replace(/\/$/,'');
 if(path==='session'&&request.method==='GET')return response({guest:!user,name:user?.username||'',available:!!env.TCG_ROOMS},200,cookie);
 if(!env.TCG_ROOMS)return response({error:'Online rooms are not configured on this deployment.'},503,cookie);
 let code,target;
 if(path==='rooms'&&request.method==='POST'){code=randomRoomCode();target='/create';}
 else{const match=/^rooms\/([^/]+)(?:\/(join|socket|view|replay|log|cards))?$/.exec(path);if(!match)return response({error:'Room endpoint not found.'},404,cookie);code=normalizeRoomCode(match[1]);if(!supportedRoomCode(code))return response({error:'Enter the six-character room code.'},400,cookie);target='/'+(match[2]||'view');}
 if(Number(request.headers.get('Content-Length')||0)>onlineLimits.maxBodyBytes)return response({error:'Room request is too large.'},413,cookie);
 const headers=new Headers();headers.set('x-tcg-actor',JSON.stringify(keys));headers.set('x-tcg-origin',url.origin);if(request.headers.get('Upgrade'))headers.set('Upgrade','websocket');headers.set('Content-Type','application/json');
 const stub=env.TCG_ROOMS.getByName(code),body=target==='/create'?JSON.stringify({code}):request.method==='POST'?request.body:null;
 let upstream=await stub.fetch(new Request('https://room.internal'+target,{method:request.method,headers,body,...(body?{duplex:'half'}:{})}));
 // Six-character invitations can collide; choose another before responding.
 for(let attempt=0;target==='/create'&&upstream.status===409&&attempt<3;attempt++){code=randomRoomCode();upstream=await env.TCG_ROOMS.getByName(code).fetch(new Request('https://room.internal/create',{method:'POST',headers,body:JSON.stringify({code})}));}
 if(upstream.status===101)return upstream;
 const result=new Response(upstream.body,upstream);if(cookie)result.headers.append('Set-Cookie',cookie);return result;
}
