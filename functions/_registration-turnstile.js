import {isLocalHost} from '../data/profile-presets.mjs';
import {playerResponse} from './_player-session.js';

export function registrationChallenge(request, env) {
    const hostname = new URL(request.url).hostname;
    const required = !isLocalHost(hostname);
    const hostnames = new Set(String(env.TURNSTILE_HOSTNAMES || '').split(',')
        .map(value => value.trim()).filter(value => value && !isLocalHost(value)));
    return {required, hostname, hostnames, sitekey: env.TURNSTILE_SITEKEY || '',
        configured: Boolean(env.TURNSTILE_SECRET && env.TURNSTILE_SITEKEY && hostnames.has(hostname))};
}

export async function verifyRegistration(request, env, token, action='signup') {
    const config = registrationChallenge(request, env);
    // Keep local development/offline accounts independent of Cloudflare.
    if (!config.required) return null;
    const unavailable = () => playerResponse({success: false, code: 'verification_unavailable',
        error: 'Account verification is unavailable. Please try again later.'}, 503);
    const denied = () => playerResponse({success: false,
        error: 'Please complete the account verification again.'}, 403);
    if (!config.configured) return unavailable();
    if (typeof token !== 'string' || !token.trim() || token.length > 2048) return denied();
    const body = new URLSearchParams({secret: env.TURNSTILE_SECRET, response: token});
    const ip = request.headers.get('CF-Connecting-IP');
    if (ip) body.set('remoteip', ip);
    try {
        const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
            method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'},
            body, signal: AbortSignal.timeout(10000)
        });
        if (!response.ok) return unavailable();
        const result = await response.json();
        if (result?.success !== true || result.action !== action ||
            result.hostname !== config.hostname || !config.hostnames.has(result.hostname)) return denied();
        return null;
    } catch {
        return unavailable();
    }
}
