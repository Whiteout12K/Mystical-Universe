// Shared protocol limits. No browser APIs: also imported by the room Worker.
export const onlineLimits = Object.freeze({
  abandonMs:10*60*1000, heartbeatMs:30*1000, staleConnectionMs:100*1000,
  watchdogMs:60*1000, retentionMs:24*60*60*1000, roomLifetimeMs:24*60*60*1000,
  maxBodyBytes:16384, maxFrames:100, maxLogEvents:1200, maxCommandsPerSecond:12,
});
export const protocolVersion=1;
export function normalizeRoomCode(value){return String(value||'').toUpperCase().replace(/[\s-]/g,'');}
export function validRoomCode(value){return /^[A-HJ-NP-Z2-9]{10}$/.test(value);}
export function displayRoomCode(value){return value.slice(0,4)+'-'+value.slice(4,8)+'-'+value.slice(8);}
export function randomRoomCode(){const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',bytes=crypto.getRandomValues(new Uint8Array(10));return [...bytes].map(b=>alphabet[b%32]).join('');}
export function secureRandom(){return crypto.getRandomValues(new Uint32Array(1))[0]/4294967296;}
