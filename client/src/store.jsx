// FILE: client/src/store.jsx
// PURPOSE: the app's 'store': one place that keeps all the data and all the actions (log in, apply, send message...).
// Every page reads data and calls actions through useStore(), so no page talks to the server directly.

// React helpers: createContext/useContext share data with every part of the page; useState keeps values that change;
// useEffect runs code after the page appears; useMemo/useCallback avoid rebuilding things on every redraw; useRef keeps a value without redrawing
import { createContext, useContext, useEffect, useMemo, useState, useCallback, useRef } from 'react'

// All data is kept on the server. This store holds only the part this person is allowed to see, sends every change
// to the server (/api), and fetches fresh data when the server says something changed (through /api/events).
// pass on the shared chat helpers so pages can get them from here
export { employerOf, contactsOf, tsOf, unreadOf } from '../../shared/chat.js'

// the 'context' is like a shared box that every part of the page can open
const Ctx = createContext(null)
// useStore(): any component calls this to get the data and actions
export const useStore = () => useContext(Ctx)
// the data before anything is loaded: no user, empty lists
const EMPTY = { me: null, users: [], jobs: [], apps: [], msgs: [], notes: [], log: [], seen: {} }

// api(path, body, method): send one request to our server and give back its answer.
// If there's data to send it's a POST (or the method given); otherwise a GET. If the server says no, it stops with the server's error message.
export async function api(path, body, method) {
  // has = is there data to send?
  const has = body !== undefined
  // fetch = the browser's built-in way to talk to a web address. credentials: 'same-origin' sends our login cookie with it.
  const r = await fetch('/api' + path, { method: method || (has ? 'POST' : 'GET'), headers: has ? { 'Content-Type': 'application/json' } : {}, body: has ? JSON.stringify(body) : undefined, credentials: 'same-origin' })
  // read the answer (an empty object if it isn't valid JSON)
  const d = await r.json().catch(() => ({}))
  // not OK (status 400 or more): stop with the server's error message (or a general one), and keep the status number with it
  if (!r.ok) throw Object.assign(new Error(d.error || (r.status >= 500 || !r.status ? "Can't reach the DrukLink server. Is it running?" : 'Something went wrong.')), { status: r.status })
  return d
}

// StoreProvider wraps around the whole app (see main.jsx); `children` = everything inside it
export function StoreProvider({ children }) {
  // s = all the data from the server; ready = first load done; offline = server unreachable
  const [s, set] = useState(EMPTY), [ready, setReady] = useState(false), [offline, setOffline] = useState(false)
  // toast = the pop-up message; upsell = show the "pick a plan" dialog
  const [toast, setToast] = useState(null), [upsell, setUpsell] = useState(false)
  // say(text, bad): show a pop-up message (bad = true for a red error); the id lets the same text show again
  const say = useCallback((text, bad) => setToast({ text, bad, id: Date.now() }), [])
  // hide a toast after 3.2 seconds (and cancel the timer if a new toast comes first)
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3200); return () => clearTimeout(t) }, [toast])

  // load, then stay in sync: the server sends 'change' whenever anything is saved
  // busy = how many of our own requests are still running (while busy, don't replace our data with an older copy)
  const busy = useRef(0)
  // refresh(): get the latest data from the server; if that fails, show 'offline'; either way, mark the app as ready
  const refresh = useCallback(async () => { try { const d = await api('/state'); if (!busy.current) set(d.state); setOffline(false) } catch { setOffline(true) } finally { setReady(true) } }, [])
  // runs once when the app starts
  useEffect(() => {
    // first load
    refresh()
    // open the live-update connection to the server (it stays open and the server sends messages through it)
    const es = new EventSource('/api/events')
    // each time a 'change' message arrives, refresh after 80 milliseconds (if several arrive together, refresh only once)
    let t; es.addEventListener('change', () => { clearTimeout(t); t = setTimeout(refresh, 80) })
    // (re)connected, e.g. the server just started or woke up: load fresh data and clear the offline banner
    es.onopen = () => refresh()
    // clean-up when the app closes: close the connection and stop the timer
    return () => { es.close(); clearTimeout(t) }
  }, [refresh])

  // the logged-in user's full profile (found by id in the users list), or null
  const me = s.users.find(u => u.id === s.me) || null
  // a guest without a plan can look around but not post, edit, move applicants or message
  const locked = !!me && me.kind === 'guest' && !me.plan

  // act = all the actions pages can use. useMemo builds them once and only rebuilds them when the listed values change.
  const act = useMemo(() => {
    // run(): send a request; the server answers with this person's fresh data
    const run = async (path, body, method) => {
      busy.current++
      // success: save the fresh data the server sent back, and return the answer
      try { const d = await api(path, body, method); if (d.state) set(d.state); return d }
      // failure: 402 shows the plans; anything else shows a red message; 401 (logged out) reloads the data
      catch (e) { if (e.status === 402) setUpsell(true); else say(e.message, true); if (e.status === 401) refresh(); return null }
      finally { busy.current-- }
    }
    // change our own copy straight away so clicking and typing feel instant; the server's copy is updated just after
    const local = f => set(x => f(x))
    // patchMe(p): change fields of my own profile in our local copy
    const patchMe = p => local(x => ({ ...x, users: x.users.map(u => u.id === x.me ? { ...u, ...p } : u) }))
    // gate(fn): wraps an action so a guest without a plan sees the plans instead
    const gate = fn => (...a) => { if (locked) { setUpsell(true); return null } return fn(...a) }
    return {
      say, refresh,
      // returns an error message, 'PASSKEY' when a subscribed guest still needs to type it, or nothing when logged in
      login: async (email, role, password, passkey) => {
        // on success: save the data and go to the portal (#/app)
        try { const d = await api('/auth/login', { email, role, password, passkey: passkey || undefined }); if (d.need === 'passkey') return 'PASSKEY'; set(d.state); location.hash = '#/app' }
        catch (e) { return e.message }
      },
      // extra: college for seekers; kind, regNo, tpn and location for hiring accounts
      signup: async (name, email, role, password, extra = {}) => {
        try { const d = await api('/auth/signup', { name, email, role, password, ...extra }); set(d.state); location.hash = '#/app' }
        catch (e) { return e.message }
      },
      // log out, then go to the home page
      logout: async () => { await run('/auth/logout', {}); location.hash = '#/' },
      // Reset demo data, then go home and confirm
      reset: async () => { if (await run('/reset', {})) { location.hash = '#/'; say('Demo data restored') } },
      // update my profile: change it locally at once, then save on the server (reload the data if saving fails)
      update: patch => { patchMe(patch); api('/me', patch, 'PATCH').catch(e => { say(e.message, true); refresh() }) },
      // save/unsave a job: flip it in my saved list locally, then tell the server
      save: id => { local(x => ({ ...x, users: x.users.map(u => u.id !== x.me ? u : { ...u, saved: u.saved.includes(id) ? u.saved.filter(i => i !== id) : [...u.saved, id] }) })); run('/me/saved/' + encodeURIComponent(id), {}) },
      // record that I opened a job (for the charts)
      view: id => { run('/jobs/' + encodeURIComponent(id) + '/view', {}) },
      // apply for a job with a note; confirm with a toast if it worked
      apply: async (job, me, note) => { if (await run('/apps', { jobId: job.id, note })) say('Application sent to ' + job.company) },
      // withdraw an application (DELETE = a request that removes something)
      withdraw: async id => { if (await run('/apps/' + id, undefined, 'DELETE')) say('Application withdrawn') },
      // open/close the plans dialog
      upsell: setUpsell,
      // guest picks a plan: gives back the new passkey (shown once; the server only keeps a scrambled copy)
      subscribe: async (plan, paidWith) => (await run('/subscribe', { planId: plan.id, paidWith }))?.passkey || null,
      // move an applicant to another stage (needs a plan): change locally, then save
      stage: gate((id, status) => { local(x => ({ ...x, apps: x.apps.map(a => a.id === id ? { ...a, status } : a) })); return run('/apps/' + id, { status }, 'PATCH') }),
      // gives back the new job, or null if it failed
      post: gate(async job => (await run('/jobs', job))?.job || null),
      // edit a job: change locally, then save
      editJob: gate((id, patch) => { local(x => ({ ...x, jobs: x.jobs.map(j => j.id === id ? { ...j, ...patch } : j) })); return run('/jobs/' + id, patch, 'PATCH') }),
      // delete a job
      removeJob: gate(async id => { if (await run('/jobs/' + id, undefined, 'DELETE')) say('Job deleted') }),
      // m = the message: { to, toName, body, img (optional), jobId (optional) }. quiet = no pop-up (the chat already shows it)
      message: gate((m, quiet) => { run('/messages', { to: m.to, body: m.body, img: m.img, jobId: m.jobId }).then(d => { if (d && !quiet) say('Message sent to ' + m.toName) }); return true }),
      // opened a chat: everything in it so far counts as read
      // skip if already marked seen up to this time; otherwise update locally and tell the server
      seen: (other, at) => { if ((s.seen?.[s.me]?.[other] || 0) >= at) return; local(x => ({ ...x, seen: { ...x.seen, [x.me]: { ...x.seen?.[x.me], [other]: at } } })); run('/seen', { other, at }) },
      // mark one notification (or 'all') as read, locally and on the server
      read: id => { local(x => ({ ...x, notes: x.notes.map(n => id === 'all' || n.id === id ? { ...n, read: true } : n) })); run('/notes/read', { id }) },
    }
  }, [locked, say, refresh, s.seen, s.me])

  // share everything with all components inside: the data, me, actions, toast, locked, upsell, ready, offline
  return <Ctx.Provider value={{ ...s, me, act, toast, locked, upsell, ready, offline }}>{children}</Ctx.Provider>
}

// useRoute(): the current page address. The page is the part of the web address after the # sign,
// e.g. site.com/#/app/jobs -> "/app/jobs". Changing it switches page without reloading the whole website.
export function useRoute() {
  // read the part after # (or "/" if there's nothing)
  const get = () => location.hash.replace(/^#/, '') || '/'
  const [r, set] = useState(get)
  // when the address changes (link clicked, back button), update r so the right page shows; stop watching when closed
  useEffect(() => { const f = () => set(get()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return r
}
// go('/login/seeker'): move to another page by changing the hash
export const go = h => { location.hash = '#' + h }
