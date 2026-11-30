// Workers caps native PBKDF2 at 100,000 iterations. Store the work factor so it
// can be upgraded later without changing existing users' passwords.
const iterations = 100000;
const hex = bytes => Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
const bytes = value => Uint8Array.from(value.match(/../g) || [], pair => parseInt(pair, 16));
export const isPasswordHash = value => /^pbkdf2-sha256\$100000\$[a-f0-9]{32}\$[a-f0-9]{64}$/.test(value || '');
async function derive(password, salt) {
 const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2', hash:'SHA-256', salt, iterations}, key, 256));
}
export async function hashPassword(password) {
 const salt = crypto.getRandomValues(new Uint8Array(16));
 return `pbkdf2-sha256$${iterations}$${hex(salt)}$${await derive(password, salt)}`;
}
async function equal(a, b) {
 const digest = value => crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
 const left = new Uint8Array(await digest(a)), right = new Uint8Array(await digest(b));
 let different = 0; for (let i=0;i<left.length;i++) different |= left[i]^right[i];
 return different === 0;
}
export async function verifyPassword(password, stored) {
 if (typeof password !== 'string' || password.length > 128 || typeof stored !== 'string') return false;
 if (!isPasswordHash(stored)) {
  if(!stored||stored.startsWith('pbkdf2-'))return false;
  // Before hashing was added, registration trimmed passwords before storing.
  return await equal(password,stored)||equal(password.trim(),stored);
 }
 const [, , salt, expected] = stored.split('$');
 return equal(await derive(password, bytes(salt)), expected);
}
