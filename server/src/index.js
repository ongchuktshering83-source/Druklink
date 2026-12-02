// FILE: server/src/index.js
// PURPOSE: the main server file. It starts the server and lists every web address (called a 'route') that the website can ask for data.
// Built with Node.js (runs JavaScript on the server), Express (handles web addresses) and Sequelize (talks to the database).
// It answers addresses starting with /api, sends live updates to open pages, and on Render it also sends the website files.
//
// How it works: the browser asks for e.g. POST /api/auth/login -> the matching app.post(...) below runs ->
// it reads or saves data in the database -> it answers with data in JSON format (res.json). Errors are handled at the bottom of this file.

// Express = the tool that runs our web server and matches web addresses like /api/jobs
import express from 'express'
// Node built-ins: file paths, and reading files from disk
import path from 'node:path'
import fs from 'node:fs'
// from Sequelize: Op = search helpers (in, or, not equal...), and two error types we turn into friendly messages
import { Op, UniqueConstraintError, ValidationError } from 'sequelize'
// our database helpers: connect at start-up, reset demo data, and the data folder
import { connect, resetDemo, DATA_DIR } from './db.js'
// Node's security tools (used here to make random reset codes)
import crypto from 'node:crypto'
// the database connection and all table definitions
import { sequelize, User, Job, Application, Message, Notification, Activity, ChatSeen, ResetCode } from './models/index.js'
// security helpers: scrambling/checking passwords, login cookie, passkeys
import { hash, check, initSecret, userIdOf, setSession, newPasskey, normKey } from './auth.js'
// email helpers for the forgot-password code
import { sendMail, resetEmail, mailReady } from './mail.js'
// fixed lists shared with the React app (colleges, plans, dzongkhags, job categories...)
import { COLLEGES, HIRERS, PLANS, PAY_APPS, LOCATIONS, CATEGORIES, TYPES, STAGES } from '../../shared/constants.js'
// works out who a person is allowed to chat with (shared with the React app)
import { contactsOf } from '../../shared/chat.js'

// which port (door number) to use: --port first (used by npm run dev), then the PORT setting (set by Render), otherwise 5300
// process.argv = the words typed after 'node' in the terminal; find '--port' and take the number after it
const arg = process.argv.indexOf('--port'), PORT = (arg > 0 && process.argv[arg + 1]) || process.env.PORT || 5300
// the folder where `npm run build` puts the finished React site
const CLIENT = path.resolve(import.meta.dirname, '../../client/dist')
// "Reset demo data" is allowed unless the ALLOW_RESET setting is exactly "false"
const ALLOW_RESET = process.env.ALLOW_RESET !== 'false'
// load (or create) the secret key used to sign login cookies
initSecret(DATA_DIR)

// create the Express web server
const app = express()
// don't tell visitors which tool we use (a small safety habit)
app.disable('x-powered-by')
// Render passes visitors' requests through its own server first; this lets us still see each visitor's real address (needed for the login limit)
app.set('trust proxy', 1)
// read data sent in JSON format into req.body (up to 3 MB, enough for a chat photo)
app.use(express.json({ limit: '3mb' }))

// ---------- helpers ----------
// uid('j'): make a new unique id like 'jmx4v8k2a1b' from a letter + the current time + 3 random characters
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)
// fail(400, 'message'): make an error with a status number (e.g. 400 = bad request). `throw fail(...)` stops and sends that error back
const fail = (status, error) => Object.assign(new Error(error), { status })
// str(v, max): clean typed input: turn it into text (empty if missing), remove spaces at the ends, cut it to max letters
const str = (v, max = 200) => String(v ?? '').trim().slice(0, max)
// plain(row): turn a database row into a normal JavaScript object (?. means: do nothing if there's no row)
const plain = row => row?.get({ plain: true })
// COLLEGES is a list of [group, [colleges]]; flatMap turns it into one simple list of all college names
const COLLEGE_LIST = COLLEGES.flatMap(([, cs]) => cs)
// byEmail(email): a search rule 'email matches, ignoring capital letters'
const byEmail = email => sequelize.where(sequelize.fn('lower', sequelize.col('email')), email.toLowerCase())
// meOf(req): the logged-in person's details for this request, or null if nobody is logged in
const meOf = async req => { const id = userIdOf(req); return id ? User.findByPk(id) : null }
// need(req, role): like meOf, but the person MUST be logged in (error 401 if not), and must have the right role if one is given (error 403)
const need = async (req, role) => {
  // findByPk = find a row by its main id
  const me = await meOf(req); if (!me) throw fail(401, 'Please log in.')
  if (role && me.role !== role) throw fail(403, role === 'seeker' ? 'Only job seekers can do that.' : 'Only hiring accounts can do that.')
  return me
}
// a guest without a plan can browse but not act
// 402 = 'payment required'; when the website gets this, it shows the plans
const paid = me => { if (me.kind === 'guest' && !me.plan) throw fail(402, 'Pick a plan to do that. Guest accounts can only browse.') }
// notes go to real accounts only (sample employers like co:Himalaya Builders have none)
// pushNote(to, text, href): add a notification for user `to`; ...extra adds any extra details (e.g. who sent a chat)
const pushNote = (to, text, href, extra = {}) => to && !to.startsWith('co:') ? Notification.create({ id: uid('n'), to, text, href, ...extra }) : null
// logIt(user, kind, job): record an action (view/save/apply) with the current time, for the charts
const logIt = (u, k, job) => Activity.create({ u, k, job, at: Date.now() })
// newest first; demo rows are all inserted together, so fall back to n1 < n2 < n10 order
// sort order: newest first (to the second), then shorter id first, then by id
const newest = [[sequelize.fn('date_trunc', 'second', sequelize.col('created_at')), 'DESC'], [sequelize.fn('length', sequelize.col('id')), 'ASC'], ['id', 'ASC']]

// Database searches for one person, written so they can all run at the same time.
// The database is far away (Neon, in another country), so it's faster to ask everything at once than one by one.
const q = me => {
  // the user id made safe before putting it inside a database command (stops a hacker trick called 'SQL injection')
  const id = sequelize.escape(me.id)
  // a piece of database command meaning 'the ids of the jobs this person posted'
  const myJobs = sequelize.literal(`(SELECT id FROM jobs WHERE provider_id = ${id})`)
  // people this person may chat with: the other side of their applications, plus anyone in their messages
  // job seeker: the employers of jobs they applied to; employer: the people who applied to their jobs.
  // UNION adds everyone they have sent a message to or got one from
  const people = sequelize.literal(me.role === 'seeker'
    ? `(SELECT provider_id FROM jobs WHERE id IN (SELECT job_id FROM applications WHERE seeker_id = ${id}) UNION SELECT from_id FROM messages WHERE to_id = ${id} UNION SELECT to_id FROM messages WHERE from_id = ${id})`
    : `(SELECT seeker_id FROM applications WHERE job_id IN (SELECT id FROM jobs WHERE provider_id = ${id}) UNION SELECT from_id FROM messages WHERE to_id = ${id} UNION SELECT to_id FROM messages WHERE from_id = ${id})`)
  // three functions; each one runs its search when called
  return {
    // applications: a seeker sees their own; an employer sees those for their jobs. Newest first.
    apps: () => Application.findAll({ where: me.role === 'seeker' ? { seekerId: me.id } : { jobId: { [Op.in]: myJobs } }, order: [['at', 'DESC']] }),
    // messages they sent or received, newest first
    msgs: () => Message.findAll({ where: { [Op.or]: [{ from: me.id }, { to: me.id }] }, order: [['ts', 'DESC']] }),
    // the people above, but only their id, name, role and email (never passwords)
    people: () => User.findAll({ where: { id: { [Op.in]: people } }, attributes: ['id', 'name', 'role', 'email'] }),
  }
}
// all jobs, newest first, as plain objects (everyone can see every job)
const allJobs = async () => (await Job.findAll({ order: newest })).map(plain)

// the jobs, applications and messages one person is involved in
async function scope(me) {
  // Promise.all starts the three searches together and waits until all of them are done
  const s = q(me), [jobs, apps, msgs] = await Promise.all([allJobs(), s.apps(), s.msgs()])
  return { jobs, apps: apps.map(plain), msgs: msgs.map(plain) }
}

// What one person is allowed to see. Never sends scrambled passwords or passkeys.
// This bundle of data (called the 'state') is what the website receives after every request.
async function view(meRow) {
  const me = plain(meRow)
  // not logged in: only the job list, everything else empty
  if (!me) return { me: null, users: [], jobs: await allJobs(), apps: [], msgs: [], notes: [], log: [], seen: {} }
  const s = q(me)
  // run all 7 searches together (one wait instead of seven)
  const [jobs, apps, msgs, people, notes, log, seen] = await Promise.all([
    allJobs(), s.apps(), s.msgs(), s.people(),
    // their latest 100 notifications
    Notification.findAll({ where: { to: me.id }, order: newest, limit: 100 }),
    // their activity, oldest first (for the charts)
    Activity.findAll({ where: { u: me.id }, order: [['at', 'ASC']] }),
    // when they last opened each chat
    ChatSeen.findAll({ where: { userId: me.id } }),
  ])
  // take password and passkey OUT of their own profile (self = everything else), so they never leave the server
  const { password, passkey, ...self } = me
  return {
    // their id; users = themselves (plus 'do they have a passkey?') and the people they can chat with; plus jobs, applications, messages
    me: me.id, users: [{ ...self, hasPasskey: !!passkey }, ...people.map(plain).filter(u => u.id !== me.id)], jobs, apps: apps.map(plain), msgs: msgs.map(plain),
    // notifications, activity, and 'seen' (when they last opened each chat)
    notes: notes.map(plain), log: log.map(plain), seen: { [me.id]: Object.fromEntries(seen.map(s => [s.otherId, s.at])) },
  }
}

// Live updates: every open page keeps a connection to the server; after a change we tell them all to fetch fresh data.
// clients = the connection of every open browser tab (a Set = a list with no repeats)
const clients = new Set()
// changed(): send a 'change' message to every open tab (in the special text format these live connections use)
const changed = () => { for (const res of clients) res.write('event: change\ndata: {}\n\n') }
// after a change: tell every tab, and answer with this person's fresh data
const ok = async (req, res, extra = {}) => {
  changed()
  // answer with the fresh data (plus any extra details, e.g. a new passkey)
  try { res.json({ ...extra, state: await view(await meOf(req)) }) }
  // if loading the fresh data fails, the change was still saved: say so (500 = server error)
  catch (e) { console.error(e); if (!res.headersSent) res.status(500).json({ error: 'Saved, but could not load the latest data. Refresh the page.' }) }
}

// a wrapper so that if a route hits an error, it is sent back as a proper error message instead of crashing
// r(fn): runs fn; if it fails, it passes the error to the error handler at the bottom of this file (next)
const r = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

// ---------- auth ----------
// tries: for each visitor's internet address (IP), the times of their recent login/sign-up attempts
const tries = new Map()
// limit(req): allow at most 20 attempts per visitor per minute (6e4 = 60,000 milliseconds), to slow down password guessing; 429 = too many requests
const limit = req => { const ip = req.ip, now = Date.now(), t = (tries.get(ip) || []).filter(x => now - x < 6e4); if (t.length >= 20) throw fail(429, 'Too many attempts. Wait a minute and try again.'); tries.set(ip, [...t, now]) }

// LOG IN. The browser sends: { email, role, password, passkey (only sometimes) }
app.post('/api/auth/login', r(async (req, res) => {
  limit(req)
  // the email typed, and which tab they chose ("seeker" or "provider")
  const email = str(req.body.email), role = req.body.role
  // find accounts with that email; u = the one with the chosen role; other = any account with that email
  const all = await User.findAll({ where: byEmail(email) }), u = all.find(u => u.role === role), other = all[0]
  // the email exists but under the other role: tell them which tab to choose
  if (!u && other) throw fail(400, other.role === 'seeker' ? "This is a job seeker account. Choose I'm looking for work to log in." : "This is a hiring account. Choose I'm hiring to log in.")
  // no account at all
  if (!u) throw fail(400, 'No account uses that email yet. Sign up with it below.')
  // check the typed password against the saved scrambled one
  if (!check(String(req.body.password || ''), u.password)) throw fail(400, 'That password is not right. Check it and try again.')
  // guests with a plan must also give their passkey
  if (u.passkey) {
    // not typed yet: ask the page to show the passkey field
    if (!req.body.passkey) return res.json({ need: 'passkey' })
    if (!check(normKey(req.body.passkey), u.passkey)) throw fail(400, 'That passkey is not right. It looks like DL-XXXX-XXXX-XXXX.')
  }
  // all good: set the login cookie and send their data
  setSession(req, res, u.id); res.json({ state: await view(u) })
}))

// SIGN UP. The browser sends: { name, email, password, role, plus college (job seekers) or kind/regNo/tpn/location (hiring) }
app.post('/api/auth/signup', r(async (req, res) => {
  limit(req)
  // b = what the form sent; role is "provider" only if they chose it, otherwise "seeker"
  const b = req.body, role = b.role === 'provider' ? 'provider' : 'seeker'
  // cleaned name, email, and the password as text
  const name = str(b.name, 60), email = str(b.email, 120), password = String(b.password || '')
  // check the inputs; each failure stops here with a message (400 = bad request)
  if (!name) throw fail(400, 'Add your name.')
  // this pattern (a 'regular expression') checks the email looks like something@something.something
  if (!/^\S+@\S+\.\S+$/.test(email)) throw fail(400, 'Enter a valid email.')
  if (password.length < 8) throw fail(400, 'Use at least 8 characters for your password.')
  // one account per email (409 = conflict, it already exists)
  const taken = await User.findOne({ where: byEmail(email) })
  if (taken) throw fail(409, `That email already has a ${taken.role === 'seeker' ? 'job seeker' : 'hiring'} account. Log in with it, or use another email.`)
  // the new user's basic details; the password is saved scrambled
  const u = { id: uid('u'), role, name, email, password: hash(password) }
  if (role === 'seeker') {
    // job seekers must pick a college from our list
    const college = str(b.college); if (!COLLEGE_LIST.includes(college)) throw fail(400, 'Choose your college from the list.')
    // college names end with ", Town": use that town as their location if it's a known dzongkhag
    const town = LOCATIONS.find(l => college.endsWith(', ' + l))
    // add college, a headline like "Student · Royal Thimphu College", and the location (only if found)
    Object.assign(u, { college, headline: 'Student · ' + college.split(',')[0], ...(town && { location: town }) })
  } else {
    // hiring account type: company, business or guest (default company)
    const kind = b.kind in HIRERS ? b.kind : 'company'; u.kind = kind
    // companies and businesses must give a registration number; guests don't
    if (kind !== 'guest') {
      // cleaned, upper-case registration number and TPN
      const regNo = str(b.regNo, 20).toUpperCase(), tpn = str(b.tpn, 12).toUpperCase()
      // registration number: 4-20 letters, digits, - or /
      if (!/^[A-Z0-9\-/]{4,20}$/.test(regNo)) throw fail(400, HIRERS[kind].reg + ': use 4 to 20 letters or numbers.')
      // TPN is optional, but if given: 6-12 letters or digits
      if (tpn && !/^[A-Z0-9]{6,12}$/.test(tpn)) throw fail(400, 'TPN: use 6 to 12 letters or numbers.')
      // save them, and the dzongkhag (Thimphu if the one sent isn't in our list)
      Object.assign(u, { regNo, tpn, location: LOCATIONS.includes(b.location) ? b.location : 'Thimphu' })
    }
  }
  // insert the new user into the database
  const row = await User.create(u)
  // log them in straight away, tell other tabs, and answer 201 (= created) with their data
  setSession(req, res, row.id); changed(); res.status(201).json({ state: await view(row) })
}))

// LOG OUT: clear the cookie and send the logged-out view
app.post('/api/auth/logout', r(async (req, res) => { setSession(req, res, null); res.json({ state: await view(null) }) }))

// ---------- forgot password ----------
// 1. /forgot emails a 6-digit code. 2. /reset/verify checks it (so the page can go on). 3. /reset checks it again and saves the new password.
// a code lasts 10 minutes and allows 5 tries
const CODE_MINUTES = 10, MAX_TRIES = 5

// STEP 1: send a code. The browser sends: { email }
app.post('/api/auth/forgot', r(async (req, res) => {
  limit(req)
  const email = str(req.body.email, 120)
  if (!/^\S+@\S+\.\S+$/.test(email)) throw fail(400, 'Enter a valid email.')
  // the same answer whether or not the account exists, so this can't be used to find out who has an account
  const answer = { ok: true, message: `If ${email} has a DrukLink account, we've sent a 6-digit code to it. Check your inbox and spam folder.` }
  // no account with that email: give the same answer, but send nothing
  const u = await User.findOne({ where: byEmail(email) })
  if (!u) return res.json(answer)
  // look up their existing code (if any)
  const now = Date.now(), last = await ResetCode.findByPk(u.id)
  if (last && now - last.createdAt < 60e3) return res.json(answer) // one email a minute per account
  // a random number from 0 to 999999, with zeros in front to make 6 digits (e.g. 42 -> '000042'); randomInt can't be predicted
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0')
  // save the SCRAMBLED code and when it runs out; upsert = add it, or replace the old one if there is one
  await ResetCode.upsert({ userId: u.id, codeHash: hash(code), expiresAt: now + CODE_MINUTES * 60e3, createdAt: now, tries: 0 }) // a new code replaces the old one
  // email the code; if sending fails, delete the code and ask the user to try later (502 = the email service failed)
  try { await sendMail({ to: u.email, name: u.name, ...resetEmail(u.name, code, CODE_MINUTES) }) }
  catch (e) { console.error('Could not send the reset email:', e.message); await ResetCode.destroy({ where: { userId: u.id } }); throw fail(502, "We couldn't send the email just now. Try again in a few minutes.") }
  res.json(answer)
}))

// checks email + code. Every guess uses up one of the 5 tries before it is checked (and that count can't be undone)
// gives back the user when the code is right; otherwise stops with an error
async function checkCode(req) {
  // the email, and the code with anything that isn't a digit removed
  const email = str(req.body.email, 120), code = String(req.body.code || '').replace(/\D/g, '')
  // find the user, then their open code
  const u = email && await User.findOne({ where: byEmail(email) })
  const row = u && await ResetCode.findByPk(u.id)
  // no code or too old
  if (!row || row.expiresAt <= Date.now()) throw fail(400, 'This code has expired. Ask for a new one.')
  // add 1 to the tries in a single database step, so guesses sent at the same moment can't all slip through
  // :id is filled in safely by `replacements`; RETURNING gives back the new number of tries
  const [rows] = await sequelize.query('UPDATE reset_codes SET tries = tries + 1 WHERE user_id = :id RETURNING tries', { replacements: { id: u.id } })
  const tries = rows[0]?.tries ?? MAX_TRIES + 1
  // more than 5 tries: delete the code
  if (tries > MAX_TRIES) { await ResetCode.destroy({ where: { userId: u.id } }); throw fail(400, 'Too many wrong codes. Ask for a new one.') }
  // wrong code (not 6 digits, or doesn't match the scrambled one)
  if (code.length !== 6 || !check(code, row.codeHash)) {
    const left = MAX_TRIES - tries
    // that was the last try: delete the code
    if (left <= 0) { await ResetCode.destroy({ where: { userId: u.id } }); throw fail(400, 'Too many wrong codes. Ask for a new one.') }
    // otherwise say how many tries are left ("1 try" / "3 tries")
    throw fail(400, `That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.`)
  }
  // right code: give the try back, so checking it and then saving the password don't use up two
  await sequelize.query('UPDATE reset_codes SET tries = tries - 1 WHERE user_id = :id', { replacements: { id: u.id } })
  return u
}

// STEP 2: is this code right? (if so, the page moves on to 'choose a new password'). The browser sends: { email, code }
app.post('/api/auth/reset/verify', r(async (req, res) => { limit(req); await checkCode(req); res.json({ ok: true }) }))

// STEP 3: save the new password. The browser sends: { email, code, password }
app.post('/api/auth/reset', r(async (req, res) => {
  limit(req)
  const password = String(req.body.password || '')
  if (password.length < 8) throw fail(400, 'Use at least 8 characters for your password.')
  // check the code again (never trust that step 2 happened)
  const u = await checkCode(req)
  // the code works only once: only the request that manages to delete it may change the password
  // transaction: deleting the code and saving the password happen together, or not at all
  const role = await sequelize.transaction(async transaction => {
    // destroy tells us how many rows it deleted; 0 means another request already used this code
    if (!(await ResetCode.destroy({ where: { userId: u.id }, transaction }))) throw fail(400, 'This code has expired. Ask for a new one.')
    // save the new password (scrambled)
    await u.update({ password: hash(password) }, { transaction })
    return u.role
  })
  // not logged in automatically: guests with a plan still need their passkey, so everyone logs in as usual
  setSession(req, res, null); res.json({ ok: true, role })
}))

// ---------- reading ----------
// health check: Render calls this to check the server and database are working
app.get('/api/health', r(async (req, res) => { await sequelize.query('SELECT 1'); res.json({ ok: true }) }))
// the website calls this when it opens, to get everything the current person may see
app.get('/api/state', r(async (req, res) => res.json({ state: await view(await meOf(req)) })))

// live updates: the browser keeps this connection open, and we send a 'change' message through it whenever data changes
app.get('/api/events', (req, res) => {
  // tell the browser this is a live stream of messages that must not be stored or delayed
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
  // if the connection drops, the browser reconnects after 3 seconds; remember this tab
  res.write('retry: 3000\n\n'); clients.add(res)
  // every 25 seconds send a tiny message so the connection isn't closed for being quiet
  const ping = setInterval(() => res.write(': ping\n\n'), 25000)
  // tab closed: stop the timer and forget the tab
  req.on('close', () => { clearInterval(ping); clients.delete(res) })
})

// ---------- profile ----------
// UPDATE MY PROFILE. The browser sends any of the fields below; only the allowed ones are copied into p
app.patch('/api/me', r(async (req, res) => {
  // me = logged-in user; b = what was sent; p = the changes we accept
  const me = await need(req), b = req.body, p = {}
  // simple text fields: clean them ("about" may be 400 characters, the others 60)
  for (const k of ['name', 'headline', 'about', 'industry', 'teamSize', 'resumeName']) if (k in b) p[k] = str(b[k], k === 'about' ? 400 : 60)
  if ('name' in p && !p.name) throw fail(400, 'Your name cannot be empty.')
  // only accept a location / alert setting from the allowed lists
  if ('location' in b && LOCATIONS.includes(b.location)) p.location = b.location
  if ('alerts' in b && ['Instant', 'Daily', 'Weekly', 'Off'].includes(b.alerts)) p.alerts = b.alerts
  // skills: clean each one, drop empty ones, remove repeats (new Set), keep at most 8
  if ('skills' in b && Array.isArray(b.skills)) p.skills = [...new Set(b.skills.map(s => str(s, 24)).filter(Boolean))].slice(0, 8)
  // changing email: must look valid and not be used by ANOTHER account (Op.ne = not equal to my id)
  if ('email' in b) {
    const e = str(b.email, 120); if (!/^\S+@\S+\.\S+$/.test(e)) throw fail(400, 'Enter a valid email.')
    if (await User.findOne({ where: { [Op.and]: [byEmail(e), { id: { [Op.ne]: me.id } }] } })) throw fail(409, 'Another account already uses that email.')
    p.email = e
  }
  // save the changes and answer with the fresh state
  await me.update(p); ok(req, res)
}))

// SAVE / UNSAVE A JOB (the bookmark button). :jobId in the address is read from req.params
app.post('/api/me/saved/:jobId', r(async (req, res) => {
  const me = await need(req), id = req.params.jobId
  if (!(await Job.findByPk(id))) throw fail(404, 'That job no longer exists.')
  // on = true when it wasn't saved yet (so we are saving it now)
  const on = !me.saved.includes(id)
  // add the id to the list or remove it; record a "save" activity when saving
  await me.update({ saved: on ? [...me.saved, id] : me.saved.filter(x => x !== id) }); if (on) await logIt(me.id, 'save', id)
  ok(req, res)
}))

// count a job as 'opened' once per day, so opening the same job again doesn't make the chart wrong
app.post('/api/jobs/:id/view', r(async (req, res) => {
  // today = midnight at the start of today
  const me = await need(req), id = req.params.id, today = new Date(); today.setHours(0, 0, 0, 0)
  // only record a view if there isn't one for this job since midnight (Op.gte = greater than or equal)
  if (!(await Activity.findOne({ where: { u: me.id, k: 'view', job: id, at: { [Op.gte]: today.getTime() } } }))) await logIt(me.id, 'view', id)
  res.json({ state: await view(me) })
}))

// ---------- plans ----------
// A GUEST BUYS A PLAN. The browser sends: { planId, paidWith }
app.post('/api/subscribe', r(async (req, res) => {
  // only hiring accounts, and only guests
  const me = await need(req, 'provider')
  if (me.kind !== 'guest') throw fail(400, 'Plans are for guest accounts.')
  // find the chosen plan in our list
  const plan = PLANS.find(p => p.id === req.body.planId); if (!plan) throw fail(400, 'Choose a plan.')
  // the payment app they picked (the first one if it isn't in our list)
  const paidWith = PAY_APPS.includes(req.body.paidWith) ? req.body.paidWith : PAY_APPS[0]
  // Payment is only pretend in this student project. A real payment service (e.g. the RMA payment gateway) would go here.
  // make a new passkey; the user sees it once, and only a scrambled copy is saved
  const key = newPasskey()
  // save the scrambled passkey and the plan details (with a made-up payment number and today's date)
  await me.update({ passkey: hash(key), plan: { id: plan.id, name: plan.name, price: plan.price, per: plan.per, paidWith, ref: 'DL-PAY-' + Date.now().toString(36).toUpperCase(), at: new Date().toISOString().slice(0, 10) } })
  // answer with the fresh state plus the passkey (the only time the plain passkey is sent)
  ok(req, res, { passkey: key })
}))

// ---------- jobs ----------
// jobFields(b, base): copy only allowed, cleaned job details from what the browser sent (b) on top of default values (base)
const jobFields = (b, base = {}) => {
  const j = { ...base }
  // text fields, cut to a maximum length
  if ('title' in b) j.title = str(b.title, 80)
  if ('description' in b) j.description = str(b.description, 3000)
  if ('salary' in b) j.salary = str(b.salary, 40)
  // choices: only accepted when they are in our fixed lists
  if ('category' in b && CATEGORIES.includes(b.category)) j.category = b.category
  if ('type' in b && TYPES.includes(b.type)) j.type = b.type
  if ('location' in b && LOCATIONS.includes(b.location)) j.location = b.location
  // the date must look like 2026-12-31
  if ('applyBy' in b && /^\d{4}-\d{2}-\d{2}$/.test(b.applyBy)) j.applyBy = b.applyBy
  if ('status' in b && ['Live', 'Closed'].includes(b.status)) j.status = b.status
  // requirements: clean each line, drop empty ones, keep at most 20
  if ('requirements' in b && Array.isArray(b.requirements)) j.requirements = b.requirements.map(x => str(x, 200)).filter(Boolean).slice(0, 20)
  return j
}
// ownJob(me, id): get a job, but only if it exists (404 = not found) AND belongs to this hiring account (403 = not allowed)
const ownJob = async (me, id) => { const j = await Job.findByPk(id); if (!j) throw fail(404, 'That job no longer exists.'); if (j.providerId !== me.id) throw fail(403, 'That is not your job.'); return j }

// POST A NEW JOB (hiring accounts with a plan)
app.post('/api/jobs', r(async (req, res) => {
  const me = await need(req, 'provider'); paid(me)
  // defaults: Design, Full-time, Thimphu, no requirements, apply-by 30 days from today
  const j = jobFields(req.body, { category: 'Design', type: 'Full-time', location: 'Thimphu', requirements: [], applyBy: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10) })
  if (!j.title || !j.salary || !j.description) throw fail(400, 'Add a title, pay and description before posting.')
  // insert it with a new id, the company name and owner, Live, 0 views
  const job = await Job.create({ ...j, id: uid('j'), company: me.name, providerId: me.id, status: 'Live', views: 0 })
  ok(req, res, { job: plain(job) })
}))
// EDIT A JOB: must be logged in as a paid hiring account that owns the job; take the allowed fields; a title can't be emptied; save
app.patch('/api/jobs/:id', r(async (req, res) => { const me = await need(req, 'provider'); paid(me); const j = await ownJob(me, req.params.id); const p = jobFields(req.body); if (p.title === '') throw fail(400, 'A job needs a title.'); await j.update(p); ok(req, res) }))
// deleting a job also deletes its applications (the database does this by itself)
// DELETE A JOB: same checks as editing, then remove the row
app.delete('/api/jobs/:id', r(async (req, res) => { const me = await need(req, 'provider'); paid(me); const j = await ownJob(me, req.params.id); await j.destroy(); ok(req, res) }))

// ---------- applications ----------
// APPLY FOR A JOB (job seekers). The browser sends: { jobId, note }
app.post('/api/apps', r(async (req, res) => {
  const me = await need(req, 'seeker'), job = await Job.findByPk(req.body.jobId)
  // the job must exist, be open, and they mustn't have applied already
  if (!job) throw fail(404, 'That job no longer exists.')
  if (job.status !== 'Live') throw fail(400, 'This role is closed.')
  if (await Application.findOne({ where: { jobId: job.id, seekerId: me.id } })) throw fail(409, 'You already applied for this role.')
  // save the application with a copy of their profile, their note, and status "New"
  await Application.create({ id: uid('a'), jobId: job.id, seekerId: me.id, name: me.name, email: me.email, loc: me.location, exp: me.headline || 'New on DrukLink', skills: me.skills, note: str(req.body.note, 400), resume: me.resumeName || '', status: 'New', at: Date.now() })
  // record the activity, and notify the employer
  await logIt(me.id, 'apply', job.id); await pushNote(job.providerId, `${me.name} applied for ${job.title}`, '#/app/applicants')
  ok(req, res)
}))
// WITHDRAW AN APPLICATION: only your own (otherwise "not found"), then delete it
app.delete('/api/apps/:id', r(async (req, res) => { const me = await need(req, 'seeker'), a = await Application.findByPk(req.params.id); if (!a || a.seekerId !== me.id) throw fail(404, 'Application not found.'); await a.destroy(); ok(req, res) }))
// MOVE AN APPLICANT TO ANOTHER STAGE (employer). The browser sends: { status }
app.patch('/api/apps/:id', r(async (req, res) => {
  const me = await need(req, 'provider'); paid(me)
  const a = await Application.findByPk(req.params.id); if (!a) throw fail(404, 'Application not found.')
  // the application must be for one of this employer's jobs; the new stage must be in our list
  const job = await ownJob(me, a.jobId), status = req.body.status
  if (!STAGES.includes(status)) throw fail(400, 'Unknown stage.')
  // only if it actually changed: save it and notify the job seeker
  if (a.status !== status) { await a.update({ status }); await pushNote(a.seekerId, `${job.title}: your application is now ${status.toLowerCase()}`, '#/app/applications') }
  ok(req, res)
}))

// ---------- chat ----------
// SEND A MESSAGE. The browser sends: { to, body, img (optional photo) }
app.post('/api/messages', r(async (req, res) => {
  const me = await need(req); paid(me)
  // receiver id, message text (max 2000 characters), and an optional photo
  const to = str(req.body.to, 120), body = str(req.body.body, 2000), img = req.body.img
  // who = the receiver, but only if they are in this person's allowed contacts (see shared/chat.js)
  const who = contactsOf({ me: plain(me), ...(await scope(plain(me))) }).get(to)
  if (!who) throw fail(403, me.role === 'seeker' ? 'Apply for one of their jobs to message this employer.' : 'You can message people who applied to your jobs.')
  // a photo must be a picture written as text (a 'data URL': jpeg/png/webp/gif) and smaller than about 2 MB
  if (img !== undefined && img !== null) {
    if (typeof img !== 'string' || !/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(img)) throw fail(400, 'That photo type is not supported.')
    if (img.length > 2e6) throw fail(400, 'That photo is too large.')
  }
  // there must be text or a photo
  if (!body && !img) throw fail(400, 'Write a message or attach a photo.')
  // save the message with the time now
  const at = Date.now()
  await Message.create({ id: uid('m'), from: me.id, to, fromName: me.name, toName: who.name, subject: '', body, img: img || null, jobId: who.jobId || null, date: new Date(at).toISOString().slice(0, 10), ts: at })
  // one "new message" note per conversation: replace the unread one
  await Notification.destroy({ where: { chat: me.id, to, read: false } })
  // notify the receiver; clicking it opens this chat
  await pushNote(to, `New message from ${me.name}`, '#/app/inbox?to=' + encodeURIComponent(me.id), { chat: me.id })
  ok(req, res)
}))
// opened a chat: everything in it so far counts as read
// The browser sends: { other (the other person), at (time of the newest message they saw) }
app.post('/api/seen', r(async (req, res) => {
  // `at` can't be in the future
  const me = await need(req), other = str(req.body.other, 120), at = Math.min(+req.body.at || 0, Date.now())
  // create the "seen" row, or move it forward (never backwards)
  const cur = await ChatSeen.findOne({ where: { userId: me.id, otherId: other } })
  if (!cur) await ChatSeen.create({ userId: me.id, otherId: other, at }); else if (at > cur.at) await cur.update({ at })
  // mark that chat's notifications as read
  await Notification.update({ read: true }, { where: { to: me.id, chat: other } })
  ok(req, res)
}))
// MARK NOTIFICATIONS AS READ. The browser sends: { id } = one notification, or 'all'
app.post('/api/notes/read', r(async (req, res) => {
  const me = await need(req), id = req.body.id
  // always only my own notifications; add the id condition unless it's "all"
  await Notification.update({ read: true }, { where: { to: me.id, ...(id !== 'all' && { id: String(id) }) } })
  ok(req, res)
}))

// ---------- demo ----------
// RESET DEMO DATA (Profile page): only when allowed and logged in; reload demo data, log out, tell every tab
app.post('/api/reset', r(async (req, res) => {
  if (!ALLOW_RESET) throw fail(403, 'Resetting is turned off on this server.')
  await need(req); await resetDemo(); setSession(req, res, null); changed(); res.json({ state: await view(null) })
}))

// any other /api address that didn't match a route above: 404 not found
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }))
// ERROR HANDLER: every error ends up here (Express knows it's the error handler because it has 4 inputs)
app.use((err, req, res, next) => {
  // the request body was bigger than 3 MB
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That is too large to send.' })
  // the data sent wasn't valid JSON
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request.' })
  // the database refused a duplicate (e.g. the same unique value twice)
  if (err instanceof UniqueConstraintError) return res.status(409).json({ error: 'That already exists.' })
  // a check on a table column failed (e.g. not an email): show its message
  if (err instanceof ValidationError) return res.status(400).json({ error: err.errors?.[0]?.message || 'Some details are not valid.' })
  // an unexpected error (no status of ours): print it in the log so we can fix it
  if (!err.status) console.error(err)
  // our own fail(...) errors show their message; unexpected ones show a general message (so no inside details leak out)
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Something went wrong on the server.' })
})

// ---------- the React app (after `npm run build`) ----------
// on Render, this same server also sends the website itself
if (fs.existsSync(path.join(CLIENT, 'index.html'))) {
  // send the built files (JavaScript, CSS, images); browsers may keep a copy for 1 hour
  app.use(express.static(CLIENT, { index: false, maxAge: '1h' }))
  // any other address that isn't /api/... gets index.html, and React shows the right page
  app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(CLIENT, 'index.html')))
}

// connect to the database first, then start taking requests
try {
  await connect()
  console.log('Connected to PostgreSQL')
  // remind the developer when emails are only printed, not sent
  if (!mailReady()) console.log('Email is off (no GMAIL_RELAY_URL / GMAIL_RELAY_SECRET): password reset codes are printed here instead of emailed.')
} catch (e) {
  // no database = the app can't work: print why and stop
  console.error('Could not connect to the database:', e.message)
  process.exit(1)
}
// start waiting for requests on the port, and print the address
const server = app.listen(PORT, () => console.log(`DrukLink API on http://localhost:${PORT}` + (fs.existsSync(CLIENT) ? ' (also serving the built React app)' : '')))
// stop(): shut down neatly: stop taking requests, close the database connections, then exit
const stop = async () => { server.close(); await sequelize.close().catch(() => {}); process.exit(0) }
// run stop() when you press Ctrl+C (SIGINT) or when Render stops the server (SIGTERM)
process.on('SIGINT', stop); process.on('SIGTERM', stop)
