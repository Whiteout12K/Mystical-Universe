export async function ensureAuthSchema(env) {
 const columns = await env.DB.prepare('PRAGMA table_info(users)').all();
 if (!columns.results.some(column => column.name === 'email')) {
  try {await env.DB.prepare("ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT ''").run();}
  catch(error) {if (!/duplicate column/i.test(error.message)) throw error;}
 }
 await env.DB.prepare(`CREATE TABLE IF NOT EXISTS auth_attempts (
  key TEXT PRIMARY KEY, window_start INTEGER NOT NULL, attempts INTEGER NOT NULL
 )`).run();
 await env.DB.prepare(`CREATE TABLE IF NOT EXISTS jscratch_sessions (
  token_hash TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,expires_at INTEGER NOT NULL
 )`).run();
 await env.DB.prepare(`CREATE TABLE IF NOT EXISTS registration_limits (
  ip TEXT PRIMARY KEY,window_start INTEGER NOT NULL,account_count INTEGER NOT NULL
 )`).run();
}
export async function allowAuthAttempt(env, request, scope, username, limit=10) {
 const now = Math.floor(Date.now()/1000), window = 15*60;
 const keyBytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${scope}:${request.headers.get('CF-Connecting-IP')||'local'}:${username.toLowerCase()}`));
 const key = Array.from(new Uint8Array(keyBytes),value=>value.toString(16).padStart(2,'0')).join('');
 const row = await env.DB.prepare(`INSERT INTO auth_attempts(key,window_start,attempts) VALUES(?,?,1)
  ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN window_start<=? THEN 1 ELSE attempts+1 END,
  window_start=CASE WHEN window_start<=? THEN excluded.window_start ELSE window_start END RETURNING attempts`)
  .bind(key,now,now-window,now-window).first();
 await env.DB.prepare('DELETE FROM auth_attempts WHERE window_start < ?').bind(now-86400).run();
 return row.attempts <= limit;
}
