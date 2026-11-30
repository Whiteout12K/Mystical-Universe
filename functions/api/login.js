import { jsonResponse } from "../_utils.js";
import { createPlayerSession, sameOrigin } from "../_player-session.js";
import {ensureAuthSchema,allowAuthAttempt} from '../_auth-schema.js';
import {verifyPassword,hashPassword,isPasswordHash} from '../_password.js';
import {readSaveText} from '../_player-save.js';

export async function onRequestPost(context) {

    const { request, env } = context;

    if (!sameOrigin(request)) return jsonResponse({success: false, error: "Use the same website to sign in."}, 403);

    if(!env.DB)return jsonResponse({success:false,error:'D1 is unavailable.'},503);
    const body = await readSaveText(request,4096).then(JSON.parse).catch(() => null);

    const username =
        String(body?.username || "").trim();

    const password =
        typeof body?.password === 'string' ? body.password : '';

    if (!username || !password) {
        return jsonResponse({
            success: false,
            error: "Username and password are required."
        }, 400);
    }

    if(username.length>32||password.length>128)return jsonResponse({success:false,error:'Invalid username or password.'},401);
    await ensureAuthSchema(env);
    if(!await allowAuthAttempt(env,request,'login',username,20))return jsonResponse({success:false,error:'Too many sign-in attempts. Try again in 15 minutes.'},429);
    const user = await env.DB
        .prepare(`
            SELECT id, username, password
            FROM users
            WHERE username = ?
        `)
        .bind(username)
        .first();

    if (!user || !await verifyPassword(password,user.password)) {
        return jsonResponse({
            success: false,
            error: "Invalid username or password."
        }, 401);
    }
    if(!isPasswordHash(user.password)){
        const nextHash=await hashPassword(password.trim());
        const upgraded=await env.DB.prepare('UPDATE users SET password = ? WHERE id = ? AND password = ?')
            .bind(nextHash,user.id,user.password).run();
        if(!upgraded.meta.changes)return jsonResponse({success:false,error:'Account credentials changed. Sign in again.'},409);
        user.password=nextHash;
    }else{
        const current=await env.DB.prepare('SELECT password FROM users WHERE id = ?').bind(user.id).first();
        if(current?.password!==user.password)return jsonResponse({success:false,error:'Account credentials changed. Sign in again.'},409);
    }

    const headers = new Headers({"Content-Type": "application/json", "Cache-Control": "no-store"});
    headers.append("Set-Cookie", `username=${encodeURIComponent(user.username)}; Path=/; SameSite=Lax`);
    try{headers.append("Set-Cookie", await createPlayerSession(request, env, user.id,user.password));}
    catch{return jsonResponse({success:false,error:'Account credentials changed. Sign in again.'},409);}
    return new Response(JSON.stringify({success: true, username: user.username}), {headers});
}
