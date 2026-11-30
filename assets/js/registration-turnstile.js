import {isLocalHost} from '../../data/profile-presets.mjs';

export async function registrationTurnstile(container, onState,action='signup') {
    if (isLocalHost(location.hostname)) {
        onState(true, '');
        return {token: () => '', reset() {}};
    }
    onState(false, 'Loading account verification…');
    const response = await fetch('/api/registration-config', {cache: 'no-store', signal: AbortSignal.timeout(10000)});
    const config = await response.json();
    if (!response.ok || config.required !== true || !config.sitekey) {
        throw new Error('Account verification is unavailable. Please try again later.');
    }
    await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        const timer = setTimeout(() => {script.remove(); reject(new Error('Account verification could not load. Please refresh and try again.'));}, 15000);
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.onload = () => {clearTimeout(timer); resolve();};
        script.onerror = () => {clearTimeout(timer); reject(new Error('Account verification could not load. Please refresh and try again.'));};
        document.head.append(script);
    });
    let token = '';
    container.hidden = false;
    const expired = () => {token = ''; onState(false, 'Please complete account verification.');};
    const widget = window.turnstile.render(container, {
        sitekey: config.sitekey, action, size: 'flexible', theme: 'auto',
        callback(value) {token = value; onState(true, '');},
        'expired-callback': expired,
        'timeout-callback': expired,
        'error-callback'() {token = ''; onState(false, 'Account verification could not finish. Please wait or refresh and try again.');}
    });
    return {token: () => token, reset() {expired(); window.turnstile.reset(widget);}};
}
