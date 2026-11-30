import { createContext, useContext, useEffect, useMemo, useState, useCallback, useRef } from 'react'

// All data lives on the Node server (server/). This store keeps the slice the server says this person
// may see, sends every change to /api, and refetches when the server announces a change over /api/events.
export { employerOf, contactsOf, tsOf, unreadOf } from '../../shared/chat.js'

const Ctx = createContext(null)
export const useStore = () => useContext(Ctx)
const EMPTY = { me: null, users: [], jobs: [], apps: [], msgs: [], notes: [], log: [], seen: {} }

export async function api(path, body, method) {
  const has = body !== undefined
  const r = await fetch('/api' + path, { method: method || (has ? 'POST' : 'GET'), headers: has ? { 'Content-Type': 'application/json' } : {}, body: has ? JSON.stringify(body) : undefined, credentials: 'same-origin' })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(d.error || (r.status >= 500 || !r.status ? "Can't reach the DrukLink server. Is it running?" : 'Something went wrong.')), { status: r.status })
  return d
}

export function StoreProvider({ children }) {
  const [s, set] = useState(EMPTY), [ready, setReady] = useState(false), [offline, setOffline] = useState(false)
  const [toast, setToast] = useState(null), [upsell, setUpsell] = useState(false)
  const say = useCallback((text, bad) => setToast({ text, bad, id: Date.now() }), [])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3200); return () => clearTimeout(t) }, [toast])

  // load, then stay in sync: the server sends 'change' whenever anything is saved
  const busy = useRef(0)
  const refresh = useCallback(async () => { try { const d = await api('/state'); if (!busy.current) set(d.state); setOffline(false) } catch { setOffline(true) } finally { setReady(true) } }, [])
  useEffect(() => {
    refresh()
    const es = new EventSource('/api/events')
    let t; es.addEventListener('change', () => { clearTimeout(t); t = setTimeout(refresh, 80) })
    // (re)connected, e.g. the server just started or woke up: load fresh data and clear the offline banner
    es.onopen = () => refresh()
    return () => { es.close(); clearTimeout(t) }
  }, [refresh])

  const me = s.users.find(u => u.id === s.me) || null
  // a guest without a plan can look around but not post, edit, move applicants or message
  const locked = !!me && me.role === 'provider' && me.kind === 'guest' && !me.plan

  const act = useMemo(() => {
    // run a request; the server answers with this person's fresh view of the data
    const run = async (path, body, method) => {
      busy.current++
      try { const d = await api(path, body, method); if (d.state) set(d.state); return d }
      catch (e) { if (e.status === 402) setUpsell(true); else say(e.message, true); if (e.status === 401) refresh(); return null }
      finally { busy.current-- }
    }
    // change our copy straight away so typing and clicking feel instant; the server copy follows
    const local = f => set(x => f(x))
    const patchMe = p => local(x => ({ ...x, users: x.users.map(u => u.id === x.me ? { ...u, ...p } : u) }))
    const gate = fn => (...a) => { if (locked) { setUpsell(true); return null } return fn(...a) }
    return {
      say, refresh,
      // returns an error message, 'PASSKEY' when a subscribed guest still needs to type it,
      // 'PAYMENT' when a guest job seeker hasn't paid the Independent Access fee yet, or nothing when logged in
      login: async (email, role, password, passkey) => {
        try { const d = await api('/auth/login', { email, role, password, passkey: passkey || undefined }); if (d.need === 'passkey') return 'PASSKEY'; if (d.need === 'payment') return 'PAYMENT'; set(d.state); location.hash = '#/app' }
        catch (e) { return e.message }
      },
      // extra: college for seekers (or kind 'guest' with cid, phone, location, education, skills, about); kind, regNo, tpn and location for hiring accounts
      signup: async (name, email, role, password, extra = {}) => {
        try { const d = await api('/auth/signup', { name, email, role, password, ...extra }); if (d.need === 'payment') return 'PAYMENT'; set(d.state); location.hash = '#/app' }
        catch (e) { return e.message }
      },
      // guest job seeker pays the Independent Access fee, then is logged in. Returns an error message or nothing.
      payFee: async (email, password, paidWith) => {
        try { const d = await api('/auth/guest-fee', { email, password, paidWith }); set(d.state); location.hash = '#/app' }
        catch (e) { return e.message }
      },
      logout: async () => { await run('/auth/logout', {}); location.hash = '#/' },
      reset: async () => { if (await run('/reset', {})) { location.hash = '#/'; say('Demo data restored') } },
      update: patch => { patchMe(patch); api('/me', patch, 'PATCH').catch(e => { say(e.message, true); refresh() }) },
      save: id => { local(x => ({ ...x, users: x.users.map(u => u.id !== x.me ? u : { ...u, saved: u.saved.includes(id) ? u.saved.filter(i => i !== id) : [...u.saved, id] }) })); run('/me/saved/' + encodeURIComponent(id), {}) },
      view: id => { run('/jobs/' + encodeURIComponent(id) + '/view', {}) },
      apply: async (job, me, note) => { if (await run('/apps', { jobId: job.id, note })) say('Application sent to ' + job.company) },
      withdraw: async id => { if (await run('/apps/' + id, undefined, 'DELETE')) say('Application withdrawn') },
      upsell: setUpsell,
      // guest picks a plan: returns the new passkey (shown once; the server keeps only its hash)
      subscribe: async (plan, paidWith) => (await run('/subscribe', { planId: plan.id, paidWith }))?.passkey || null,
      stage: gate((id, status) => { local(x => ({ ...x, apps: x.apps.map(a => a.id === id ? { ...a, status } : a) })); return run('/apps/' + id, { status }, 'PATCH') }),
      // resolves to the new job, or null
      post: gate(async job => (await run('/jobs', job))?.job || null),
      editJob: gate((id, patch) => { local(x => ({ ...x, jobs: x.jobs.map(j => j.id === id ? { ...j, ...patch } : j) })); return run('/jobs/' + id, patch, 'PATCH') }),
      removeJob: gate(async id => { if (await run('/jobs/' + id, undefined, 'DELETE')) say('Job deleted') }),
      // m: { to, toName, body, img?, jobId? }. quiet: no toast (the chat shows it already)
      message: gate((m, quiet) => { run('/messages', { to: m.to, body: m.body, img: m.img, jobId: m.jobId }).then(d => { if (d && !quiet) say('Message sent to ' + m.toName) }); return true }),
      // opened a chat: everything in it so far counts as read
      seen: (other, at) => { if ((s.seen?.[s.me]?.[other] || 0) >= at) return; local(x => ({ ...x, seen: { ...x.seen, [x.me]: { ...x.seen?.[x.me], [other]: at } } })); run('/seen', { other, at }) },
      read: id => { local(x => ({ ...x, notes: x.notes.map(n => id === 'all' || n.id === id ? { ...n, read: true } : n) })); run('/notes/read', { id }) },
    }
  }, [locked, say, refresh, s.seen, s.me])

  return <Ctx.Provider value={{ ...s, me, act, toast, locked, upsell, ready, offline }}>{children}</Ctx.Provider>
}

export function useRoute() {
  const get = () => location.hash.replace(/^#/, '') || '/'
  const [r, set] = useState(get)
  useEffect(() => { const f = () => set(get()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return r
}
export const go = h => { location.hash = '#' + h }
