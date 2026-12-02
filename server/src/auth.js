// FILE: server/src/auth.js
// PURPOSE: keeps accounts safe.
//  - Passwords are never saved as they are. We save a scrambled version (a 'hash') that can't be turned back into the password.
//  - Staying logged in: the browser keeps a small signed note (a 'cookie') with your user id and when it runs out.

// Node's built-in security tools (random numbers, scrambling, signatures)
import crypto from 'node:crypto'
// tools to read and write files
import fs from 'node:fs'
// tools to build folder/file paths
import path from 'node:path'

// hash(p): turns password p into a scrambled code. You can't get the password back from it.
// s = a random 'salt' (extra random letters) mixed in, so two people with the same password still get different codes
// scrypt is the scrambling method. It is slow on purpose, so someone trying millions of guesses would take far too long.
// What gets saved looks like 'salt:code', e.g. "a1b2...:9f8e..."
export const hash = p => { const s = crypto.randomBytes(16).toString('hex'); return s + ':' + crypto.scryptSync(p, s, 32).toString('hex') }
// check(p, h): is the typed password p the right one for the saved code h?
export const check = (p, h) => {
  // nothing saved, or not in 'salt:code' form: it can't be right
  if (!h || !h.includes(':')) return false
  // split the saved value into the salt (s) and code (x), then scramble the typed password with the SAME salt (y)
  const [s, x] = h.split(':'), y = crypto.scryptSync(p, s, 32).toString('hex')
  // if both codes are the same, the password is right. timingSafeEqual always takes the same time to compare,
  // so a hacker can't guess anything from how fast the answer comes back
  return x.length === y.length && crypto.timingSafeEqual(Buffer.from(x), Buffer.from(y))
}

// The secret key used to sign login cookies. It comes from the SECRET setting, or is made once and saved in a file.
// `let` (not const) because it gets its value later, in initSecret()
let SECRET
// Runs once when the server starts
export function initSecret(dir) {
  // if a SECRET setting exists (Render creates one), use it
  if (process.env.SECRET) return (SECRET = process.env.SECRET)
  // otherwise use the file data/secret.txt
  const f = path.join(dir, 'secret.txt')
  // read that file; if it doesn't exist yet, make a new random secret and save it in the file
  try { SECRET = fs.readFileSync(f, 'utf8').trim() } catch { SECRET = crypto.randomBytes(32).toString('hex'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f, SECRET) }
  return SECRET
}

// a login lasts 30 days
const DAYS = 30
// mac(b): makes a 'signature' for text b using our secret key. Without the key, nobody can make a matching signature, so nobody can fake one.
const mac = b => crypto.createHmac('sha256', SECRET).update(b).digest('hex')
// sign(id): builds the cookie text 'userId.expiryTime.signature' (864e5 = the number of milliseconds in one day)
const sign = id => { const b = id + '.' + (Date.now() + DAYS * 864e5); return b + '.' + mac(b) }

// userIdOf(req): who is logged in for this request? Gives back their user id, or null if nobody is
export function userIdOf(req) {
  // look for our cookie called 'dl' in what the browser sent; if it isn't there, nobody is logged in
  const m = /(?:^|;\s*)dl=([^;]+)/.exec(req.headers.cookie || ''); if (!m) return null
  // split it into id, expiry time and signature, and work out what the signature should be
  const [id, exp, sig] = decodeURIComponent(m[1]).split('.'), good = mac(id + '.' + exp)
  // accept it only if the signature matches (so nobody changed the id) and it hasn't run out yet; `+exp` turns the text into a number
  return sig && sig.length === good.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good)) && +exp > Date.now() ? id : null
}

// setSession(req, res, id): log someone in (id = their user id) or out (id = null) by setting the cookie
export function setSession(req, res, id) {
  // true when the site was opened with https (the secure padlock version)
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https'
  // send the cookie to the browser. HttpOnly: JavaScript on the page can't read it, so bad scripts can't steal it.
  // SameSite=Lax: other websites can't use it to pretend to be you. Max-Age: how many seconds it lasts (0 = delete it, which logs out).
  // Secure: only sent over https
  res.setHeader('Set-Cookie', `dl=${id ? encodeURIComponent(sign(id)) : ''}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${id ? DAYS * 86400 : 0}${secure ? '; Secure' : ''}`)
}

// Passkeys look like DL-ABCD-EFGH-JKLM (no 0/O/1/I so they are easy to read aloud)
export function newPasskey() {
  // A = the letters and digits we may use; r = 12 random numbers
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', r = crypto.randomBytes(12)
  // build 3 groups of 4 characters (each random number picks one character), joined with '-'
  return 'DL-' + [0, 4, 8].map(o => [...r.subarray(o, o + 4)].map(b => A[b % A.length]).join('')).join('-')
}
// normKey(k): tidy up a typed passkey: make it text, CAPITAL letters, no spaces
export const normKey = k => String(k || '').toUpperCase().replace(/\s+/g, '')
