// DrukLink API server (Node.js + Express + Sequelize on PostgreSQL/Neon).
// Serves /api/* for the React app, pushes live updates over /api/events, and in production also serves client/dist.
import express from 'express'
import path from 'node:path'
import fs from 'node:fs'
import { Op, UniqueConstraintError, ValidationError } from 'sequelize'
import { connect, resetDemo, DATA_DIR } from './db.js'
import crypto from 'node:crypto'
import { sequelize, User, Job, Application, Message, Notification, Activity, ChatSeen, ResetCode } from './models/index.js'
import { hash, check, initSecret, userIdOf, setSession, newPasskey, normKey } from './auth.js'
import { sendMail, resetEmail, mailReady } from './mail.js'
import { COLLEGES, HIRERS, PLANS, PAY_APPS, LOCATIONS, CATEGORIES, TYPES, STAGES } from '../../shared/constants.js'
import { contactsOf } from '../../shared/chat.js'

// --port wins (used by npm run dev), then PORT (set by most hosts), then 5300
const arg = process.argv.indexOf('--port'), PORT = (arg > 0 && process.argv[arg + 1]) || process.env.PORT || 5300
const CLIENT = path.resolve(import.meta.dirname, '../../client/dist')
const ALLOW_RESET = process.env.ALLOW_RESET !== 'false'
initSecret(DATA_DIR)

const app = express()
app.disable('x-powered-by')
// Render (and most hosts) put a proxy in front: trust it so req.ip (used by the login limit) is the visitor's IP
app.set('trust proxy', 1)
app.use(express.json({ limit: '3mb' }))

// ---------- helpers ----------
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)
const fail = (status, error) => Object.assign(new Error(error), { status })
const str = (v, max = 200) => String(v ?? '').trim().slice(0, max)
const plain = row => row?.get({ plain: true })
const COLLEGE_LIST = COLLEGES.flatMap(([, cs]) => cs)
const byEmail = email => sequelize.where(sequelize.fn('lower', sequelize.col('email')), email.toLowerCase())
const meOf = async req => { const id = userIdOf(req); return id ? User.findByPk(id) : null }
const need = async (req, role) => {
  const me = await meOf(req); if (!me) throw fail(401, 'Please log in.')
  if (role && me.role !== role) throw fail(403, role === 'seeker' ? 'Only job seekers can do that.' : 'Only hiring accounts can do that.')
  return me
}
// a guest without a plan can browse but not act
const paid = me => { if (me.kind === 'guest' && !me.plan) throw fail(402, 'Pick a plan to do that. Guest accounts can only browse.') }
// notes go to real accounts only (sample employers like co:Himalaya Builders have none)
const pushNote = (to, text, href, extra = {}) => to && !to.startsWith('co:') ? Notification.create({ id: uid('n'), to, text, href, ...extra }) : null
const logIt = (u, k, job) => Activity.create({ u, k, job, at: Date.now() })
// newest first; demo rows are all inserted together, so fall back to n1 < n2 < n10 order
const newest = [[sequelize.fn('date_trunc', 'second', sequelize.col('created_at')), 'DESC'], [sequelize.fn('length', sequelize.col('id')), 'ASC'], ['id', 'ASC']]

// Queries for one person, written so they can all run at the same time (one round trip to the database).
// The database may be far away (Neon in another country), so fewer round trips matters more than fewer queries.
const q = me => {
  const id = sequelize.escape(me.id)
  const myJobs = sequelize.literal(`(SELECT id FROM jobs WHERE provider_id = ${id})`)
  // people this person may chat with: the other side of their applications, plus anyone in their messages
  const people = sequelize.literal(me.role === 'seeker'
    ? `(SELECT provider_id FROM jobs WHERE id IN (SELECT job_id FROM applications WHERE seeker_id = ${id}) UNION SELECT from_id FROM messages WHERE to_id = ${id} UNION SELECT to_id FROM messages WHERE from_id = ${id})`
    : `(SELECT seeker_id FROM applications WHERE job_id IN (SELECT id FROM jobs WHERE provider_id = ${id}) UNION SELECT from_id FROM messages WHERE to_id = ${id} UNION SELECT to_id FROM messages WHERE from_id = ${id})`)
  return {
    apps: () => Application.findAll({ where: me.role === 'seeker' ? { seekerId: me.id } : { jobId: { [Op.in]: myJobs } }, order: [['at', 'DESC']] }),
    msgs: () => Message.findAll({ where: { [Op.or]: [{ from: me.id }, { to: me.id }] }, order: [['ts', 'DESC']] }),
    people: () => User.findAll({ where: { id: { [Op.in]: people } }, attributes: ['id', 'name', 'role', 'email'] }),
  }
}
const allJobs = async () => (await Job.findAll({ order: newest })).map(plain)

// the jobs, applications and messages one person is involved in
async function scope(me) {
  const s = q(me), [jobs, apps, msgs] = await Promise.all([allJobs(), s.apps(), s.msgs()])
  return { jobs, apps: apps.map(plain), msgs: msgs.map(plain) }
}

// What one person is allowed to see. Never sends password or passkey hashes.
async function view(meRow) {
  const me = plain(meRow)
  if (!me) return { me: null, users: [], jobs: await allJobs(), apps: [], msgs: [], notes: [], log: [], seen: {} }
  const s = q(me)
  const [jobs, apps, msgs, people, notes, log, seen] = await Promise.all([
    allJobs(), s.apps(), s.msgs(), s.people(),
    Notification.findAll({ where: { to: me.id }, order: newest, limit: 100 }),
    Activity.findAll({ where: { u: me.id }, order: [['at', 'ASC']] }),
    ChatSeen.findAll({ where: { userId: me.id } }),
  ])
  const { password, passkey, ...self } = me
  return {
    me: me.id, users: [{ ...self, hasPasskey: !!passkey }, ...people.map(plain).filter(u => u.id !== me.id)], jobs, apps: apps.map(plain), msgs: msgs.map(plain),
    notes: notes.map(plain), log: log.map(plain), seen: { [me.id]: Object.fromEntries(seen.map(s => [s.otherId, s.at])) },
  }
}

// Live updates: every open tab keeps an EventSource; after a change we tell them to fetch their view again.
const clients = new Set()
const changed = () => { for (const res of clients) res.write('event: change\ndata: {}\n\n') }
// after a change: tell every tab, and answer with this person's fresh view
const ok = async (req, res, extra = {}) => {
  changed()
  try { res.json({ ...extra, state: await view(await meOf(req)) }) }
  catch (e) { console.error(e); if (!res.headersSent) res.status(500).json({ error: 'Saved, but could not load the latest data. Refresh the page.' }) }
}

// wrap async route handlers so thrown errors become JSON responses
const r = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

// ---------- auth ----------
const tries = new Map()
const limit = req => { const ip = req.ip, now = Date.now(), t = (tries.get(ip) || []).filter(x => now - x < 6e4); if (t.length >= 20) throw fail(429, 'Too many attempts. Wait a minute and try again.'); tries.set(ip, [...t, now]) }

app.post('/api/auth/login', r(async (req, res) => {
  limit(req)
  const email = str(req.body.email), role = req.body.role
  const all = await User.findAll({ where: byEmail(email) }), u = all.find(u => u.role === role), other = all[0]
  if (!u && other) throw fail(400, other.role === 'seeker' ? "This is a job seeker account. Choose I'm looking for work to log in." : "This is a hiring account. Choose I'm hiring to log in.")
  if (!u) throw fail(400, 'No account uses that email yet. Sign up with it below.')
  if (!check(String(req.body.password || ''), u.password)) throw fail(400, 'That password is not right. Check it and try again.')
  if (u.passkey) {
    if (!req.body.passkey) return res.json({ need: 'passkey' })
    if (!check(normKey(req.body.passkey), u.passkey)) throw fail(400, 'That passkey is not right. It looks like DL-XXXX-XXXX-XXXX.')
  }
  setSession(req, res, u.id); res.json({ state: await view(u) })
}))

app.post('/api/auth/signup', r(async (req, res) => {
  limit(req)
  const b = req.body, role = b.role === 'provider' ? 'provider' : 'seeker'
  const name = str(b.name, 60), email = str(b.email, 120), password = String(b.password || '')
  if (!name) throw fail(400, 'Add your name.')
  if (!/^\S+@\S+\.\S+$/.test(email)) throw fail(400, 'Enter a valid email.')
  if (password.length < 8) throw fail(400, 'Use at least 8 characters for your password.')
  const taken = await User.findOne({ where: byEmail(email) })
  if (taken) throw fail(409, `That email already has a ${taken.role === 'seeker' ? 'job seeker' : 'hiring'} account. Log in with it, or use another email.`)
  const u = { id: uid('u'), role, name, email, password: hash(password) }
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
  const row = await User.create(u)
  setSession(req, res, row.id); changed(); res.status(201).json({ state: await view(row) })
}))

app.post('/api/auth/logout', r(async (req, res) => { setSession(req, res, null); res.json({ state: await view(null) }) }))

// ---------- forgot password ----------
// 1. /forgot emails a 6-digit code. 2. /reset/verify checks it (so the page can move on). 3. /reset checks it again and sets the new password.
const CODE_MINUTES = 10, MAX_TRIES = 5

app.post('/api/auth/forgot', r(async (req, res) => {
  limit(req)
  const email = str(req.body.email, 120)
  if (!/^\S+@\S+\.\S+$/.test(email)) throw fail(400, 'Enter a valid email.')
  // the same answer whether or not the account exists, so this can't be used to find out who has an account
  const answer = { ok: true, message: `If ${email} has a DrukLink account, we've sent a 6-digit code to it. Check your inbox and spam folder.` }
  const u = await User.findOne({ where: byEmail(email) })
  if (!u) return res.json(answer)
  const now = Date.now(), last = await ResetCode.findByPk(u.id)
  if (last && now - last.createdAt < 60e3) return res.json(answer) // one email a minute per account
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0')
  await ResetCode.upsert({ userId: u.id, codeHash: hash(code), expiresAt: now + CODE_MINUTES * 60e3, createdAt: now, tries: 0 }) // a new code replaces the old one
  try { await sendMail({ to: u.email, name: u.name, ...resetEmail(u.name, code, CODE_MINUTES) }) }
  catch (e) { console.error('Could not send the reset email:', e.message); await ResetCode.destroy({ where: { userId: u.id } }); throw fail(502, "We couldn't send the email just now. Try again in a few minutes.") }
  res.json(answer)
}))

// checks email + code; every guess uses up one of the 5 tries before it is checked (saved at once, never rolled back)
async function checkCode(req) {
  const email = str(req.body.email, 120), code = String(req.body.code || '').replace(/\D/g, '')
  const u = email && await User.findOne({ where: byEmail(email) })
  const row = u && await ResetCode.findByPk(u.id)
  if (!row || row.expiresAt <= Date.now()) throw fail(400, 'This code has expired. Ask for a new one.')
  // count the try in one UPDATE, so guesses sent at the same time can't all see the same count
  const [rows] = await sequelize.query('UPDATE reset_codes SET tries = tries + 1 WHERE user_id = :id RETURNING tries', { replacements: { id: u.id } })
  const tries = rows[0]?.tries ?? MAX_TRIES + 1
  if (tries > MAX_TRIES) { await ResetCode.destroy({ where: { userId: u.id } }); throw fail(400, 'Too many wrong codes. Ask for a new one.') }
  if (code.length !== 6 || !check(code, row.codeHash)) {
    const left = MAX_TRIES - tries
    if (left <= 0) { await ResetCode.destroy({ where: { userId: u.id } }); throw fail(400, 'Too many wrong codes. Ask for a new one.') }
    throw fail(400, `That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.`)
  }
  // right code: give the try back, so checking it and then saving the password don't use up two
  await sequelize.query('UPDATE reset_codes SET tries = tries - 1 WHERE user_id = :id', { replacements: { id: u.id } })
  return u
}

app.post('/api/auth/reset/verify', r(async (req, res) => { limit(req); await checkCode(req); res.json({ ok: true }) }))

app.post('/api/auth/reset', r(async (req, res) => {
  limit(req)
  const password = String(req.body.password || '')
  if (password.length < 8) throw fail(400, 'Use at least 8 characters for your password.')
  const u = await checkCode(req)
  // the code works once: only the request that deletes it may change the password
  const role = await sequelize.transaction(async transaction => {
    if (!(await ResetCode.destroy({ where: { userId: u.id }, transaction }))) throw fail(400, 'This code has expired. Ask for a new one.')
    await u.update({ password: hash(password) }, { transaction })
    return u.role
  })
  // not logged in automatically: guests with a plan still need their passkey, so everyone logs in as usual
  setSession(req, res, null); res.json({ ok: true, role })
}))

// ---------- reading ----------
app.get('/api/health', r(async (req, res) => { await sequelize.query('SELECT 1'); res.json({ ok: true }) }))
app.get('/api/state', r(async (req, res) => res.json({ state: await view(await meOf(req)) })))

app.get('/api/events', (req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
  res.write('retry: 3000\n\n'); clients.add(res)
  const ping = setInterval(() => res.write(': ping\n\n'), 25000)
  req.on('close', () => { clearInterval(ping); clients.delete(res) })
})

// ---------- profile ----------
app.patch('/api/me', r(async (req, res) => {
  const me = await need(req), b = req.body, p = {}
  for (const k of ['name', 'headline', 'about', 'industry', 'teamSize', 'resumeName']) if (k in b) p[k] = str(b[k], k === 'about' ? 400 : 60)
  if ('name' in p && !p.name) throw fail(400, 'Your name cannot be empty.')
  if ('location' in b && LOCATIONS.includes(b.location)) p.location = b.location
  if ('alerts' in b && ['Instant', 'Daily', 'Weekly', 'Off'].includes(b.alerts)) p.alerts = b.alerts
  if ('skills' in b && Array.isArray(b.skills)) p.skills = [...new Set(b.skills.map(s => str(s, 24)).filter(Boolean))].slice(0, 8)
  if ('email' in b) {
    const e = str(b.email, 120); if (!/^\S+@\S+\.\S+$/.test(e)) throw fail(400, 'Enter a valid email.')
    if (await User.findOne({ where: { [Op.and]: [byEmail(e), { id: { [Op.ne]: me.id } }] } })) throw fail(409, 'Another account already uses that email.')
    p.email = e
  }
  await me.update(p); ok(req, res)
}))

app.post('/api/me/saved/:jobId', r(async (req, res) => {
  const me = await need(req), id = req.params.jobId
  if (!(await Job.findByPk(id))) throw fail(404, 'That job no longer exists.')
  const on = !me.saved.includes(id)
  await me.update({ saved: on ? [...me.saved, id] : me.saved.filter(x => x !== id) }); if (on) await logIt(me.id, 'save', id)
  ok(req, res)
}))

// one 'opened' per job per day, so reopening the same job doesn't inflate the graph
app.post('/api/jobs/:id/view', r(async (req, res) => {
  const me = await need(req), id = req.params.id, today = new Date(); today.setHours(0, 0, 0, 0)
  if (!(await Activity.findOne({ where: { u: me.id, k: 'view', job: id, at: { [Op.gte]: today.getTime() } } }))) await logIt(me.id, 'view', id)
  res.json({ state: await view(me) })
}))

// ---------- plans ----------
app.post('/api/subscribe', r(async (req, res) => {
  const me = await need(req, 'provider')
  if (me.kind !== 'guest') throw fail(400, 'Plans are for guest accounts.')
  const plan = PLANS.find(p => p.id === req.body.planId); if (!plan) throw fail(400, 'Choose a plan.')
  const paidWith = PAY_APPS.includes(req.body.paidWith) ? req.body.paidWith : PAY_APPS[0]
  // Payment is simulated in this prototype. Connect a real gateway (e.g. RMA payment gateway) here.
  const key = newPasskey()
  await me.update({ passkey: hash(key), plan: { id: plan.id, name: plan.name, price: plan.price, per: plan.per, paidWith, ref: 'DL-PAY-' + Date.now().toString(36).toUpperCase(), at: new Date().toISOString().slice(0, 10) } })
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
const ownJob = async (me, id) => { const j = await Job.findByPk(id); if (!j) throw fail(404, 'That job no longer exists.'); if (j.providerId !== me.id) throw fail(403, 'That is not your job.'); return j }

app.post('/api/jobs', r(async (req, res) => {
  const me = await need(req, 'provider'); paid(me)
  const j = jobFields(req.body, { category: 'Design', type: 'Full-time', location: 'Thimphu', requirements: [], applyBy: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10) })
  if (!j.title || !j.salary || !j.description) throw fail(400, 'Add a title, pay and description before posting.')
  const job = await Job.create({ ...j, id: uid('j'), company: me.name, providerId: me.id, status: 'Live', views: 0 })
  ok(req, res, { job: plain(job) })
}))
app.patch('/api/jobs/:id', r(async (req, res) => { const me = await need(req, 'provider'); paid(me); const j = await ownJob(me, req.params.id); const p = jobFields(req.body); if (p.title === '') throw fail(400, 'A job needs a title.'); await j.update(p); ok(req, res) }))
// deleting a job also deletes its applications (ON DELETE CASCADE in Postgres)
app.delete('/api/jobs/:id', r(async (req, res) => { const me = await need(req, 'provider'); paid(me); const j = await ownJob(me, req.params.id); await j.destroy(); ok(req, res) }))

// ---------- applications ----------
app.post('/api/apps', r(async (req, res) => {
  const me = await need(req, 'seeker'), job = await Job.findByPk(req.body.jobId)
  if (!job) throw fail(404, 'That job no longer exists.')
  if (job.status !== 'Live') throw fail(400, 'This role is closed.')
  if (await Application.findOne({ where: { jobId: job.id, seekerId: me.id } })) throw fail(409, 'You already applied for this role.')
  await Application.create({ id: uid('a'), jobId: job.id, seekerId: me.id, name: me.name, email: me.email, loc: me.location, exp: me.headline || 'New on DrukLink', skills: me.skills, note: str(req.body.note, 400), resume: me.resumeName || '', status: 'New', at: Date.now() })
  await logIt(me.id, 'apply', job.id); await pushNote(job.providerId, `${me.name} applied for ${job.title}`, '#/app/applicants')
  ok(req, res)
}))
app.delete('/api/apps/:id', r(async (req, res) => { const me = await need(req, 'seeker'), a = await Application.findByPk(req.params.id); if (!a || a.seekerId !== me.id) throw fail(404, 'Application not found.'); await a.destroy(); ok(req, res) }))
app.patch('/api/apps/:id', r(async (req, res) => {
  const me = await need(req, 'provider'); paid(me)
  const a = await Application.findByPk(req.params.id); if (!a) throw fail(404, 'Application not found.')
  const job = await ownJob(me, a.jobId), status = req.body.status
  if (!STAGES.includes(status)) throw fail(400, 'Unknown stage.')
  if (a.status !== status) { await a.update({ status }); await pushNote(a.seekerId, `${job.title}: your application is now ${status.toLowerCase()}`, '#/app/applications') }
  ok(req, res)
}))

// ---------- chat ----------
app.post('/api/messages', r(async (req, res) => {
  const me = await need(req); paid(me)
  const to = str(req.body.to, 120), body = str(req.body.body, 2000), img = req.body.img
  const who = contactsOf({ me: plain(me), ...(await scope(plain(me))) }).get(to)
  if (!who) throw fail(403, me.role === 'seeker' ? 'Apply for one of their jobs to message this employer.' : 'You can message people who applied to your jobs.')
  if (img !== undefined && img !== null) {
    if (typeof img !== 'string' || !/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(img)) throw fail(400, 'That photo type is not supported.')
    if (img.length > 2e6) throw fail(400, 'That photo is too large.')
  }
  if (!body && !img) throw fail(400, 'Write a message or attach a photo.')
  const at = Date.now()
  await Message.create({ id: uid('m'), from: me.id, to, fromName: me.name, toName: who.name, subject: '', body, img: img || null, jobId: who.jobId || null, date: new Date(at).toISOString().slice(0, 10), ts: at })
  // one "new message" note per conversation: replace the unread one
  await Notification.destroy({ where: { chat: me.id, to, read: false } })
  await pushNote(to, `New message from ${me.name}`, '#/app/inbox?to=' + encodeURIComponent(me.id), { chat: me.id })
  ok(req, res)
}))
// opened a chat: everything in it so far counts as read
app.post('/api/seen', r(async (req, res) => {
  const me = await need(req), other = str(req.body.other, 120), at = Math.min(+req.body.at || 0, Date.now())
  const cur = await ChatSeen.findOne({ where: { userId: me.id, otherId: other } })
  if (!cur) await ChatSeen.create({ userId: me.id, otherId: other, at }); else if (at > cur.at) await cur.update({ at })
  await Notification.update({ read: true }, { where: { to: me.id, chat: other } })
  ok(req, res)
}))
app.post('/api/notes/read', r(async (req, res) => {
  const me = await need(req), id = req.body.id
  await Notification.update({ read: true }, { where: { to: me.id, ...(id !== 'all' && { id: String(id) }) } })
  ok(req, res)
}))

// ---------- demo ----------
app.post('/api/reset', r(async (req, res) => {
  if (!ALLOW_RESET) throw fail(403, 'Resetting is turned off on this server.')
  await need(req); await resetDemo(); setSession(req, res, null); changed(); res.json({ state: await view(null) })
}))

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }))
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That is too large to send.' })
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request.' })
  if (err instanceof UniqueConstraintError) return res.status(409).json({ error: 'That already exists.' })
  if (err instanceof ValidationError) return res.status(400).json({ error: err.errors?.[0]?.message || 'Some details are not valid.' })
  if (!err.status) console.error(err)
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Something went wrong on the server.' })
})

// ---------- the React app (after `npm run build`) ----------
if (fs.existsSync(path.join(CLIENT, 'index.html'))) {
  app.use(express.static(CLIENT, { index: false, maxAge: '1h' }))
  app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(CLIENT, 'index.html')))
}

// connect to the database first, then start taking requests
try {
  await connect()
  console.log('Connected to PostgreSQL')
  if (!mailReady()) console.log('Email is off (no GMAIL_RELAY_URL / GMAIL_RELAY_SECRET): password reset codes are printed here instead of emailed.')
} catch (e) {
  console.error('Could not connect to the database:', e.message)
  process.exit(1)
}
const server = app.listen(PORT, () => console.log(`DrukLink API on http://localhost:${PORT}` + (fs.existsSync(CLIENT) ? ' (also serving the built React app)' : '')))
const stop = async () => { server.close(); await sequelize.close().catch(() => {}); process.exit(0) }
process.on('SIGINT', stop); process.on('SIGTERM', stop)
