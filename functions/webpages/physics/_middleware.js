import {currentPlayerUser,playerResponse} from '../../_player-session.js';
export async function onRequest(context){
 const user=await currentPlayerUser(context.request,context.env);
 if(user?.username!=='Avery'){
  if(context.request.method==='GET'&&context.request.headers.get('Accept')?.includes('text/html'))return new Response('<!doctype html><meta charset="utf-8"><title>Physics — Sign in</title><body style="background:#20191d;color:#f5ead6;font:18px system-ui;padding:40px"><h1>Private Physics Academy</h1><p>Sign in as Avery to access this course.</p><a style="color:#e5bf71" href="/webpages/account.html">Account</a></body>',{status:403,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Vary':'Cookie','X-Robots-Tag':'noindex'}});
  return playerResponse({error:'Forbidden'},403);
 }
 const response=await context.next();const headers=new Headers(response.headers);headers.set('Cache-Control','private, no-store');headers.set('Vary','Cookie');headers.set('X-Robots-Tag','noindex, nofollow');
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
