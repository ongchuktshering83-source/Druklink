// FILE: client/src/pages/Seeker.jsx
// PURPOSE: the pages for job seekers: Home (dashboard), Discover (swipe cards), Jobs (search list), Applications (tracking).

// React helpers ('hooks'): useEffect (run code after the page appears), useMemo (remember a worked-out value until its inputs change), useState (values that change)
import { useEffect, useMemo, useState } from 'react'
// icons
import { Search, Bookmark, ArrowRight, SlidersHorizontal, MessageSquare } from 'lucide-react'
// 3D card ring and job card face
import { Ring, JobFace } from '../fx'
// the 7-day activity chart
import { Activity } from '../chart'
import { useStore, go, employerOf } from '../store'
// fixed lists for the filters
import { CATEGORIES, TYPES, LOCATIONS } from '../data'
// shared UI pieces and date helpers
import { Avatar, Status, Tilt, Count, Sheet, Chips, Seg, Empty, JobDetail, SwipeDeck, Contact, day, left } from '../ui'

// strength(user): profile completeness in %: 40 to start, +15 each for a headline, an "about" over 20 letters, 3+ skills and a CV (max 100)
export const strength = u => Math.min(100, 40 + (u.headline ? 15 : 0) + (u.about.length > 20 ? 15 : 0) + (u.skills.length >= 3 ? 15 : 0) + (u.resumeName ? 15 : 0))
// match(job, user): a simple "how well does this job fit me" score: +2 same place, +1 remote, +2 for each of my skills
// found in the job's text, +2 for each longer word of my headline found in it
const match = (j, u) => { let s = 0; if (j.location === u.location) s += 2; if (j.location === 'Remote') s++; const t = (j.title + j.description + j.requirements + j.category).toLowerCase(); u.skills.forEach(k => { if (t.includes(k.toLowerCase())) s += 2 }); u.headline.toLowerCase().split(/\W+/).forEach(w => { if (w.length > 3 && t.includes(w)) s += 2 }); return s }
// useRanked(): open jobs sorted best match first (recalculated only when jobs or my profile change)
const useRanked = () => { const { jobs, me } = useStore(); return useMemo(() => jobs.filter(j => j.status === 'Live').sort((a, b) => match(b, me) - match(a, me)), [jobs, me]) }


// the three kinds of activity shown in the seeker's chart, with their labels and colours
export const SEEK = [{ key: 'apply', one: 'applied', many: 'applied', color: '#ff6b00' }, { key: 'save', one: 'saved', many: 'saved', color: '#ffc000' }, { key: 'view', one: 'job opened', many: 'jobs opened', color: '#5f84d8' }]
// HOME page for job seekers (#/app)
export function SeekerHome() {
  // mine = my applications; ranked = best-matching jobs I haven't applied to; s = profile strength
  const store = useStore(), { me, apps } = store, mine = apps.filter(a => a.seekerId === me.id), ranked = useRanked().filter(j => !mine.some(a => a.jobId === j.id)), s = strength(me)
  // act = applications that are moving forward (shortlisted, interview, accepted)
  const act = mine.filter(a => ['Shortlisted', 'Interview', 'Accepted'].includes(a.status)).length
  return <>
    <div className="home-g">
      {/* greeting with first name, "Start swiping" button, and a ring of the top 7 matches (if there are more than 2) */}
      <section className="show"><div className="show-t"><h1>{me.name.split(' ')[0]}, meet your<br /><i>next move.</i></h1><p className="mut">Spin the ring. Tap a card to open it.</p><a className="btn" href="#/app/discover">Start swiping</a></div>{ranked.length > 2 && <Ring label="Best matches" items={ranked.slice(0, 7)} render={j => <JobFace j={j} />} onOpen={j => go('/app/jobs/' + j.id)} />}</section>
      {/* profile strength circle: a drawn ring filled s% of the way round, with a counting number; click it to open the profile */}
      <a className="panel ring-p" href="#/app/profile"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" /><circle className="v" cx="60" cy="60" r="52" pathLength="100" strokeDasharray={`${s} 100`} /></svg><strong className="num"><Count to={s} suffix="%" /></strong><span>{s === 100 ? 'Profile complete' : 'Complete your profile'}</span></a>
      {/* three numbers: applications, in progress, saved */}
      <dl className="panel nums"><div><dt>Applications</dt><dd><Count to={mine.length} /></dd></div><div><dt>In progress</dt><dd><Count to={act} /></dd></div><div><dt>Saved</dt><dd><Count to={me.saved.length} /></dd></div></dl>
      {/* my activity chart for the last 7 days */}
      <Activity title="Your activity" events={store.log.filter(e => e.u === me.id)} kinds={SEEK} empty="Nothing yet this week. Open, save or apply for a job and it shows up here." />
    </div>
    {/* "Recommended": matches 8 to 11 as tilting cards linking to each job */}
    <div className="sec-h"><h2>Recommended</h2><a className="more" href="#/app/jobs">All jobs <ArrowRight size={17} /></a></div>
    <div className="rec">{ranked.slice(7, 11).map(j => <Tilt as="a" key={j.id} className="panel rec-c" href={'#/app/jobs/' + j.id}><Avatar name={j.company} /><div><h3>{j.title}</h3><p className="mut">{j.company}, {j.location}</p></div><strong>{j.salary}</strong></Tilt>)}</div>
  </>
}

// DISCOVER page (#/app/discover): swipe through matching jobs
export function Discover({ onApply }) {
  const { me, apps, act } = useStore(), ranked = useRanked()
  // pool = matching jobs not saved or applied yet; worked out once when the page opens (so cards don't jump around); open = job shown in detail
  const [pool] = useState(() => ranked.filter(j => !me.saved.includes(j.id) && !apps.some(a => a.seekerId === me.id && a.jobId === j.id))), [open, setOpen] = useState(null)
  // the swipe deck (right = save with a toast; tap = open details) and a side dialog with the job details and Apply
  return <div className="disc"><h1 className="h">Discover</h1><p className="mut">Drag, tap the buttons, or use your arrow keys.</p>
    <SwipeDeck jobs={pool} onOpen={setOpen} onRight={j => { act.save(j.id); act.say(j.title + ' saved') }} />
    <Sheet side open={!!open} onClose={() => setOpen(null)} title="Job details">{open && <JobDetail job={open} onApply={j => { setOpen(null); onApply(j) }} />}</Sheet></div>
}

// JOBS page (#/app/jobs and #/app/jobs/<id>): search, filter and browse; id = the job being viewed
export function Jobs({ id, query, onApply }) {
  const { jobs, me, apps, act } = useStore()
  // tab = open or saved; q = search text; type/cat/loc = filters (cat can come from ?c= in the address); sort = best match or closing soon; filt = filter row open
  const [tab, setTab] = useState('all'), [q, setQ] = useState(''), [type, setType] = useState('All'), [cat, setCat] = useState(query.get('c') || ''), [loc, setLoc] = useState(''), [sort, setSort] = useState('match'), [filt, setFilt] = useState(false)
  // wide = screen at least 1080px wide (then the list and the details show side by side)
  const [wide, setWide] = useState(() => matchMedia('(min-width:1080px)').matches)
  // keep `wide` updated when the window is resized
  useEffect(() => { const m = matchMedia('(min-width:1080px)'), f = () => setWide(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [])
  // list = jobs that pass every filter: saved tab = only saved jobs, otherwise only open ones; type, field and place filters;
  // and the search text found in title/company/place/field/description. Sorted by apply-by date or by match score.
  const list = useMemo(() => jobs.filter(j => (tab === 'saved' ? me.saved.includes(j.id) : j.status === 'Live') && (type === 'All' || j.type === type) && (!cat || j.category === cat) && (!loc || j.location === loc) && (j.title + j.company + j.location + j.category + j.description).toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => sort === 'soon' ? a.applyBy.localeCompare(b.applyBy) : match(b, me) - match(a, me)), [jobs, me, tab, type, cat, loc, q, sort])
  // when a job is opened, record a view (for the chart and view count)
  useEffect(() => { if (id) act.view(id) }, [id])
  // picked = the job in the address; shown = that one, or on wide screens the first in the list
  const picked = jobs.find(j => j.id === id), shown = picked || (wide ? list[0] : null)
  // clear(): reset search and filters
  const clear = () => { setQ(''); setType('All'); setCat(''); setLoc('') }
  // n = how many extra filters are on (shown as a badge on the filter button)
  const n = (cat ? 1 : 0) + (loc ? 1 : 0)
  return <>
    {/* title, and the Open / Saved switch */}
    <div className="sec-h first"><h1 className="h">Jobs</h1><Seg label="Show" items={[['all', 'Open'], ['saved', `Saved ${me.saved.length}`]]} value={tab} onChange={setTab} /></div>
    {/* search box with a filter button; job type chips; and (when opened) dropdowns for field, place and sort order */}
    <div className="find"><div className="find-q"><Search size={19} /><input id="job-q" value={q} onChange={e => setQ(e.target.value)} placeholder="Role, skill, company or place" aria-label="Search jobs" /><button className="icon" aria-expanded={filt} aria-label="More filters" onClick={() => setFilt(!filt)}><SlidersHorizontal size={19} />{n > 0 && <b>{n}</b>}</button></div>
      <Chips label="Job type" items={['All', ...TYPES]} value={type} onChange={setType} />
      {filt && <div className="filt"><select id="f-cat" aria-label="Field" value={cat} onChange={e => setCat(e.target.value)}><option value="">Any field</option>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select><select id="f-loc" aria-label="Place" value={loc} onChange={e => setLoc(e.target.value)}><option value="">Anywhere</option>{LOCATIONS.map(c => <option key={c}>{c}</option>)}</select><select id="f-sort" aria-label="Sort" value={sort} onChange={e => setSort(e.target.value)}><option value="match">Best match</option><option value="soon">Closing soon</option></select></div>}</div>
    {/* "12 roles in Design" (read aloud when it changes) */}
    <p className="mut count" aria-live="polite">{list.length} {list.length === 1 ? 'role' : 'roles'}{cat && ' in ' + cat}</p>
    {/* Nothing found: an empty message with a button (Open Discover, or Clear filters).
        Otherwise: the list. Each row shows avatar, title, company/place, salary, type and a badge (Applied / Closed / days left
        when 14 or fewer), a Message button if I applied, and a bookmark button. On wide screens the selected job's details
        show beside the list. */}
    {!list.length ? <Empty title={tab === 'saved' ? 'Nothing saved here' : 'No roles match'} text={tab === 'saved' ? 'Swipe right in Discover, or save a role from the list.' : 'Try a broader search.'}><button className="btn ghost" onClick={() => tab === 'saved' ? go('/app/discover') : clear()}>{tab === 'saved' ? 'Open Discover' : 'Clear filters'}</button></Empty> :
      <div className="split"><ul className="jlist">{list.map(j => { const ap = apps.some(a => a.jobId === j.id && a.seekerId === me.id), sv = me.saved.includes(j.id), d = left(j.applyBy); return <li key={j.id} className={shown?.id === j.id ? 'on' : ''}><button className="jrow" onClick={() => go('/app/jobs/' + j.id)}><Avatar name={j.company} /><span><strong>{j.title}</strong><small>{j.company}, {j.location}</small><em>{j.salary}<i>{j.type}</i>{ap ? <b className="ok">Applied</b> : j.status === 'Closed' ? <b>Closed</b> : d <= 14 && <b>{d <= 0 ? 'Last day' : d + ' days left'}</b>}</em></span></button>{ap && <button className="icon" aria-label={'Message ' + j.company} title={'Message ' + j.company} onClick={() => go('/app/inbox?to=' + encodeURIComponent(employerOf(j)))}><MessageSquare size={19} /></button>}<button className="icon" aria-pressed={sv} aria-label={(sv ? 'Remove ' : 'Save ') + j.title} onClick={() => { act.save(j.id); act.say(sv ? 'Removed from saved' : 'Saved') }}><Bookmark size={19} fill={sv ? 'currentColor' : 'none'} /></button></li> })}</ul>
        {wide && shown && <div className="panel jpane" key={shown.id}><JobDetail job={shown} onApply={onApply} /></div>}</div>}
    {/* on narrow screens the job details open in a side dialog instead; closing goes back to the list */}
    <Sheet side open={!wide && !!picked} onClose={() => go('/app/jobs')} title="Job details">{picked && <JobDetail job={picked} onApply={onApply} />}</Sheet>
  </>
}

// the stages shown on the progress track (Rejected is shown as a message instead)
const FLOW = ['New', 'Shortlisted', 'Interview', 'Accepted']
// APPLICATIONS page (#/app/applications): track my applications
export function Applications() {
  // mine = my applications; ask = the application I'm about to withdraw (opens a confirm dialog)
  const { me, apps, jobs, act } = useStore(), mine = apps.filter(a => a.seekerId === me.id), [ask, setAsk] = useState(null)
  return <><h1 className="h">Applications</h1>
    {/* No applications: a message with a "Browse jobs" button. Otherwise one card per application: the job (or "Role removed"),
        its status, a progress track (steps up to the current one are lit; "New" is shown as "Sent") or a kind message if
        rejected, my cover note, a contact strip to message the employer, and View role / Withdraw buttons. */}
    {!mine.length ? <Empty title="No applications yet" text="Find a role you like and apply in one tap."><a className="btn" href="#/app/jobs">Browse jobs</a></Empty> :
      <div className="apps">{mine.map(a => { const j = jobs.find(x => x.id === a.jobId), k = FLOW.indexOf(a.status); return <article key={a.id} className="panel app-c"><div className="detail-top"><Avatar name={j?.company || 'Employer'} /><div><h2>{j?.title || 'Role removed'}</h2><p className="mut">{j?.company}{j && ', apply by ' + day(j.applyBy)}</p></div><Status s={a.status} /></div>
        {a.status === 'Rejected' ? <p className="mut">This one didn't work out. Your saved roles are still open.</p> : <ol className="track">{FLOW.map((f, i) => <li key={f} className={i <= k ? 'on' : ''}><i />{f === 'New' ? 'Sent' : f}</li>)}</ol>}
        {a.note && <p className="quote">{a.note}</p>}
        {j && <Contact name={j.company} sub="Ask about your application, the interview or the role." to={employerOf(j)} />}
        <div className="row">{j && <a className="btn ghost sm" href={'#/app/jobs/' + j.id}>View role</a>}<button className="btn ghost sm" onClick={() => setAsk(a)}>Withdraw</button></div></article> })}</div>}
    {/* confirm dialog before withdrawing */}
    <Sheet open={!!ask} onClose={() => setAsk(null)} title="Withdraw application?"><p>The employer will no longer see it.</p><div className="row end"><button className="btn ghost" onClick={() => setAsk(null)}>Keep it</button><button className="btn bad" onClick={() => { act.withdraw(ask.id); setAsk(null) }}>Withdraw</button></div></Sheet>
  </>
}
