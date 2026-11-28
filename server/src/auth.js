// Passwords and passkeys: salted scrypt. Sessions: a signed cookie (HttpOnly) holding the user id and expiry.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

export const hash = p => { const s = crypto.randomBytes(16).toString('hex'); return s + ':' + crypto.scryptSync(p, s, 32).toString('hex') }
export const check = (p, h) => {
  if (!h || !h.includes(':')) return false
  const [s, x] = h.split(':'), y = crypto.scryptSync(p, s, 32).toString('hex')
  return x.length === y.length && crypto.timingSafeEqual(Buffer.from(x), Buffer.from(y))
}

// The signing secret comes from SECRET, or is made once and kept next to the database.
let SECRET
export function initSecret(dir) {
  if (process.env.SECRET) return (SECRET = process.env.SECRET)
  const f = path.join(dir, 'secret.txt')
  try { SECRET = fs.readFileSync(f, 'utf8').trim() } catch { SECRET = crypto.randomBytes(32).toString('hex'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f, SECRET) }
  return SECRET
}

const DAYS = 30
const mac = b => crypto.createHmac('sha256', SECRET).update(b).digest('hex')
const sign = id => { const b = id + '.' + (Date.now() + DAYS * 864e5); return b + '.' + mac(b) }

export function userIdOf(req) {
  const m = /(?:^|;\s*)dl=([^;]+)/.exec(req.headers.cookie || ''); if (!m) return null
  const [id, exp, sig] = decodeURIComponent(m[1]).split('.'), good = mac(id + '.' + exp)
  return sig && sig.length === good.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good)) && +exp > Date.now() ? id : null
}

export function setSession(req, res, id) {
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https'
  res.setHeader('Set-Cookie', `dl=${id ? encodeURIComponent(sign(id)) : ''}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${id ? DAYS * 86400 : 0}${secure ? '; Secure' : ''}`)
}

// Passkeys look like DL-ABCD-EFGH-JKLM (no 0/O/1/I so they are easy to read aloud)
export function newPasskey() {
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', r = crypto.randomBytes(12)
  return 'DL-' + [0, 4, 8].map(o => [...r.subarray(o, o + 4)].map(b => A[b % A.length]).join('')).join('-')
}
export const normKey = k => String(k || '').toUpperCase().replace(/\s+/g, '')
