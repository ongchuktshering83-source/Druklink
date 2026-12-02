// FILE: client/src/pages/Landing.jsx
// PURPOSE: the public home page (#/): the 3D map hero ("Stage"), the flying cards, a swipe demo, "How it works",
// job fields, and a "try posting a job" card for employers.

// React helpers ('hooks') for remembering values and running code at the right time
import { useEffect, useMemo, useRef, useState } from 'react'
// icons
import { Search, ArrowRight, ArrowUpRight, Menu, X, Plus, Check, RotateCcw } from 'lucide-react'
import { useStore, go } from '../store'
// dzongkhags, job fields, and "which dzongkhag is this place in"
import { DZONGKHAGS, CATEGORIES, dzOf } from '../data'
// builds the 3D map (scene.js)
import { createScene } from "../scene"
// shared UI pieces
import { Logo, Avatar, Tilt, Reveal, Sheet, SwipeDeck, JobDetail, Count, calm } from '../ui'

// the scroll "flight" section and the job card face
import { Flight, JobFace } from '../fx'

// dzongkhags that always get a name label on the map
const MAJOR = ['Thimphu', 'Bumthang', 'Trashigang', 'Samtse']
// ease(t): keep a number between 0 and 1 (named "ease" here, but it only clamps)
const ease = t => Math.max(0, Math.min(1, t))

export default function Landing() {
  const { jobs, me, act } = useStore()
  // live = open jobs
  const live = useMemo(() => jobs.filter(j => j.status === 'Live'), [jobs])
  // counts = number of open jobs per dzongkhag, e.g. { Thimphu: 5, Paro: 2 } (towns are counted under their dzongkhag)
  const counts = useMemo(() => live.reduce((o, j) => (o[dzOf(j.location)] = (o[dzOf(j.location)] || 0) + 1, o), {}), [live])
  // the first 14 open jobs fly past in the Flight section
  const flight = useMemo(() => live.slice(0, 14), [live])
  // job = job shown in the details dialog; menu = phone menu open; info = footer dialog (about/contact/terms); solid = solid header after scrolling
  const [job, setJob] = useState(null), [menu, setMenu] = useState(false), [info, setInfo] = useState(null), [solid, setSolid] = useState(false)
  // make the header solid once the page has scrolled more than 40px
  useEffect(() => { const f = () => setSolid(scrollY > 40); f(); addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f) }, [])
  // to('how'): close the menu and scroll to that section
  const to = id => { setMenu(false); document.getElementById(id)?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' }) }
  // start('seeker'): logged in = open the app; otherwise sign up with that role
  const start = role => go(me ? '/app' : '/signup/' + role)

  return (
    <div className="land">
      {/* top navigation bar: logo, section links, Log in / Sign up (or Open app), and the phone menu button */}
      <header className={'nav' + (solid ? ' solid' : '')}>
        <Logo />
        <nav aria-label="Main"><button onClick={() => to('explore')}>Explore</button><button onClick={() => to('swipe')}>Discover</button><button onClick={() => to('how')}>How it works</button><button onClick={() => to('hire')}>For employers</button></nav>
        <div className="nav-end">{me ? <a className="btn sm" href="#/app">Open app</a> : <><a className="btn ghost sm nav-login" href="#/login/seeker">Log in</a><a className="btn sm" href="#/signup/seeker">Sign up</a></>}
          <button className="icon burger" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label="Menu">{menu ? <X /> : <Menu />}</button></div>
      </header>
      {/* the phone menu */}
      {menu && <div className="mob"><button onClick={() => to('explore')}>Explore the map</button><button onClick={() => to('swipe')}>Discover jobs</button><button onClick={() => to('how')}>How it works</button><button onClick={() => to('hire')}>For employers</button><a href="#/login/seeker">Log in</a></div>}

      <main>
        {/* 1. the 3D map hero */}
        <Stage live={live} counts={counts} openJob={setJob} start={start} />

        {/* 2. job cards flying past as you scroll */}
        <Flight jobs={flight} onOpen={setJob} />

        {/* 3. swipe demo: dragging right saves the job for logged-in job seekers, otherwise invites them to sign up */}
        <section className="swipe-sec wrap" id="swipe">
          <Reveal className="copy"><h2>Swipe until<br />something fits.</h2><p>Pay, place and deadline are on every card. Drag right to save a role, or left to move on.</p><a className="more" href={me ? '#/app/jobs' : '#/signup/seeker'}>Or search every role <ArrowRight size={18} /></a></Reveal>
          <Reveal><SwipeDeck jobs={live.slice(0, 8)} onOpen={setJob} onRight={j => { if (me?.role === 'seeker') { if (!me.saved.includes(j.id)) act.save(j.id); act.say(j.title + ' saved') } else act.say('Nice pick. Sign up to keep ' + j.title) }} /></Reveal>
        </section>

        {/* 4. how it works (3 steps with a phone mock-up) */}
        <How />

        {/* 5. job fields: a list of categories with their job count; a glow follows the mouse (--cx/--cy),
            and hovering a field shows a preview card of its first job */}
        <section className="fields wrap" id="fields" onPointerMove={e => { const b = e.currentTarget.getBoundingClientRect(); e.currentTarget.style.setProperty('--cx', e.clientX - b.left + 'px'); e.currentTarget.style.setProperty('--cy', e.clientY - b.top + 'px') }}>
          <Reveal as="h2">Pick your field.</Reveal>
          <ul>{CATEGORIES.map(c => { const l = live.filter(j => j.category === c); return <li key={c}><a href={me ? '#/app/jobs?c=' + c : '#/signup/seeker'}><span>{c}</span><em>{l[0]?.title}</em><b className="num">{l.length}</b><ArrowUpRight size={22} /></a>{l[0] && <span className="peek" aria-hidden="true"><JobFace j={l[0]} /></span>}</li> })}</ul>
        </section>

        {/* 6. "try posting a job" for employers */}
        <Hire start={start} />
      </main>

      {/* footer: logo, note that this is a student prototype with sample data, and three info links */}
      <footer className="foot wrap">
        <div><Logo /><p className="mut">© 2026 DrukLink · Thimphu, Bhutan<br />Student prototype. Listings and people are sample data.</p></div>
        <div className="foot-l"><button onClick={() => setInfo('about')}>About</button><button onClick={() => setInfo('contact')}>Contact</button><button onClick={() => setInfo('terms')}>Terms & privacy</button></div>
      </footer>

      {/* job details dialog (Apply goes to the app, which asks to log in first) */}
      <Sheet side open={!!job} onClose={() => setJob(null)} title="Job details">{job && <JobDetail job={job} onApply={() => go('/app/jobs/' + job.id)} />}</Sheet>
      {/* footer info dialog: the title and text depend on which link was clicked */}
      <Sheet open={!!info} onClose={() => setInfo(null)} title={{ about: 'About DrukLink', contact: 'Contact', terms: 'Terms & privacy' }[info] || ''}>
        {info === 'about' && <p>DrukLink connects job seekers, students, freelancers and employers across all twenty dzongkhags. Every post shows the task, monthly pay in Ngultrum and a clear deadline.</p>}
        {info === 'contact' && <p>support@druklink.bt<br />+975 2 000 000<br />Mon–Fri, 9am–5pm BST</p>}
        {info === 'terms' && <p>Your profile is shared only with employers you apply to. You can export or delete your data at any time from account settings.</p>}
      </Sheet>
    </div>
  )
}

// Stage: the tall hero section with the 3D map. As you scroll through it, the hero text fades out and the
// "jobs by dzongkhag" panel fades in. live = open jobs; counts = jobs per dzongkhag; openJob = show a job; start = sign-up helper
function Stage({ live, counts, openJob, start }) {
  // refs = handles to page elements: section, canvas, the 3D map's controls (api), hover label, dzongkhag labels, hero text, panel, big word
  const sec = useRef(null), cv = useRef(null), api = useRef(null), tip = useRef(null), majors = useRef({}), hovRef = useRef(null), hero = useRef(null), panel = useRef(null), big = useRef(null)
  // hov = hovered dzongkhag; sel = selected one; q = search text; no3d = 3D not supported; exploring = the panel is showing
  const [hov, setHov] = useState(null), [sel, setSel] = useState('Thimphu'), [q, setQ] = useState(''), [no3d, setNo3d] = useState(false), [exploring, setExp] = useState(false)
  // inPanel = scrolled down to the panel; selRef = the latest chosen dzongkhag (for code that runs later);
  // words = dzongkhags with jobs, most jobs first; wi = which word is showing; word = the big word behind the mountains
  const inPanel = useRef(false), selRef = useRef('Thimphu'), words = useMemo(() => Object.keys(counts).filter(n => n !== 'Remote').sort((a, b) => counts[b] - counts[a]), [counts]), [wi, setWi] = useState(0), word = words[wi % words.length] || 'Bhutan'
  // keep these handles up to date (the 3D map's code reads them when the mouse moves)
  selRef.current = sel
  hovRef.current = hov
  const { me } = useStore()
  // list = open jobs in the selected dzongkhag (or remote jobs)
  const list = live.filter(j => sel === 'Remote' ? j.location === 'Remote' : dzOf(j.location) === sel)

  // scroll down to where the panel is fully shown
  const scrollToExplore = () => { const s = sec.current; scrollTo({ top: s.offsetTop + s.offsetHeight - innerHeight, behavior: calm() ? 'auto' : 'smooth' }) }
  // pick(name): select a dzongkhag (on the map too) and scroll to the panel if we aren't there
  const pick = n => { setSel(n); api.current?.select(n); if (!inPanel.current) scrollToExplore() }
  // a handle that always holds the newest pick() (the 3D map remembers only the first function it was given)
  const pickRef = useRef(pick); pickRef.current = pick

  // once, when the section appears: build the 3D map
  useEffect(() => {
    {
      try {
        api.current = createScene(cv.current, {
          // hovering sets hov; clicking a beacon picks that dzongkhag
          counts, onHover: setHov, onPick: n => pickRef.current(n),
          // every frame: move the hover label and the major-dzongkhag labels to sit above their beacons
          onFrame: project => {
            const put = (el, n) => { const p = el && n && project(n); if (p) el.style.transform = `translate(${p[0]}px,${p[1]}px) translate(-50%,-100%)` }
            put(tip.current, hovRef.current)
            for (const n in majors.current) put(majors.current[n], n)
          },
        })
        // start with Thimphu selected
        api.current.select('Thimphu')
      // if the browser can't draw 3D, hide the canvas
      } catch { setNo3d(true) }
    }
    // when leaving the page, free the 3D scene
    return () => { api.current?.dispose() }
  }, [])

  // on scroll: fade the hero out and the panel in, and tell the 3D scene how far we've scrolled
  useEffect(() => {
    const f = () => {
      const s = sec.current; if (!s) return
      // p = progress through the section (0 to 1)
      const p = ease((scrollY - s.offsetTop) / (s.offsetHeight - innerHeight))
      api.current?.setProgress(ease(p * 1.15))
      // h = hero visibility (fades out early); e = panel visibility (fades in after 55%)
      const h = ease(1 - p * 2.6), e = ease((p - .55) * 3.2)
      // fade/slide the hero text; `inert` makes hidden parts unclickable and skipped by the Tab key
      hero.current.style.opacity = h; hero.current.style.transform = `translateY(${(1 - h) * -50}px)`; hero.current.inert = h < .3
      panel.current.style.opacity = e; panel.current.style.transform = `translateY(${(1 - e) * 40}px)`; panel.current.inert = e < .3
      // entering the panel: re-select the chosen dzongkhag on the map; exploring controls the labels
      const was = inPanel.current; inPanel.current = e > .5; if (inPanel.current && !was) api.current?.select(selRef.current); setExp(e > .3)
      // the big word fades and grows away with the hero
      big.current.style.opacity = h; big.current.style.transform = `translateY(${(1 - h) * 60}px) scale(${1 + (1 - h) * .25})`
    }
    // run now, and again once the 3D map exists (checked every 100 milliseconds); then on every scroll and window resize
    f(); const id = setInterval(() => api.current && (f(), clearInterval(id)), 100)
    addEventListener('scroll', f, { passive: true }); addEventListener('resize', f)
    return () => { clearInterval(id); removeEventListener('scroll', f); removeEventListener('resize', f) }
  }, [])

  // the giant word behind the mountains and the lit beacon change together
  // every 3.4 s (only at the top, and only while the tab is visible) show the next dzongkhag
  useEffect(() => { if (calm()) return; const t = setInterval(() => { if (!inPanel.current && !document.hidden) setWi(i => i + 1) }, 3400); return () => clearInterval(t) }, [])
  // when the word changes, light its beacon on the map
  useEffect(() => { if (!inPanel.current) api.current?.select(word) }, [word])

  // hero search: find the first open job matching the text, select its dzongkhag and open it; nothing found = clear the box
  const search = e => { e.preventDefault(); const t = q.trim().toLowerCase(); const hit = live.find(j => t && [j.title, j.company, j.location, j.category].join(' ').toLowerCase().includes(t)); const dz = hit && dzOf(hit.location); pick(dz || 'Thimphu'); if (hit) openJob(hit); else if (t) setQ('') }

  return (
    <section className="stage" ref={sec} id="top">
      <div className="stage-in">
        {/* the big word (e.g. "THIMPHU") with each letter animated in turn, and "N roles open now" */}
        <div className="bigword" ref={big} aria-hidden="true"><b key={word} style={{ '--n': Math.max(6, word.length) }}>{[...word].map((c, i) => <i key={i} style={{ animationDelay: i * 45 + 'ms' }}>{c === ' ' ? ' ' : c}</i>)}</b><small key={word + 1}>{counts[word]} {counts[word] === 1 ? 'role' : 'roles'} open now</small></div>
        {/* the canvas the 3D map draws into (described for screen readers) */}
        <canvas ref={cv} className={no3d ? 'off' : ''} aria-label="3D map of Bhutan with open jobs in each dzongkhag. Use the dzongkhag list to explore by keyboard." role="img" />
        {/* map labels: the major dzongkhags (hidden while hovered/selected or before exploring) and the hover label with its job count */}
        {!no3d && <div className="labels" aria-hidden="true">
          {MAJOR.map(n => <span key={n} ref={el => { if (el) majors.current[n] = el }} className={'lab' + (hov === n || !exploring || sel === n ? ' hide' : '')}>{n}</span>)}
          <span ref={tip} className={'lab tip' + (hov ? '' : ' hide')}>{hov}<b>{counts[hov] || 0} open</b></span>
        </div>}
        {/* hero text: headline, number of open roles, search form, and two buttons (job seeker / hire) */}
        <div className="hero" ref={hero}>
          <h1>Find work you love.<br />Hire people you trust.</h1>
          <div className="hero-r">
            <p>{live.length} open roles, from Haa to Samdrup Jongkhar. Tap a light to see who's hiring.</p>
            <form onSubmit={search} role="search"><Search size={19} aria-hidden="true" /><input id="hero-q" value={q} onChange={e => setQ(e.target.value)} placeholder="Job, skill or company" aria-label="Search jobs" /><button className="btn" aria-label="Search"><ArrowRight size={19} /></button></form>
            <div className="row"><button className="btn ghost" onClick={() => start('seeker')}>{me ? 'Open app' : 'Join as job seeker'}</button><button className="btn ghost" onClick={() => start('provider')}>Hire</button></div>
          </div>
        </div>
        {/* the panel: selected dzongkhag, its open-role count, up to 3 of its jobs (or "Try Thimphu"),
            and a button for every dzongkhag + Remote (greyed out where nothing is open) — the keyboard-friendly way to explore */}
        <aside className="explore" ref={panel} aria-label="Jobs by dzongkhag">
          <h2>{sel}</h2><p className="mut">{list.length ? `${list.length} open ${list.length > 1 ? 'roles' : 'role'}` : 'Nothing open here today'}</p>
          <div className="ex-jobs">{list.slice(0, 3).map(j => <button key={j.id} onClick={() => openJob(j)}><Avatar name={j.company} size={38} /><span><strong>{j.title}</strong><small>{j.company}</small></span><b>{j.salary}</b></button>)}
            {!list.length && <button onClick={() => pick('Thimphu')}><span><strong>Try Thimphu</strong><small>{counts.Thimphu} open roles</small></span><ArrowRight size={18} /></button>}</div>
          <div className="ex-dz" role="group" aria-label="Choose a dzongkhag">{[...DZONGKHAGS.map(d => d.name), 'Remote'].map(n => <button key={n} aria-pressed={sel === n} className={(n === 'Remote' ? live.some(j => j.location === n) : counts[n]) ? '' : 'none'} onClick={() => pick(n)}>{n}</button>)}</div>
        </aside>
      </div>
      {/* invisible marker that the "Explore" menu link scrolls to */}
      <span id="explore" className="anchor" />
    </section>
  )
}

// the three "how it works" steps: [title, text]
const STEPS = [
  ['Create your profile', 'Share your skills once. Your résumé travels with every application.'],
  ['Apply in one tap', 'Choose a role, add a short note and send. Employers publish in three.'],
  ['Connect and hire', 'Message, interview and decide, with the status visible to both sides.'],
]
// How: a tall section; as you scroll, the active step changes and a 3D phone turns and shows that step's screen
function How() {
  // sec = section; ph = the phone; n = active step (0-2)
  const sec = useRef(null), ph = useRef(null), [n, setN] = useState(0)
  useEffect(() => {
    const f = () => {
      // p = progress through the section (0-1); each third is one step
      const s = sec.current, p = ease((scrollY - s.offsetTop) / (s.offsetHeight - innerHeight))
      setN(Math.min(2, Math.floor(p * 3)))
      // turn the phone left-to-right and tilt it as you scroll
      if (!calm()) { ph.current.style.setProperty('--py', (-26 + p * 52) + 'deg'); ph.current.style.setProperty('--px', (10 - Math.sin(p * 3.14) * 8) + 'deg') }
    }
    f(); addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f)
  }, [])
  // jump(i): scroll to the middle of step i (clicking a step)
  const jump = i => { const s = sec.current; scrollTo({ top: s.offsetTop + (s.offsetHeight - innerHeight) * (i + .5) / 3, behavior: calm() ? 'auto' : 'smooth' }) }
  return (
    <section className="how" ref={sec} id="how">
      <div className="how-in wrap">
        {/* the three steps; the active one is highlighted */}
        <div className="how-c"><h2>Three steps to hired.</h2>
          <ol>{STEPS.map(([t, d], i) => <li key={t} className={i === n ? 'on' : ''}><button onClick={() => jump(i)} aria-current={i === n ? 'step' : undefined}><h3>{t}</h3><p>{d}</p></button></li>)}</ol></div>
        {/* the phone mock-up with three screens; only the active step's screen is shown ("on"):
            1. a profile 92% complete, 2. a job card with Apply now, 3. a chat ending in "Accepted" */}
        <div className="phone-w" aria-hidden="true"><div className="phone" ref={ph}><i className="edge" /><div className="screen">
          <div className={'scr' + (n === 0 ? ' on' : '')}><Avatar name="Tenzin Wangmo" size={74} /><strong>Tenzin Wangmo</strong><small>UI Designer, Thimphu</small><div className="mini-tags">{['Figma', 'Research', 'Prototyping', 'Dzongkha'].map(x => <span key={x}>{x}</span>)}</div><div className="bar"><i style={{ width: n === 0 ? '92%' : '20%' }} /></div><small>Profile 92% complete</small></div>
          <div className={'scr' + (n === 1 ? ' on' : '')}><Avatar name="Thimphu Tech Hub" size={56} /><strong>UI Designer</strong><small>Thimphu Tech Hub</small><div className="mini-row"><span>Pay</span><b>Nu 45–60k</b></div><div className="mini-row"><span>Apply by</span><b>15 Dec</b></div><div className="mini-row"><span>Type</span><b>Full-time</b></div><div className="mini-btn">Apply now</div></div>
          <div className={'scr chat' + (n === 2 ? ' on' : '')}><small>Thimphu Tech Hub</small><p>Could you join us on Friday at 2pm?</p><p className="me">Yes, see you there.</p><p>It was great meeting you. Welcome to the team.</p><div className="hired"><Check size={16} /> Accepted</div></div>
        </div></div></div>
      </div>
    </section>
  )
}

// Hire: a mini "post a job" demo for employers. Type a role, slide the pay, and see the card; flip it to see its reach.
function Hire({ start }) {
  // title = typed role; pay = thousands of Ngultrum (12-100); posted = card flipped to the back
  const [title, setTitle] = useState(''), [pay, setPay] = useState(45), [posted, setPosted] = useState(false)
  return (
    <section className="hire" id="hire"><div className="wrap hire-in">
      {/* left: heading, role input, pay slider (--v colours the slider track up to the thumb), and the real "Post your first job free" button */}
      <Reveal className="copy"><h2>Ready to hire your next teammate?</h2><p>Try it. Type a role, set the pay and see what job seekers will see.</p>
        <label className="big-in"><span>Role</span><input id="try-role" maxLength={34} value={title} onChange={e => { setTitle(e.target.value); setPosted(false) }} placeholder="Trek photographer" /></label>
        <label className="big-in"><span>Monthly pay <b className="num">Nu {pay},000</b></span><input id="try-pay" type="range" min="12" max="100" value={pay} onChange={e => { setPay(+e.target.value); setPosted(false) }} style={{ '--v': (pay - 12) / .88 + '%' }} /></label>
        <button className="btn" onClick={() => start('provider')}><Plus size={18} />Post your first job free</button></Reveal>
      {/* right: a card that flips. Front = the job card preview with "See who it reaches". Back = "Visible in all 20 dzongkhags"
          (counting up) with "Back to the card". tabIndex keeps keyboard focus on the visible side only. */}
      <div className="flip-w"><Tilt className={'flip' + (posted ? ' done' : '')} max={14}>
        <div className="face"><div className="swipe-top"><Avatar name="Your company" size={52} /><span className="tag">Full-time</span></div><div><p className="mut">Your company</p><h3>{title || 'Trek photographer'}</h3></div><div className="swipe-foot"><strong>Nu {pay}k</strong><span>Thimphu</span></div><button className="btn ghost" onClick={() => setPosted(true)} tabIndex={posted ? -1 : 0}>See who it reaches</button></div>
        <div className="face back" aria-hidden={!posted}><p className="mut">Visible in all</p><div className="huge num">{posted ? <Count to={20} /> : 0}</div><p>dzongkhags the moment you post it.</p><button className="btn ghost" onClick={() => setPosted(false)} tabIndex={posted ? 0 : -1}><RotateCcw size={16} />Back to the card</button></div>
      </Tilt></div>
    </div></section>
  )
}
