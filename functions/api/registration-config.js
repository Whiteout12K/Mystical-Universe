import {registrationChallenge} from '../_registration-turnstile.js';
import {playerResponse} from '../_player-session.js';

export function onRequestGet({request, env}) {
    const {required, configured, sitekey} = registrationChallenge(request, env);
    return playerResponse({required, sitekey: required && configured ? sitekey : ''},
        required && !configured ? 503 : 200);
}
