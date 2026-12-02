// FILE: client/src/ui.jsx
// PURPOSE: small reusable building blocks used on many pages: logo, avatar, dialog boxes, form fields,
// job details, the swipe card deck, and a few date helpers.

// React helpers: useEffect (run code after the page appears), useRef (remember a page element), useState (a value that can change)
import { useEffect, useRef, useState } from 'react'
// icons from the lucide-react icon library
import { X, MapPin, Wallet, CalendarDays, Bookmark, MessageSquare, Lock } from 'lucide-react'
// the data store, the page-changing helper, and "who is the employer of this job"
import { useStore, go, employerOf } from './store'

// calm(): true when the user turned on 'reduce motion' on their device (for people who get dizzy); then we skip animations
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
// day('2026-12-15') -> "15 Dec" (if the date can't be read, show it as it is)
export const day = d => { const t = new Date(d + 'T00:00'); return isNaN(t) ? d : t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) }
// left('2026-12-15') -> how many days are left until the end of that day (864e5 = milliseconds in a day; ceil rounds up)
export const left = d => Math.ceil((new Date(d + 'T23:59') - Date.now()) / 864e5)

// Logo: the DrukLink logo as a link (to the home page unless another href is given).
// Two pictures: the full logo, and a small one that shows on narrow screens. alt="" because the link already has a name.
export const Logo = ({ href = '#/' }) => (
  <a className="logo" href={href} aria-label="DrukLink home">
    <img className="logo-w" src="./logo.png" width="800" height="132" alt="" />
    <img className="logo-m" src="./mark.png" width="220" height="158" alt="" />
  </a>
)

// Avatar: a coloured circle with someone's initials (e.g. "Tenzin Wangmo" -> "TW")
export const Avatar = ({ name, size = 44 }) => {
  // pick one of 3 colours from the name's letters (same name = same colour every time)
  const h = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 3
  // first letter of each word, letters/digits only, at most 2; size and font size come from `size`
  return <span className={'avatar t' + h} style={{ width: size, height: size, fontSize: size * .36 }} aria-hidden="true">{name.split(' ').map(w => w[0]).filter(c => /\w/.test(c)).slice(0, 2).join('')}</span>
}

// Status: a coloured label for a job or application status; "Live" is shown as "Open"
export const Status = ({ s }) => <span className={'status s-' + s.toLowerCase()}>{s === 'Live' ? 'Open' : s}</span>

// Tilt: cards tilt in 3D toward your mouse, with a soft moving shine.
// `as` lets it be any kind of element (div, article, button...)
export function Tilt({ children, className = '', max = 9, as: T = 'div', ...p }) {
  const ref = useRef(null)
  // when the mouse moves: work out where it is inside the card (x and y from 0 to 1)
  const move = e => {
    // no tilt on touch screens or when reduced motion is on
    if (e.pointerType === 'touch' || calm()) return
    const el = ref.current, b = el.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height
    // set style values (CSS variables): how much to turn the card (up to `max` degrees) ...
    el.style.setProperty('--rx', (.5 - y) * max + 'deg'); el.style.setProperty('--ry', (x - .5) * max + 'deg')
    // ... and the position of the light shine (in percent)
    el.style.setProperty('--gx', x * 100 + '%'); el.style.setProperty('--gy', y * 100 + '%')
  }
  // pointer leaves: tilt back to flat
  const out = () => { const st = ref.current.style; st.setProperty('--rx', '0deg'); st.setProperty('--ry', '0deg') }
  // {...p} passes on any other settings given to Tilt (like onClick)
  return <T ref={ref} className={'tilt ' + className} onPointerMove={move} onPointerLeave={out} {...p}>{children}</T>
}

// Reveal: content that fades/slides in the first time it scrolls into view
export function Reveal({ children, className = '', as: T = 'div', delay = 0 }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    // already on screen (or reduced motion): show it normally
    if (calm() || el.getBoundingClientRect().top < innerHeight) return
    // otherwise hide it (with the 'pre' style) until it scrolls into view
    el.classList.add('pre')
    // IntersectionObserver is a browser tool that tells us when 15% of it is visible: then show it and stop watching
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.classList.remove('pre'); io.disconnect() } }, { threshold: .15 })
    io.observe(el); return () => io.disconnect()
  }, [])
  // delay = wait this many milliseconds before animating (so items appear one after another)
  return <T ref={ref} className={'reveal ' + className} style={{ transitionDelay: delay + 'ms' }}>{children}</T>
}

// Count: a number that counts up from 0 to `to` in 0.8 seconds (e.g. "21 open roles")
export function Count({ to, suffix = '' }) {
  // v = the number shown now (starts at the final value if reduced motion is on)
  const [v, set] = useState(calm() ? to : 0)
  useEffect(() => {
    if (calm()) return set(to)
    // t0 = start time; raf = the number of the next animation frame (one frame = one redraw of the screen)
    let raf, t0 = performance.now()
    // each frame: k goes from 0 to 1 over 800 milliseconds; the formula makes it fast at first and slow at the end
    const f = t => { const k = Math.min(1, (t - t0) / 800); set(Math.round(to * (1 - (1 - k) ** 3))); if (k < 1) raf = requestAnimationFrame(f) }
    // start the animation; also make sure it ends on the right number after 900 ms
    raf = requestAnimationFrame(f); const end = setTimeout(() => set(to), 900)
    // clean-up: stop the animation and timer
    return () => { cancelAnimationFrame(raf); clearTimeout(end) }
  }, [to])
  return <>{v}{suffix}</>
}

// Sheet: one dialog box used everywhere. `side` makes it slide in from the right (or up from the bottom on phones).
// open = show it or not; onClose = what to do when closed; wide = a wider version
export function Sheet({ open, onClose, title, children, side, wide }) {
  const ref = useRef(null)
  useEffect(() => {
    const d = ref.current
    // open or close the real browser dialog box to match `open`
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
    // stop the page behind from scrolling while it's open
    document.documentElement.classList.toggle('locked', !!open)
    return () => document.documentElement.classList.remove('locked')
  }, [open])
  // The dialog closes with the Esc key (onClose) or by clicking the dark area outside the box.
  // Its content (title, close X button, and what's inside) is only drawn while it's open.
  return (
    <dialog ref={ref} className={'sheet' + (side ? ' side' : '') + (wide ? ' wide' : '')} aria-label={title} onClose={onClose} onClick={e => e.target === ref.current && onClose()}>
      {open && <div className="sheet-in"><header><h2>{title}</h2><button className="icon" onClick={onClose} aria-label="Close"><X size={20} /></button></header>{children}</div>}
    </dialog>
  )
}

// Field: a form field with a label above the input (children) and an optional hint below
export const Field = ({ label, hint, children }) => <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
// Seg: a row of buttons where one is selected (like tabs). aria-pressed tells screen readers which one is selected.
export const Seg = ({ items, value, onChange, label }) => <div className="seg" role="group" aria-label={label}>{items.map(i => { const [v, t] = Array.isArray(i) ? i : [i, i]; return <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{t}</button> })}</div>
// Chips: like Seg but shown as small rounded "chips" (used for filters)
export const Chips = ({ items, value, onChange, label }) => <div className="chips" role="group" aria-label={label}>{items.map(i => <button key={i} type="button" aria-pressed={i === value} onClick={() => onChange(i)}>{i}</button>)}</div>
// Empty: the message shown when a list has nothing in it, with optional buttons (children)
export const Empty = ({ title, text, children }) => <div className="empty"><h3>{title}</h3><p>{text}</p>{children}</div>

// Contact strip on jobs, applications and applicants. 'to' is the person to chat with; without it the chat is still locked.
// With `to`: a Message button that opens the inbox with that person. Without: a disabled button with a lock and the reason (why).
export const Contact = ({ name, sub, to, why }) => <div className="contact"><Avatar name={name} size={40} /><div><strong>{name}</strong><small>{to ? sub : why}</small></div>
  {to ? <button className="btn sm" onClick={() => go('/app/inbox?to=' + encodeURIComponent(to))}><MessageSquare size={16} />Message</button> : <button className="btn ghost sm" disabled><Lock size={15} />Message</button>}</div>

// JobFacts: the three key facts of a job with icons: place, pay per month, apply-by date
export const JobFacts = ({ job }) => <ul className="facts"><li><MapPin size={16} />{job.location}</li><li><Wallet size={16} />{job.salary}<em>/month</em></li><li><CalendarDays size={16} />Apply by {day(job.applyBy)}</li></ul>

// JobDetail: the full view of one job (shown in a side dialog). onApply = what happens when "Apply now" is clicked.
export function JobDetail({ job, onApply }) {
  const { me, apps, act } = useStore()
  // has the logged-in person already applied to this job?
  const applied = me && apps.some(a => a.jobId === job.id && a.seekerId === me.id)
  // is it in their saved list? (?. = undefined when not logged in)
  const saved = me?.saved.includes(job.id)
  // The detail shows: company avatar + title, status/type/category tags, key facts, the description,
  // the requirements list (only if there are any), a Contact strip for job seekers (unlocked once they applied),
  // and for everyone except hiring accounts: the Apply button (disabled if applied or closed; "Sign up to apply" when logged out)
  // and, when logged in, a Save button that toggles the bookmark and shows a toast.
  return (
    <div className="detail">
      <div className="detail-top"><Avatar name={job.company} size={56} /><div><h2>{job.title}</h2><p className="mut">{job.company}</p></div></div>
      <div className="row"><Status s={job.status} /><span className="tag">{job.type}</span><span className="tag">{job.category}</span></div>
      <JobFacts job={job} />
      <h3>The work</h3><p>{job.description}</p>
      {job.requirements?.length > 0 && <><h3>What you bring</h3><ul className="ticks">{job.requirements.map(r => <li key={r}>{r}</li>)}</ul></>}
      {me?.role === 'seeker' && <><h3>Contact</h3><Contact name={job.company} sub="You applied, so you can chat with the employer directly." to={applied ? employerOf(job) : null} why={`Apply for this role to message ${job.company} directly.`} /></>}
      {me?.role !== 'provider' && <div className="detail-act">
        <button className="btn" disabled={applied || job.status === 'Closed'} onClick={() => me ? onApply(job) : go('/signup/seeker')}>{applied ? 'Applied' : job.status === 'Closed' ? 'Role closed' : me ? 'Apply now' : 'Sign up to apply'}</button>
        {me && <button className="btn ghost" aria-pressed={saved} onClick={() => { act.save(job.id); act.say(saved ? 'Removed from saved' : 'Saved') }}><Bookmark size={17} fill={saved ? 'currentColor' : 'none'} />{saved ? 'Saved' : 'Save'}</button>}
      </div>}
    </div>
  )
}

// Draggable card stack. Right = save, left = skip. Arrow keys and buttons also work.
// onLeft/onRight = what to do with a skipped/saved job; onOpen = open the job's details
export function SwipeDeck({ jobs, onLeft, onRight, onOpen }) {
  // i = which job is on top
  const [i, setI] = useState(0)
  // card = the top card element; st = drag start info; busy = a card is flying away (ignore input meanwhile)
  const card = useRef(null), st = useRef(null), [busy, setBusy] = useState(false)
  // the job on top (undefined when we've gone through them all)
  const job = jobs[i]
  // fly(dir): throw the top card off screen (dir 1 = right/save, -1 = left/skip), then move to the next job
  const fly = dir => {
    if (!job || busy) return
    setBusy(true)
    const el = card.current
    // animate it sideways, rotated, and fading out
    el.style.transition = 'transform .38s cubic-bezier(.3,.6,.3,1), opacity .38s'
    el.style.transform = `translate3d(${dir * 130}%, -4%, 60px) rotate(${dir * 18}deg)`; el.style.opacity = 0
    // after the animation: run onRight or onLeft with the job (if given), then show the next card
    setTimeout(() => { (dir > 0 ? onRight : onLeft)?.(job); setI(n => n + 1); setBusy(false) }, calm() ? 0 : 300)
  }
  // pressing on the card (not a button): remember where the drag started, keep following the mouse, turn off animation
  const down = e => { if (busy || e.target.closest('button')) return; st.current = { x: e.clientX, y: e.clientY, d: 0 }; card.current.setPointerCapture(e.pointerId); card.current.style.transition = 'none' }
  // dragging: move and rotate the card with the pointer
  const move = e => {
    if (!st.current) return
    // dx = how far sideways it's been dragged
    const dx = e.clientX - st.current.x; st.current.d = dx
    card.current.style.transform = `translate3d(${dx}px, ${Math.abs(dx) * -.04}px, 40px) rotate(${dx * .05}deg) rotateY(${dx * .06}deg)`
    // fade in the "Save" stamp when dragging right and the "Skip" stamp when dragging left (0 to 1)
    card.current.style.setProperty('--yes', Math.max(0, Math.min(1, dx / 110))); card.current.style.setProperty('--no', Math.max(0, Math.min(1, -dx / 110)))
  }
  // pointer released
  const up = () => {
    if (!st.current) return
    const d = st.current.d; st.current = null
    // dragged more than 100px: fly away in that direction
    if (Math.abs(d) > 100) return fly(Math.sign(d))
    // otherwise spring back to the middle and hide the stamps
    const el = card.current; el.style.transition = 'transform .4s cubic-bezier(.2,1.3,.4,1)'; el.style.transform = ''; el.style.setProperty('--yes', 0); el.style.setProperty('--no', 0)
    // barely moved = it was a click: open the job
    if (Math.abs(d) < 5) onOpen?.(job)
  }
  // no jobs left: a message with a "Start again" button
  if (!job) return <div className="deck"><Empty title="That's every role for now" text="Go through them again, or search the full list."><button className="btn ghost" onClick={() => setI(0)}>Start again</button></Empty></div>
  // The deck can be used with the keyboard (tabIndex) and its label explains the keys: Right = save, Left = skip, Enter = open.
  // It draws the next 3 cards (in reverse, so the top card is drawn last and sits on top); only the top one can be dragged.
  // Each card shows: Save/Skip stamps, company avatar + job type, company and title, description, and salary + location.
  // Below the deck: Skip and Save buttons and "card number / total".
  return (
    <div className="deck" tabIndex={0} role="group" aria-label={`Job ${i + 1} of ${jobs.length}: ${job.title}. Right arrow saves, left arrow skips, Enter opens.`}
      onKeyDown={e => { if (e.target !== e.currentTarget) return; if (e.key === 'ArrowRight') { e.preventDefault(); fly(1) } if (e.key === 'ArrowLeft') { e.preventDefault(); fly(-1) } if (e.key === 'Enter') onOpen?.(job) }}>
      <div className="deck-stage">
        {jobs.slice(i, i + 3).map((x, k) => ({ x, k })).reverse().map(({ x, k }) => (
          <article key={x.id} ref={k === 0 ? card : null} className={'swipe k' + k} aria-hidden={k > 0}
            {...(k === 0 ? { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up } : {})}>
            <span className="stamp yes">Save</span><span className="stamp no">Skip</span>
            <div className="swipe-top"><Avatar name={x.company} size={52} /><span className="tag">{x.type}</span></div>
            <div><p className="mut">{x.company}</p><h3>{x.title}</h3></div>
            <p className="swipe-txt">{x.description}</p>
            <div className="swipe-foot"><strong>{x.salary}</strong><span>{x.location}</span></div>
          </article>))}
      </div>
      <div className="deck-btns"><button className="btn ghost" onClick={() => fly(-1)}>Skip</button><span className="mut num">{i + 1} / {jobs.length}</span><button className="btn" onClick={() => fly(1)}>Save</button></div>
    </div>
  )
}
