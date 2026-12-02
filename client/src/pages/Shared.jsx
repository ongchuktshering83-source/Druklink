// FILE: client/src/pages/Shared.jsx
// PURPOSE: pages both job seekers and hiring accounts use: the Inbox (chat) and Help.

// React helpers ('hooks') for remembering values and running code at the right time
import { useEffect, useMemo, useRef, useState } from 'react'
// icons
import { Send, ImagePlus, X, ArrowLeft, Search, Mail, Briefcase } from 'lucide-react'
// store, page change, who I can chat with, message time
import { useStore, go, contactsOf, tsOf } from '../store'
import { Avatar, Field, Empty } from '../ui'

// time(t): "14:05"
const time = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
// dayLabel(t): "Today", "Yesterday", or "Mon 30 Nov" (for the dividers between days in a chat)
const dayLabel = t => { const d = new Date(t), n = new Date(); if (d.toDateString() === n.toDateString()) return 'Today'; n.setDate(n.getDate() - 1); if (d.toDateString() === n.toDateString()) return 'Yesterday'; return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) }
// when(t): the time if it's today, otherwise the date ("30 Nov") — used in the chat list
const when = t => new Date(t).toDateString() === new Date().toDateString() ? time(t) : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

// Photos are shrunk in the browser before sending so they fit in local storage
// shrink(file): checks it's a JPG/PNG/WebP/GIF, scales it so its longest side is at most 1024px,
// and gives it back as a JPEG picture written as text (a 'data URL') at 75% quality. A Promise = an answer that arrives a little later.
const shrink = f => new Promise((ok, no) => {
  if (!f || !/^image\/(jpeg|png|webp|gif)$/.test(f.type)) return no(new Error('Choose a JPG, PNG, WebP or GIF photo.'))
  // open the picture, draw it smaller on a hidden canvas, and save it as JPEG
  createImageBitmap(f).then(b => { const k = Math.min(1, 1024 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', .75)) }).catch(() => no(new Error("That file isn't a photo we can open.")))
})

// Chat between job seekers and employers. Based on the Drift messenger: chat list with unread badges,
// contact search, day dividers, photos and live updates (other tabs update through the store).
// INBOX page (#/app/inbox, optional ?to=<person> opens that chat)
export function Inbox({ query }) {
  const st = useStore(), { me, msgs, act, locked, seen } = st
  // contacts = everyone I'm allowed to chat with (see shared/chat.js)
  const contacts = useMemo(() => contactsOf(st), [me, st.apps, st.jobs, msgs, st.users])
  // when I last opened each chat
  const mySeen = seen?.[me.id] || {}
  // rows = the chat list: each contact with their last message and whether there's something unread; newest chats first
  const rows = useMemo(() => [...contacts.values()].map(c => {
    // th = all messages between me and this contact; last = the newest one
    const th = msgs.filter(m => (m.from === me.id && m.to === c.id) || (m.to === me.id && m.from === c.id)), last = th.reduce((a, m) => !a || tsOf(m) > tsOf(a) ? m : a, null)
    return { ...c, last, unread: th.some(m => m.to === me.id && tsOf(m) > (mySeen[c.id] || 0)) }
  }).sort((a, b) => (b.last ? tsOf(b.last) : 0) - (a.last ? tsOf(a.last) : 0)), [contacts, msgs, mySeen])
  // want = the ?to= person; sel = the open chat; q = chat search text
  const want = query.get('to'), [sel, setSel] = useState(want && contacts.has(want) ? want : null), [q, setQ] = useState('')
  // t = message being typed; pic = photo to send; big = photo shown full-screen; wide = screen wider than 760px (list and chat side by side)
  const [t, setT] = useState(''), [pic, setPic] = useState(null), [big, setBig] = useState(null), [wide, setWide] = useState(() => matchMedia('(min-width: 761px)').matches)
  // handles to page elements: file = hidden file picker; log = the message area (to scroll it); box = the text box (to put the cursor in it)
  const file = useRef(null), log = useRef(null), box = useRef(null)
  // keep `wide` updated on resize
  useEffect(() => { const m = matchMedia('(min-width: 761px)'), f = () => setWide(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [])
  // when the address asks for a chat, open it
  useEffect(() => { if (want && contacts.has(want)) setSel(want) }, [want])
  // cur = the chat to show (the selected one, or on wide screens the newest); who = that contact's details
  const cur = sel && contacts.has(sel) ? sel : wide ? rows[0]?.id : null, who = contacts.get(cur)
  // thread = messages in the open chat, oldest first
  const thread = useMemo(() => msgs.filter(m => (m.from === cur && m.to === me.id) || (m.to === cur && m.from === me.id)).sort((a, b) => tsOf(a) - tsOf(b)), [msgs, cur])
  // the time of the newest message in it
  const newest = thread.length ? tsOf(thread.at(-1)) : 0
  // opening a chat, or a new message arriving while it's open, marks it read
  useEffect(() => { if (cur && newest) act.seen(cur, newest) }, [cur, newest])
  // scroll to the bottom when a chat opens or a message is added
  useEffect(() => { const l = log.current; if (l) l.scrollTop = l.scrollHeight }, [cur, thread.length])
  // on wide screens, put the cursor in the text box when a chat opens
  useEffect(() => { if (cur && wide) box.current?.focus({ preventScroll: true }) }, [cur])
  // chats matching the search text (name or job title)
  const shown = rows.filter(r => (r.name + ' ' + r.sub).toLowerCase().includes(q.trim().toLowerCase()))

  // attach(file): shrink a photo and keep it ready to send (or show the error)
  const attach = async f => { try { setPic(await shrink(f)) } catch (e) { act.say(e.message, true) } }
  // send: the form was submitted
  const send = e => {
    // need text or a photo
    e.preventDefault(); const body = t.trim(); if (!body && !pic) return
    // guests without a plan see the plans dialog
    if (locked) return act.upsell(true)
    // send it (quietly: no toast) and clear the box and photo
    if (act.message({ from: me.id, to: cur, fromName: me.name, toName: who.name, body, img: pic || undefined, jobId: who.jobId }, true)) { setT(''); setPic(null) }
  }
  // open(id): open a chat and put it in the address
  const open = id => { setSel(id); setQ(''); go('/app/inbox?to=' + encodeURIComponent(id)) }
  // no contacts at all: explain how to start a chat (different text for seekers and employers)
  if (!rows.length) return <><h1 className="h">Inbox</h1>{me.role === 'seeker'
    ? <Empty title="No chats yet" text="Apply for a job and you can message the employer straight away."><a className="btn" href="#/app/jobs">Browse jobs</a></Empty>
    : <Empty title="No chats yet" text="When someone applies to one of your jobs, you can message them here."><a className="btn" href="#/app/post">Post a job</a></Empty>}</>

  // remembers the day of the previous message, to know when to draw a day divider
  let lastDay = ''
  return <><h1 className="h">Inbox</h1>
    <div className={'dm' + (cur ? ' on' : '')}>
      {/* LEFT: search box and the chat list (avatar, name, time, last message preview or "About <job>", and a "New" badge) */}
      <aside className="chat-l" aria-label="Chats">
        <label className="chat-q"><Search size={17} /><input value={q} onChange={e => setQ(e.target.value)} placeholder={me.role === 'seeker' ? 'Find an employer' : 'Find an applicant'} aria-label="Search chats" /></label>
        <ul className="chat-list">{shown.map(r => <li key={r.id}><button aria-current={r.id === cur ? 'true' : undefined} onClick={() => open(r.id)}>
          <Avatar name={r.name} size={42} />
          <span className="chat-t"><span className="chat-n"><strong>{r.name}</strong>{r.last && <small>{when(tsOf(r.last))}</small>}</span>
            <small>{r.last ? (r.last.from === me.id ? 'You: ' : '') + (r.last.body || 'Photo') : r.sub ? 'About ' + r.sub : 'Say hello'}</small></span>
          {r.unread && r.id !== cur && <em className="chat-new">New</em>}</button></li>)}
          {!shown.length && <li className="mut chat-none">No one matches "{q}".</li>}</ul>
      </aside>
      {/* RIGHT: the open conversation, or "Choose a chat" */}
      {who ? <section className="panel chat-r" aria-label={'Conversation with ' + who.name}>
        {/* header: back button (phones), avatar, name, the job it's about, and their email */}
        <header className="chat-h"><button className="icon chat-back" onClick={() => { setSel(null); go('/app/inbox') }} aria-label="Back to chats"><ArrowLeft size={20} /></button><Avatar name={who.name} size={40} />
          <div><h2>{who.name}</h2><p className="mut">{who.sub && <span><Briefcase size={13} />{who.sub}</span>}{who.email && <a href={'mailto:' + who.email}><Mail size={13} />{who.email}</a>}</p></div></header>
        {/* messages: "Say hello" when empty; otherwise each message with a day divider when the day changes,
            my messages on the right ("me"), photos (click to enlarge), text, and the time */}
        <div className="chat-log" ref={log}>
          {!thread.length && <p className="chat-empty">Say hello to {who.name}.{who.sub && <> You're connected through <b>{who.sub}</b>.</>}</p>}
          {thread.map(m => { const d = dayLabel(tsOf(m)), sep = d !== lastDay; lastDay = d; return <div key={m.id} className="chat-g">
            {sep && <p className="chat-day">{d}</p>}
            <div className={'chat-m' + (m.from === me.id ? ' me' : '')}>{m.img && <button className="chat-img" onClick={() => setBig(m.img)} aria-label="Open photo"><img src={m.img} alt="Photo" loading="lazy" /></button>}{m.body && <p>{m.body}</p>}<small>{time(tsOf(m))}</small></div></div> })}
        </div>
        {/* the send form */}
        <form className="chat-f" onSubmit={send}>
          {/* hidden file picker for photos (reset after each pick so the same file can be chosen again) */}
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={e => { attach(e.target.files[0]); e.target.value = '' }} />
          {/* photo button opens the file picker */}
          <button type="button" className="icon" onClick={() => file.current.click()} aria-label="Attach a photo"><ImagePlus size={20} /></button>
          {/* small preview of the photo to send, with an X to remove it */}
          {pic && <span className="chat-pre"><img src={pic} alt="Photo to send" /><button type="button" onClick={() => setPic(null)} aria-label="Remove photo"><X size={13} /></button></span>}
          {/* the text box; pasting an image attaches it as a photo */}
          <input ref={box} id="msg" value={t} maxLength={2000} onChange={e => setT(e.target.value)} onPaste={e => { const f = [...e.clipboardData.files].find(x => x.type.startsWith('image/')); if (f) { e.preventDefault(); attach(f) } }} placeholder={locked ? 'Pick a plan to send messages' : 'Write a message'} aria-label="Message" autoComplete="off" />
          {/* send button (disabled with nothing to send) */}
          <button className="btn" aria-label="Send" disabled={!t.trim() && !pic}><Send size={18} /></button></form>
      </section> : <div className="panel chat-r chat-pick"><p className="mut">Choose a chat to start talking.</p></div>}
    </div>
    {/* full-screen photo viewer; click anywhere to close */}
    {big && <button className="chat-lb" onClick={() => setBig(null)} aria-label="Close photo"><img src={big} alt="" /></button>}
  </>
}

// Frequently asked questions for each role: [question, answer]
const FAQ = {
  seeker: [['How do I apply for a job?', 'Open any role, choose Apply now, add a short note and submit. Your profile goes with it.'], ['Is DrukLink free?', 'Yes for job seekers. Registered companies and businesses post jobs for free. Guest hiring accounts can browse for free and pick a plan to post.'], ['Who can see my details?', 'Only employers whose jobs you apply to.'], ['How do I delete my account?', "Contact support and we'll remove your data within 7 days."]],
  provider: [['How do I post a job?', 'Choose Post a job, add the basics and details, review, then post.'], ['Do I need a plan?', 'Companies and businesses with a registration or trade licence number post for free. Guest accounts need a plan (from Nu 1,000 a month) to post jobs, move applicants and send messages.'], ['How do I close a job?', 'Open Jobs, then choose Close on the role.'], ['How do I shortlist someone?', 'Open Applicants and drag their card to Shortlisted.']],
}
// HELP page (#/app/help): FAQ (each question opens with <details>), about, privacy, and a contact form.
// The contact form is not connected to anything in this prototype: it just clears and shows a toast.
export function Help() {
  // m = the support message being typed
  const { me, act } = useStore(), [m, setM] = useState('')
  return <><h1 className="h">Help</h1><div className="help"><div className="faq">{FAQ[me.role].map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}<h2>About DrukLink</h2><p className="mut">Every Bhutanese should find meaningful work close to home, and every business should find the right people fast. We build tools that are fair, fast and free for seekers.</p><h2>Privacy</h2><p className="mut">Your profile is shared only with employers you apply to.</p></div>
    <form className="panel" onSubmit={e => { e.preventDefault(); setM(''); act.say('Noted. Support is not connected in this prototype.') }}><h2>Contact support</h2><p className="mut">support@druklink.bt<br />+975 2 000 000<br />Mon–Fri, 9am–5pm BST</p><Field label="Topic"><select id="h-t"><option>General question</option><option>Application help</option><option>Account issue</option><option>Report a job post</option></select></Field><Field label="Message"><textarea id="h-m" rows={5} required value={m} onChange={e => setM(e.target.value)} placeholder="How can we help?" /></Field><button className="btn">Send message</button></form></div></>
}
