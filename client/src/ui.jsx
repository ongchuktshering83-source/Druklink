import { useEffect, useRef, useState } from 'react'
import { X, MapPin, Wallet, CalendarDays, Bookmark, MessageSquare, Lock } from 'lucide-react'
import { useStore, go, employerOf } from './store'

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export const day = d => { const t = new Date(d + 'T00:00'); return isNaN(t) ? d : t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) }
export const left = d => Math.ceil((new Date(d + 'T23:59') - Date.now()) / 864e5)

export const Logo = ({ href = '#/' }) => (
  <a className="logo" href={href} aria-label="DrukLink home">
    <img className="logo-w" src="./logo.png" width="800" height="132" alt="" />
    <img className="logo-m" src="./mark.png" width="220" height="158" alt="" />
  </a>
)

export const Avatar = ({ name, size = 44 }) => {
  const h = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 3
  return <span className={'avatar t' + h} style={{ width: size, height: size, fontSize: size * .36 }} aria-hidden="true">{name.split(' ').map(w => w[0]).filter(c => /\w/.test(c)).slice(0, 2).join('')}</span>
}

export const Status = ({ s }) => <span className={'status s-' + s.toLowerCase()}>{s === 'Live' ? 'Open' : s}</span>

// Pointer-driven 3D tilt with a soft moving light.
export function Tilt({ children, className = '', max = 9, as: T = 'div', ...p }) {
  const ref = useRef(null)
  const move = e => {
    if (e.pointerType === 'touch' || calm()) return
    const el = ref.current, b = el.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height
    el.style.setProperty('--rx', (.5 - y) * max + 'deg'); el.style.setProperty('--ry', (x - .5) * max + 'deg')
    el.style.setProperty('--gx', x * 100 + '%'); el.style.setProperty('--gy', y * 100 + '%')
  }
  const out = () => { const st = ref.current.style; st.setProperty('--rx', '0deg'); st.setProperty('--ry', '0deg') }
  return <T ref={ref} className={'tilt ' + className} onPointerMove={move} onPointerLeave={out} {...p}>{children}</T>
}

export function Reveal({ children, className = '', as: T = 'div', delay = 0 }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (calm() || el.getBoundingClientRect().top < innerHeight) return
    el.classList.add('pre')
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.classList.remove('pre'); io.disconnect() } }, { threshold: .15 })
    io.observe(el); return () => io.disconnect()
  }, [])
  return <T ref={ref} className={'reveal ' + className} style={{ transitionDelay: delay + 'ms' }}>{children}</T>
}

export function Count({ to, suffix = '' }) {
  const [v, set] = useState(calm() ? to : 0)
  useEffect(() => {
    if (calm()) return set(to)
    let raf, t0 = performance.now()
    const f = t => { const k = Math.min(1, (t - t0) / 800); set(Math.round(to * (1 - (1 - k) ** 3))); if (k < 1) raf = requestAnimationFrame(f) }
    raf = requestAnimationFrame(f); const end = setTimeout(() => set(to), 900)
    return () => { cancelAnimationFrame(raf); clearTimeout(end) }
  }, [to])
  return <>{v}{suffix}</>
}

// One dialog for everything. `side` slides in from the right (bottom sheet on phones).
export function Sheet({ open, onClose, title, children, side, wide }) {
  const ref = useRef(null)
  useEffect(() => {
    const d = ref.current
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
    document.documentElement.classList.toggle('locked', !!open)
    return () => document.documentElement.classList.remove('locked')
  }, [open])
  return (
    <dialog ref={ref} className={'sheet' + (side ? ' side' : '') + (wide ? ' wide' : '')} aria-label={title} onClose={onClose} onClick={e => e.target === ref.current && onClose()}>
      {open && <div className="sheet-in"><header><h2>{title}</h2><button className="icon" onClick={onClose} aria-label="Close"><X size={20} /></button></header>{children}</div>}
    </dialog>
  )
}

export const Field = ({ label, hint, children }) => <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
export const Seg = ({ items, value, onChange, label }) => <div className="seg" role="group" aria-label={label}>{items.map(i => { const [v, t] = Array.isArray(i) ? i : [i, i]; return <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{t}</button> })}</div>
export const Chips = ({ items, value, onChange, label }) => <div className="chips" role="group" aria-label={label}>{items.map(i => <button key={i} type="button" aria-pressed={i === value} onClick={() => onChange(i)}>{i}</button>)}</div>
export const Empty = ({ title, text, children }) => <div className="empty"><h3>{title}</h3><p>{text}</p>{children}</div>

// Contact strip on jobs, applications and applicants. 'to' is the person to chat with; without it the chat is still locked.
export const Contact = ({ name, sub, to, why }) => <div className="contact"><Avatar name={name} size={40} /><div><strong>{name}</strong><small>{to ? sub : why}</small></div>
  {to ? <button className="btn sm" onClick={() => go('/app/inbox?to=' + encodeURIComponent(to))}><MessageSquare size={16} />Message</button> : <button className="btn ghost sm" disabled><Lock size={15} />Message</button>}</div>

export const JobFacts = ({ job }) => <ul className="facts"><li><MapPin size={16} />{job.location}</li><li><Wallet size={16} />{job.salary}<em>/month</em></li><li><CalendarDays size={16} />Apply by {day(job.applyBy)}</li></ul>

export function JobDetail({ job, onApply }) {
  const { me, apps, act } = useStore()
  const applied = me && apps.some(a => a.jobId === job.id && a.seekerId === me.id)
  const saved = me?.saved.includes(job.id)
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
export function SwipeDeck({ jobs, onLeft, onRight, onOpen }) {
  const [i, setI] = useState(0)
  const card = useRef(null), st = useRef(null), [busy, setBusy] = useState(false)
  const job = jobs[i]
  const fly = dir => {
    if (!job || busy) return
    setBusy(true)
    const el = card.current
    el.style.transition = 'transform .38s cubic-bezier(.3,.6,.3,1), opacity .38s'
    el.style.transform = `translate3d(${dir * 130}%, -4%, 60px) rotate(${dir * 18}deg)`; el.style.opacity = 0
    setTimeout(() => { (dir > 0 ? onRight : onLeft)?.(job); setI(n => n + 1); setBusy(false) }, calm() ? 0 : 300)
  }
  const down = e => { if (busy || e.target.closest('button')) return; st.current = { x: e.clientX, y: e.clientY, d: 0 }; card.current.setPointerCapture(e.pointerId); card.current.style.transition = 'none' }
  const move = e => {
    if (!st.current) return
    const dx = e.clientX - st.current.x; st.current.d = dx
    card.current.style.transform = `translate3d(${dx}px, ${Math.abs(dx) * -.04}px, 40px) rotate(${dx * .05}deg) rotateY(${dx * .06}deg)`
    card.current.style.setProperty('--yes', Math.max(0, Math.min(1, dx / 110))); card.current.style.setProperty('--no', Math.max(0, Math.min(1, -dx / 110)))
  }
  const up = () => {
    if (!st.current) return
    const d = st.current.d; st.current = null
    if (Math.abs(d) > 100) return fly(Math.sign(d))
    const el = card.current; el.style.transition = 'transform .4s cubic-bezier(.2,1.3,.4,1)'; el.style.transform = ''; el.style.setProperty('--yes', 0); el.style.setProperty('--no', 0)
    if (Math.abs(d) < 5) onOpen?.(job)
  }
  if (!job) return <div className="deck"><Empty title="That's every role for now" text="Go through them again, or search the full list."><button className="btn ghost" onClick={() => setI(0)}>Start again</button></Empty></div>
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
