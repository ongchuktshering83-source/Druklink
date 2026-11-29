// DrukLink API server (Node.js + Express).
// Serves /api/* for the React app, pushes live updates over /api/events, and in production also serves client/dist.
import express from 'express'
import path from 'node:path'
import fs from 'node:fs'
import { load, db, save, flush, replace, fresh, DATA_DIR } from './db.js'
import { hash, check, initSecret, userIdOf, setSession, newPasskey, normKey } from './auth.js'
import { COLLEGES, HIRERS, PLANS, PAY_APPS, LOCATIONS, CATEGORIES, TYPES, STAGES, GUEST_FEE, EDUCATION } from '../../shared/constants.js'
import { contactsOf } from '../../shared/chat.js'

// --port wins (used by npm run dev), then PORT (set by most hosts), then 5300
const arg = process.argv.indexOf('--port'), PORT = (arg > 0 && process.argv[arg + 1]) || process.env.PORT || 5300
const CLIENT = path.resolve(import.meta.dirname, '../../client/dist')
const ALLOW_RESET = process.env.ALLOW_RESET !== 'false'
initSecret(DATA_DIR); load()

const app = express()
app.disable('x-powered-by')
// Render (and most hosts) put a proxy in front: trust it so req.ip (used by the login limit) is the visitor's IP
app.set('trust proxy', 1)
app.use(express.json({ limit: '3mb' }))

// ---------- helpers ----------
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)
const fail = (status, error) => Object.assign(new Error(error), { status })
const str = (v, max = 200) => String(v ?? '').trim().slice(0, max)
const COLLEGE_LIST = COLLEGES.flatMap(([, cs]) => cs)
const meOf = req => { const id = userIdOf(req); return id ? db().users.find(u => u.id === id) || null : null }
const need = (req, role) => { const me = meOf(req); if (!me) throw fail(401, 'Please log in.'); if (role && me.role !== role) throw fail(403, role === 'seeker' ? 'Only job seekers can do that.' : 'Only hiring accounts can do that.'); return me }
// a guest without a plan can browse but not act
const paid = me => { if (me.kind === 'guest' && !me.plan && !me.fee) throw fail(402, 'Pick a plan to do that. Guest accounts can only browse.') }
const pushNote = (to, text, href, extra = {}) => db().notes.unshift({ id: uid('n'), to, text, when: 'Just now', read: false, href, ...extra })
const logIt = (u, k, job) => { const d = db(); d.log.push({ u, k, job, at: Date.now() }); if (d.log.length > 1500) d.log.splice(0, d.log.length - 1500) }

// What one person is allowed to see. Never sends password or passkey hashes.
function view(me) {
  const d = db()
  if (!me) return { me: null, users: [], jobs: d.jobs, apps: [], msgs: [], notes: [], log: [], seen: {} }
  const mine = new Set(d.jobs.filter(j => j.providerId === me.id).map(j => j.id))
  const apps = me.role === 'seeker' ? d.apps.filter(a => a.seekerId === me.id) : d.apps.filter(a => mine.has(a.jobId))
  const msgs = d.msgs.filter(m => m.from === me.id || m.to === me.id)
  const contacts = contactsOf({ me, apps, jobs: d.jobs, msgs })
  const { pw, passkey, ...self } = me
  const users = [{ ...self, hasPasskey: !!passkey }, ...d.users.filter(u => contacts.has(u.id)).map(u => ({ id: u.id, name: u.name, role: u.role, email: u.email }))]
  return { me: me.id, users, jobs: d.jobs, apps, msgs, notes: d.notes.filter(n => n.to === me.id), log: d.log.filter(e => e.u === me.id), seen: { [me.id]: d.seen[me.id] || {} } }
}

// Live updates: every open tab keeps an EventSource; after a change we tell them to fetch their view again.
const clients = new Set()
const changed = () => { save(); for (const res of clients) res.write('event: change\ndata: {}\n\n') }
const ok = (req, res, extra = {}) => { changed(); res.json({ ...extra, state: view(meOf(req)) }) }

// wrap async route handlers so thrown errors become JSON responses
const r = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

// ---------- auth ----------
const tries = new Map()
const limit = req => { const ip = req.ip, now = Date.now(), t = (tries.get(ip) || []).filter(x => now - x < 6e4); if (t.length >= 20) throw fail(429, 'Too many attempts. Wait a minute and try again.'); tries.set(ip, [...t, now]) }

app.post('/api/auth/login', r((req, res) => {
  limit(req)
  const email = str(req.body.email).toLowerCase(), role = req.body.role, d = db()
  const u = d.users.find(u => u.email.toLowerCase() === email && u.role === role), other = d.users.find(u => u.email.toLowerCase() === email)
  if (!u && other) throw fail(400, other.role === 'seeker' ? "This is a job seeker account. Choose I'm looking for work to log in." : "This is a hiring account. Choose I'm hiring to log in.")
  if (!u) throw fail(400, 'No account uses that email yet. Sign up with it below.')
  if (!check(String(req.body.password || ''), u.pw)) throw fail(400, 'That password is not right. Check it and try again.')
  // guest job seekers can log in only after paying the Independent Access fee
  if (u.role === 'seeker' && u.kind === 'guest' && !u.fee) return res.json({ need: 'payment', fee: GUEST_FEE })
  if (u.passkey) {
    if (!req.body.passkey) return res.json({ need: 'passkey' })
    if (!check(normKey(req.body.passkey), u.passkey)) throw fail(400, 'That passkey is not right. It looks like DL-XXXX-XXXX-XXXX.')
  }
  setSession(req, res, u.id); res.json({ state: view(u) })
}))

app.post('/api/auth/signup', r((req, res) => {
  limit(req)
  const b = req.body, d = db(), role = b.role === 'provider' ? 'provider' : 'seeker'
  const name = str(b.name, 60), email = str(b.email, 120), password = String(b.password || '')
  if (!name) throw fail(400, 'Add your name.')
  if (!/^\S+@\S+\.\S+$/.test(email)) throw fail(400, 'Enter a valid email.')
  if (password.length < 8) throw fail(400, 'Use at least 8 characters for your password.')
  const taken = d.users.find(u => u.email.toLowerCase() === email.toLowerCase())
  if (taken) throw fail(409, `That email already has a ${taken.role === 'seeker' ? 'job seeker' : 'hiring'} account. Log in with it, or use another email.`)
  const u = { id: uid('u'), role, name, email, pw: hash(password), headline: '', location: 'Thimphu', skills: [], about: '', resumeName: '', saved: [], alerts: 'Daily', industry: 'Technology', teamSize: '' }
  if (role === 'seeker' && b.kind === 'guest') {
    // Independent Access: no partner college. Details go to the DrukLink centre; the account opens after the fee is paid.
    const cid = str(b.cid, 20).replace(/\s/g, ''), phone = str(b.phone, 20).replace(/[\s-]/g, ''), education = str(b.education, 60), about = str(b.about, 400)
    const skills = [...new Set(str(b.skills, 300).split(',').map(s => str(s, 24)).filter(Boolean))].slice(0, 8)
    if (!/^\d{11}$/.test(cid)) throw fail(400, 'CID number: use the 11 digits on your citizenship ID card.')
    if (d.users.some(x => x.guest?.cid === cid)) throw fail(409, 'That CID number is already registered. Log in instead.')
    if (!/^(17|77|16)\d{6}$/.test(phone)) throw fail(400, 'Phone: use your 8-digit mobile number, starting with 17, 77 or 16.')
    if (!LOCATIONS.includes(b.location) || b.location === 'Remote') throw fail(400, 'Choose the dzongkhag you live in.')
    if (!EDUCATION.includes(education)) throw fail(400, 'Choose your highest education.')
    if (!skills.length) throw fail(400, 'Add at least one skill.')
    Object.assign(u, { kind: 'guest', location: b.location, skills, about, headline: 'Independent · ' + education, guest: { cid, phone, education }, fee: null })
    d.users.push(u)
    d.centre ||= []
    d.centre.unshift({ id: uid('g'), userId: u.id, name, email, cid, phone, location: u.location, education, skills, about, fee: GUEST_FEE, status: 'Awaiting payment', at: new Date().toISOString() })
    console.log(`[DrukLink centre] New Independent Access sign-up: ${name} <${email}>, awaiting payment`)
    changed(); return res.status(201).json({ need: 'payment', fee: GUEST_FEE })
  }
  if (role === 'seeker') {
    const college = str(b.college); if (!COLLEGE_LIST.includes(college)) throw fail(400, 'Choose your college from the list.')
    const town = LOCATIONS.find(l => college.endsWith(', ' + l))
    Object.assign(u, { college, headline: 'Student · ' + college.split(',')[0], ...(town && { location: town }) })
  } else {
    const kind = b.kind in HIRERS ? b.kind : 'company'; u.kind = kind
    if (kind !== 'guest') {
      const regNo = str(b.regNo, 20).toUpperCase(), tpn = str(b.tpn, 12).toUpperCase()
      if (!/^[A-Z0-9\-/]{4,20}$/.test(regNo)) throw fail(400, HIRERS[kind].reg + ': use 4 to 20 letters or numbers.')
      if (tpn && !/^[A-Z0-9]{6,12}$/.test(tpn)) throw fail(400, 'TPN: use 6 to 12 letters or numbers.')
      Object.assign(u, { regNo, tpn, location: LOCATIONS.includes(b.location) ? b.location : 'Thimphu' })
    }
  }
  d.users.push(u); setSession(req, res, u.id); changed(); res.status(201).json({ state: view(u) })
}))

// A guest job seeker pays the Independent Access fee (with email and password, since they can't log in yet), then is logged in.
app.post('/api/auth/guest-fee', r((req, res) => {
  limit(req)
  const email = str(req.body.email).toLowerCase(), d = db()
  const u = d.users.find(u => u.email.toLowerCase() === email && u.role === 'seeker' && u.kind === 'guest')
  if (!u || !check(String(req.body.password || ''), u.pw)) throw fail(400, 'Check your email and password, then try again.')
  if (!u.fee) {
    const paidWith = PAY_APPS.includes(req.body.paidWith) ? req.body.paidWith : PAY_APPS[0]
    // Payment is simulated in this prototype. Connect a real gateway here.
    u.fee = { price: GUEST_FEE, paidWith, ref: 'DL-PAY-' + Date.now().toString(36).toUpperCase(), at: new Date().toISOString().slice(0, 10) }
    const c = (d.centre || []).find(x => x.userId === u.id)
    if (c) Object.assign(c, { status: 'Paid', paidWith, ref: u.fee.ref, paidAt: u.fee.at })
    console.log(`[DrukLink centre] ${u.name} <${u.email}> paid the Independent Access fee (${u.fee.ref})`)
  }
  setSession(req, res, u.id); changed(); res.json({ state: view(u) })
}))

app.post('/api/auth/logout', (req, res) => { setSession(req, res, null); res.json({ state: view(null) }) })

// ---------- reading ----------
app.get('/api/health', (req, res) => res.json({ ok: true }))
app.get('/api/state', (req, res) => res.json({ state: view(meOf(req)) }))

app.get('/api/events', (req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
  res.write('retry: 3000\n\n'); clients.add(res)
  const ping = setInterval(() => res.write(': ping\n\n'), 25000)
  req.on('close', () => { clearInterval(ping); clients.delete(res) })
})

// ---------- profile ----------
app.patch('/api/me', r((req, res) => {
  const me = need(req), b = req.body, d = db()
  for (const k of ['name', 'headline', 'about', 'industry', 'teamSize', 'resumeName']) if (k in b) me[k] = str(b[k], k === 'about' ? 400 : 60)
  if ('name' in b && !me.name) throw fail(400, 'Your name cannot be empty.')
  if ('location' in b && LOCATIONS.includes(b.location)) me.location = b.location
  if ('alerts' in b && ['Instant', 'Daily', 'Weekly', 'Off'].includes(b.alerts)) me.alerts = b.alerts
  if ('skills' in b && Array.isArray(b.skills)) me.skills = [...new Set(b.skills.map(s => str(s, 24)).filter(Boolean))].slice(0, 8)
  if ('email' in b) { const e = str(b.email, 120); if (!/^\S+@\S+\.\S+$/.test(e)) throw fail(400, 'Enter a valid email.'); if (d.users.some(u => u !== me && u.email.toLowerCase() === e.toLowerCase())) throw fail(409, 'Another account already uses that email.'); me.email = e }
  ok(req, res)
}))

app.post('/api/me/saved/:jobId', r((req, res) => {
  const me = need(req), id = req.params.jobId
  if (!db().jobs.some(j => j.id === id)) throw fail(404, 'That job no longer exists.')
  const on = !me.saved.includes(id); me.saved = on ? [...me.saved, id] : me.saved.filter(x => x !== id); if (on) logIt(me.id, 'save', id)
  ok(req, res)
}))

// one 'opened' per job per day, so reopening the same job doesn't inflate the graph
app.post('/api/jobs/:id/view', r((req, res) => {
  const me = need(req), id = req.params.id, day = new Date().toDateString()
  if (!db().log.some(e => e.u === me.id && e.k === 'view' && e.job === id && new Date(e.at).toDateString() === day)) { logIt(me.id, 'view', id); save() }
  res.json({ state: view(me) })
}))

// ---------- plans ----------
app.post('/api/subscribe', r((req, res) => {
  const me = need(req, 'provider')
  if (me.kind !== 'guest') throw fail(400, 'Plans are for guest accounts.')
  const plan = PLANS.find(p => p.id === req.body.planId); if (!plan) throw fail(400, 'Choose a plan.')
  const paidWith = PAY_APPS.includes(req.body.paidWith) ? req.body.paidWith : PAY_APPS[0]
  // Payment is simulated in this prototype. Connect a real gateway (e.g. RMA payment gateway) here.
  const key = newPasskey()
  me.passkey = hash(key)
  me.plan = { id: plan.id, name: plan.name, price: plan.price, per: plan.per, paidWith, ref: 'DL-PAY-' + Date.now().toString(36).toUpperCase(), at: new Date().toISOString().slice(0, 10) }
  ok(req, res, { passkey: key })
}))

// ---------- jobs ----------
const jobFields = (b, base = {}) => {
  const j = { ...base }
  if ('title' in b) j.title = str(b.title, 80)
  if ('description' in b) j.description = str(b.description, 3000)
  if ('salary' in b) j.salary = str(b.salary, 40)
  if ('category' in b && CATEGORIES.includes(b.category)) j.category = b.category
  if ('type' in b && TYPES.includes(b.type)) j.type = b.type
  if ('location' in b && LOCATIONS.includes(b.location)) j.location = b.location
  if ('applyBy' in b && /^\d{4}-\d{2}-\d{2}$/.test(b.applyBy)) j.applyBy = b.applyBy
  if ('status' in b && ['Live', 'Closed'].includes(b.status)) j.status = b.status
  if ('requirements' in b && Array.isArray(b.requirements)) j.requirements = b.requirements.map(x => str(x, 200)).filter(Boolean).slice(0, 20)
  return j
}
const ownJob = (me, id) => { const j = db().jobs.find(j => j.id === id); if (!j) throw fail(404, 'That job no longer exists.'); if (j.providerId !== me.id) throw fail(403, 'That is not your job.'); return j }

app.post('/api/jobs', r((req, res) => {
  const me = need(req, 'provider'); paid(me)
  const j = jobFields(req.body, { category: 'Design', type: 'Full-time', location: 'Thimphu', requirements: [], applyBy: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10) })
  if (!j.title || !j.salary || !j.description) throw fail(400, 'Add a title, pay and description before posting.')
  const job = { ...j, id: uid('j'), company: me.name, providerId: me.id, status: 'Live', views: 0 }
  db().jobs.unshift(job); ok(req, res, { job })
}))
app.patch('/api/jobs/:id', r((req, res) => { const me = need(req, 'provider'); paid(me); const j = ownJob(me, req.params.id); const p = jobFields(req.body); if (p.title === '') throw fail(400, 'A job needs a title.'); Object.assign(j, p); ok(req, res) }))
app.delete('/api/jobs/:id', r((req, res) => { const me = need(req, 'provider'); paid(me); ownJob(me, req.params.id); const d = db(); d.jobs = d.jobs.filter(j => j.id !== req.params.id); d.apps = d.apps.filter(a => a.jobId !== req.params.id); ok(req, res) }))

// ---------- applications ----------
app.post('/api/apps', r((req, res) => {
  const me = need(req, 'seeker'), d = db(), job = d.jobs.find(j => j.id === req.body.jobId)
  if (!job) throw fail(404, 'That job no longer exists.')
  if (job.status !== 'Live') throw fail(400, 'This role is closed.')
  if (d.apps.some(a => a.jobId === job.id && a.seekerId === me.id)) throw fail(409, 'You already applied for this role.')
  d.apps.unshift({ id: uid('a'), jobId: job.id, seekerId: me.id, name: me.name, email: me.email, loc: me.location, exp: me.headline || 'New on DrukLink', skills: me.skills, note: str(req.body.note, 400), resume: me.resumeName || '', status: 'New', at: Date.now() })
  logIt(me.id, 'apply', job.id); pushNote(job.providerId, `${me.name} applied for ${job.title}`, '#/app/applicants')
  ok(req, res)
}))
app.delete('/api/apps/:id', r((req, res) => { const me = need(req, 'seeker'), d = db(), a = d.apps.find(a => a.id === req.params.id); if (!a || a.seekerId !== me.id) throw fail(404, 'Application not found.'); d.apps = d.apps.filter(x => x !== a); ok(req, res) }))
app.patch('/api/apps/:id', r((req, res) => {
  const me = need(req, 'provider'); paid(me)
  const d = db(), a = d.apps.find(a => a.id === req.params.id); if (!a) throw fail(404, 'Application not found.')
  const job = ownJob(me, a.jobId), status = req.body.status
  if (!STAGES.includes(status)) throw fail(400, 'Unknown stage.')
  if (a.status !== status) { a.status = status; pushNote(a.seekerId, `${job.title}: your application is now ${status.toLowerCase()}`, '#/app/applications') }
  ok(req, res)
}))

// ---------- chat ----------
app.post('/api/messages', r((req, res) => {
  const me = need(req); paid(me)
  const d = db(), to = str(req.body.to, 80), body = str(req.body.body, 2000), img = req.body.img
  const mineJobs = new Set(d.jobs.filter(j => j.providerId === me.id).map(j => j.id))
  const contacts = contactsOf({ me, jobs: d.jobs, apps: me.role === 'seeker' ? d.apps.filter(a => a.seekerId === me.id) : d.apps.filter(a => mineJobs.has(a.jobId)), msgs: d.msgs.filter(m => m.from === me.id || m.to === me.id) })
  const who = contacts.get(to)
  if (!who) throw fail(403, me.role === 'seeker' ? 'Apply for one of their jobs to message this employer.' : 'You can message people who applied to your jobs.')
  if (img !== undefined && img !== null) {
    if (typeof img !== 'string' || !/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(img)) throw fail(400, 'That photo type is not supported.')
    if (img.length > 2e6) throw fail(400, 'That photo is too large.')
  }
  if (!body && !img) throw fail(400, 'Write a message or attach a photo.')
  const at = Date.now()
  d.msgs.unshift({ id: uid('m'), from: me.id, to, fromName: me.name, toName: who.name, subject: '', body, ...(img && { img }), ...(who.jobId && { jobId: who.jobId }), date: new Date(at).toISOString().slice(0, 10), ts: at })
  d.notes = d.notes.filter(n => !(n.chat === me.id && n.to === to && !n.read))
  pushNote(to, `New message from ${me.name}`, '#/app/inbox?to=' + encodeURIComponent(me.id), { chat: me.id })
  ok(req, res)
}))
// opened a chat: everything in it so far counts as read
app.post('/api/seen', r((req, res) => {
  const me = need(req), d = db(), other = str(req.body.other, 80), at = +req.body.at || 0
  d.seen[me.id] ||= {}; if (at > (d.seen[me.id][other] || 0)) d.seen[me.id][other] = Math.min(at, Date.now())
  d.notes.forEach(n => { if (n.to === me.id && n.chat === other) n.read = true })
  ok(req, res)
}))
app.post('/api/notes/read', r((req, res) => { const me = need(req), id = req.body.id; db().notes.forEach(n => { if (n.to === me.id && (id === 'all' || n.id === id)) n.read = true }); ok(req, res) }))

// ---------- demo ----------
app.post('/api/reset', r((req, res) => {
  if (!ALLOW_RESET) throw fail(403, 'Resetting is turned off on this server.')
  need(req); replace(fresh()); setSession(req, res, null); changed(); res.json({ state: view(null) })
}))

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }))
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That is too large to send.' })
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request.' })
  if (!err.status) console.error(err)
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Something went wrong on the server.' })
})

// ---------- the React app (after `npm run build`) ----------
if (fs.existsSync(path.join(CLIENT, 'index.html'))) {
  app.use(express.static(CLIENT, { index: false, maxAge: '1h' }))
  app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(CLIENT, 'index.html')))
}

const server = app.listen(PORT, () => console.log(`DrukLink API on http://localhost:${PORT}` + (fs.existsSync(CLIENT) ? ' (also serving the built React app)' : '')))
const stop = () => { try { flush() } catch {} server.close(); process.exit(0) }
process.on('SIGINT', stop); process.on('SIGTERM', stop)
