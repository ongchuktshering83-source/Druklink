// FILE: client/src/pages/Portal.jsx
// PURPOSE: the frame around every logged-in page (#/app/...): the side menu (rail) on desktop, the bottom tabs on phones,
// the top bar with notifications, and the Apply dialog. It picks which page to show inside.

// React helpers ('hooks') for remembering values and running code at the right time
import { useEffect, useRef, useState } from 'react'
// icons for the menu
import { Home, Search, Layers, Send, MessageSquare, User, LifeBuoy, LogOut, Bell, Plus, Briefcase, Users, MoreHorizontal } from 'lucide-react'
// store, page change, employer chat id, unread chats
import { useStore, go, employerOf, unreadOf } from '../store'
import { Logo, Avatar, Sheet, Field, JobDetail } from '../ui'
// the job seeker pages and the hiring pages
import { SeekerHome, Discover, Jobs, Applications } from './Seeker'
import { ProviderHome, PostJob, Manage, Applicants } from './Provider'
// confetti
import { party } from '../fx'
// pages both roles have
import { Inbox, Help } from './Shared'
import Profile from './Profile'
// plans dialog and the guest banner
import { Subscribe, GuestBar } from './Plans'

// the menu for each role: [address part, label, icon]. '' = the home page of the portal
const NAV = {
  seeker: [['', 'Home', Home], ['discover', 'Discover', Layers], ['jobs', 'Jobs', Search], ['applications', 'Applications', Send], ['inbox', 'Inbox', MessageSquare], ['profile', 'Profile', User], ['help', 'Help', LifeBuoy]],
  provider: [['', 'Home', Home], ['applicants', 'Applicants', Users], ['post', 'Post a job', Plus], ['manage', 'Jobs', Briefcase], ['inbox', 'Inbox', MessageSquare], ['profile', 'Profile', User], ['help', 'Help', LifeBuoy]],
}

export default function Portal({ route }) {
  const { me, notes, act } = useStore()
  // split '/app/jobs/j4?x=1' into the path and the extra part after ?, then the path into page ('jobs') and id ('j4')
  const [path, query] = route.split('?'), [, , page = '', id] = path.split('/')
  // nav = this role's menu; apply = the job being applied to; bell = notifications open; more = "More" menu open (phones)
  const nav = NAV[me.role], [apply, setApply] = useState(null), [bell, setBell] = useState(false), [more, setMore] = useState(false)
  // chats = number of chats with unread messages
  const st = useStore(), chats = unreadOf(st).size
  // my notifications, and how many are unread
  const mine = notes.filter(n => n.to === me.id), unread = mine.filter(n => !n.read).length
  // on every page change: scroll to the top and close the menus
  useEffect(() => { scrollTo(0, 0); setMore(false); setBell(false) }, [path])

  // p = the settings ('props') given to every page: the id from the address, the extra part after ? (e.g. ?to=...), and a function to open the Apply box
  const p = { id, query: new URLSearchParams(query), onApply: setApply }
  // the pages for this role, by address part
  const view = me.role === 'seeker'
    ? { '': <SeekerHome {...p} />, discover: <Discover {...p} />, jobs: <Jobs {...p} />, applications: <Applications {...p} /> }
    : { '': <ProviderHome {...p} />, post: <PostJob {...p} />, manage: <Manage {...p} />, applicants: <Applicants {...p} /> }
  // body = the role page, or a shared page (inbox/profile/help), or the home page for unknown addresses
  const body = view[page] || { inbox: <Inbox {...p} />, profile: <Profile {...p} />, help: <Help {...p} /> }[page] || view['']
  // link(item): one menu link; aria-current tells screen readers which page you're on; the Inbox link shows the number of unread chats
  const link = ([h, label, Icon]) => <a key={h} href={'#/app' + (h ? '/' + h : '')} aria-current={page === h ? 'page' : undefined}><Icon size={21} strokeWidth={1.7} /><span>{label}</span>{h === 'inbox' && chats > 0 && <b className="navdot" aria-label={chats + ' unread chats'}>{chats}</b>}</a>

  return (
    <div className="portal">
      {/* side menu (desktop): logo, all links, log out */}
      <aside className="rail"><Logo href="#/app" /><nav aria-label="App">{nav.map(link)}</nav><button className="rail-out" onClick={act.logout}><LogOut size={20} strokeWidth={1.7} /><span>Log out</span></button></aside>
      <div className="pmain">
        {/* top bar: logo (phones), bell with unread count, and my avatar linking to my profile */}
        <header className="ptop">
          <span className="ptop-logo"><Logo href="#/app" /></span>
          <button className="icon bell" onClick={() => setBell(true)} aria-label={`Notifications, ${unread} unread`}><Bell size={20} />{unread > 0 && <b>{unread}</b>}</button>
          <a href="#/app/profile" aria-label="Your profile"><Avatar name={me.name} size={38} /></a>
        </header>
        {/* the page itself, with the guest banner above it; key={page} makes the page's fade-in animation play again when you change page */}
        <main className="pbody" key={page}><GuestBar />{body}</main>
      </div>
      {/* bottom tabs (phones): the first 4 links plus "More" */}
      <nav className="tabs-m" aria-label="App">{nav.slice(0, 4).map(link)}<button onClick={() => setMore(true)} aria-current={['inbox', 'profile', 'help'].includes(page) ? 'page' : undefined}><MoreHorizontal size={21} /><span>More</span></button></nav>

      {/* "More" panel (phones): the remaining links and log out */}
      <Sheet open={more} onClose={() => setMore(false)} title="More" side><div className="more-l">{nav.slice(4).map(link)}<button onClick={act.logout}><LogOut size={20} /><span>Log out</span></button></div></Sheet>
      {/* notifications panel: "mark all as read", the list (unread ones highlighted; clicking one marks it read), or "all caught up" */}
      <Sheet open={bell} onClose={() => setBell(false)} title="Notifications" side>
        {unread > 0 && <button className="lnk" onClick={() => act.read('all')}>Mark all as read</button>}
        <ul className="notes">{mine.map(n => <li key={n.id} className={n.read ? '' : 'new'}><a href={n.href} onClick={() => { act.read(n.id); setBell(false) }}>{n.text}<small>{n.when}</small></a></li>)}{!mine.length && <p className="mut">You're all caught up.</p>}</ul>
      </Sheet>
      {/* the Apply dialog and the plans dialog */}
      <ApplySheet job={apply} onClose={() => setApply(null)} />
      <Subscribe />
    </div>
  )
}

// ApplySheet: the dialog to apply for a job (job = the job, or null when closed)
function ApplySheet({ job, onClose }) {
  const { me, act } = useStore()
  // note = cover note; sent = show the "sent" screen; keep = remember the job while the dialog closes (so it doesn't go blank)
  const [note, setNote] = useState(''), [sent, setSent] = useState(false), keep = useRef(null)
  if (job) keep.current = job
  // each time a new job is opened: empty the note and show the form again
  useEffect(() => { if (job) { setNote(''); setSent(false) } }, [job])
  const j = keep.current
  // After sending: a paper-plane message with buttons to message the employer or track the application.
  // Before: the form shows the job, the applicant's name/email, their CV (or a link to add one), a cover note (max 400
  // characters, with a counter) and Submit. Submitting sends the application, shows the "sent" screen and fires confetti.
  return <Sheet open={!!job} onClose={onClose} title={sent ? 'Application sent' : 'Apply'} side>
    {j && (sent
      ? <div className="sent"><div className="plane" aria-hidden="true"><Send size={40} /></div><h3>Your application is with {j.company}.</h3><p className="mut">We'll notify you as soon as the status changes.</p><div className="contacts"><button className="btn full" onClick={() => { onClose(); go('/app/inbox?to=' + encodeURIComponent(employerOf(j))) }}>Message {j.company}</button><button className="btn ghost full" onClick={() => { onClose(); go('/app/applications') }}>Track it</button></div></div>
      : <form onSubmit={e => { e.preventDefault(); act.apply(j, me, note); setSent(true); setTimeout(party, 150) }}>
        <div className="detail-top"><Avatar name={j.company} size={50} /><div><h3>{j.title}</h3><p className="mut">{j.company}, {j.salary}</p></div></div>
        <div className="attach"><div><strong>{me.name}</strong><small>{me.email}</small></div></div>
        <div className="attach"><div><strong>{me.resumeName || 'No résumé yet'}</strong><small>{me.resumeName ? 'Attached automatically' : 'You can still apply without one'}</small></div><a className="lnk" href="#/app/profile" onClick={onClose}>{me.resumeName ? 'Change' : 'Add'}</a></div>
        <Field label="Cover note" hint={`${note.length}/400`}><textarea id="ap-note" rows={6} maxLength={400} value={note} onChange={e => setNote(e.target.value)} placeholder="Tell the employer why you're a great fit" /></Field>
        <button className="btn full">Submit application</button></form>)}
  </Sheet>
}
