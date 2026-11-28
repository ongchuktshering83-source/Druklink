import { useEffect, useMemo, useState } from 'react'
import { Search, Bookmark, ArrowRight, SlidersHorizontal, MessageSquare } from 'lucide-react'
import { Ring, JobFace } from '../fx'
import { Activity } from '../chart'
import { useStore, go, employerOf } from '../store'
import { CATEGORIES, TYPES, LOCATIONS } from '../data'
import { Avatar, Status, Tilt, Count, Sheet, Chips, Seg, Empty, JobDetail, SwipeDeck, Contact, day, left } from '../ui'

export const strength = u => Math.min(100, 40 + (u.headline ? 15 : 0) + (u.about.length > 20 ? 15 : 0) + (u.skills.length >= 3 ? 15 : 0) + (u.resumeName ? 15 : 0))
const match = (j, u) => { let s = 0; if (j.location === u.location) s += 2; if (j.location === 'Remote') s++; const t = (j.title + j.description + j.requirements + j.category).toLowerCase(); u.skills.forEach(k => { if (t.includes(k.toLowerCase())) s += 2 }); u.headline.toLowerCase().split(/\W+/).forEach(w => { if (w.length > 3 && t.includes(w)) s += 2 }); return s }
const useRanked = () => { const { jobs, me } = useStore(); return useMemo(() => jobs.filter(j => j.status === 'Live').sort((a, b) => match(b, me) - match(a, me)), [jobs, me]) }


export const SEEK = [{ key: 'apply', one: 'applied', many: 'applied', color: '#ff6b00' }, { key: 'save', one: 'saved', many: 'saved', color: '#ffc000' }, { key: 'view', one: 'job opened', many: 'jobs opened', color: '#5f84d8' }]
export function SeekerHome() {
  const store = useStore(), { me, apps } = store, mine = apps.filter(a => a.seekerId === me.id), ranked = useRanked().filter(j => !mine.some(a => a.jobId === j.id)), s = strength(me)
  const act = mine.filter(a => ['Shortlisted', 'Interview', 'Accepted'].includes(a.status)).length
  return <>
    <div className="home-g">
      <section className="show"><div className="show-t"><h1>{me.name.split(' ')[0]}, meet your<br /><i>next move.</i></h1><p className="mut">Spin the ring. Tap a card to open it.</p><a className="btn" href="#/app/discover">Start swiping</a></div>{ranked.length > 2 && <Ring label="Best matches" items={ranked.slice(0, 7)} render={j => <JobFace j={j} />} onOpen={j => go('/app/jobs/' + j.id)} />}</section>
      <a className="panel ring-p" href="#/app/profile"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" /><circle className="v" cx="60" cy="60" r="52" pathLength="100" strokeDasharray={`${s} 100`} /></svg><strong className="num"><Count to={s} suffix="%" /></strong><span>{s === 100 ? 'Profile complete' : 'Complete your profile'}</span></a>
      <dl className="panel nums"><div><dt>Applications</dt><dd><Count to={mine.length} /></dd></div><div><dt>In progress</dt><dd><Count to={act} /></dd></div><div><dt>Saved</dt><dd><Count to={me.saved.length} /></dd></div></dl>
      <Activity title="Your activity" events={store.log.filter(e => e.u === me.id)} kinds={SEEK} empty="Nothing yet this week. Open, save or apply for a job and it shows up here." />
    </div>
    <div className="sec-h"><h2>Recommended</h2><a className="more" href="#/app/jobs">All jobs <ArrowRight size={17} /></a></div>
    <div className="rec">{ranked.slice(7, 11).map(j => <Tilt as="a" key={j.id} className="panel rec-c" href={'#/app/jobs/' + j.id}><Avatar name={j.company} /><div><h3>{j.title}</h3><p className="mut">{j.company}, {j.location}</p></div><strong>{j.salary}</strong></Tilt>)}</div>
  </>
}

export function Discover({ onApply }) {
  const { me, apps, act } = useStore(), ranked = useRanked()
  const [pool] = useState(() => ranked.filter(j => !me.saved.includes(j.id) && !apps.some(a => a.seekerId === me.id && a.jobId === j.id))), [open, setOpen] = useState(null)
  return <div className="disc"><h1 className="h">Discover</h1><p className="mut">Drag, tap the buttons, or use your arrow keys.</p>
    <SwipeDeck jobs={pool} onOpen={setOpen} onRight={j => { act.save(j.id); act.say(j.title + ' saved') }} />
    <Sheet side open={!!open} onClose={() => setOpen(null)} title="Job details">{open && <JobDetail job={open} onApply={j => { setOpen(null); onApply(j) }} />}</Sheet></div>
}

export function Jobs({ id, query, onApply }) {
  const { jobs, me, apps, act } = useStore()
  const [tab, setTab] = useState('all'), [q, setQ] = useState(''), [type, setType] = useState('All'), [cat, setCat] = useState(query.get('c') || ''), [loc, setLoc] = useState(''), [sort, setSort] = useState('match'), [filt, setFilt] = useState(false)
  const [wide, setWide] = useState(() => matchMedia('(min-width:1080px)').matches)
  useEffect(() => { const m = matchMedia('(min-width:1080px)'), f = () => setWide(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [])
  const list = useMemo(() => jobs.filter(j => (tab === 'saved' ? me.saved.includes(j.id) : j.status === 'Live') && (type === 'All' || j.type === type) && (!cat || j.category === cat) && (!loc || j.location === loc) && (j.title + j.company + j.location + j.category + j.description).toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => sort === 'soon' ? a.applyBy.localeCompare(b.applyBy) : match(b, me) - match(a, me)), [jobs, me, tab, type, cat, loc, q, sort])
  useEffect(() => { if (id) act.view(id) }, [id])
  const picked = jobs.find(j => j.id === id), shown = picked || (wide ? list[0] : null)
  const clear = () => { setQ(''); setType('All'); setCat(''); setLoc('') }
  const n = (cat ? 1 : 0) + (loc ? 1 : 0)
  return <>
    <div className="sec-h first"><h1 className="h">Jobs</h1><Seg label="Show" items={[['all', 'Open'], ['saved', `Saved ${me.saved.length}`]]} value={tab} onChange={setTab} /></div>
    <div className="find"><div className="find-q"><Search size={19} /><input id="job-q" value={q} onChange={e => setQ(e.target.value)} placeholder="Role, skill, company or place" aria-label="Search jobs" /><button className="icon" aria-expanded={filt} aria-label="More filters" onClick={() => setFilt(!filt)}><SlidersHorizontal size={19} />{n > 0 && <b>{n}</b>}</button></div>
      <Chips label="Job type" items={['All', ...TYPES]} value={type} onChange={setType} />
      {filt && <div className="filt"><select id="f-cat" aria-label="Field" value={cat} onChange={e => setCat(e.target.value)}><option value="">Any field</option>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select><select id="f-loc" aria-label="Place" value={loc} onChange={e => setLoc(e.target.value)}><option value="">Anywhere</option>{LOCATIONS.map(c => <option key={c}>{c}</option>)}</select><select id="f-sort" aria-label="Sort" value={sort} onChange={e => setSort(e.target.value)}><option value="match">Best match</option><option value="soon">Closing soon</option></select></div>}</div>
    <p className="mut count" aria-live="polite">{list.length} {list.length === 1 ? 'role' : 'roles'}{cat && ' in ' + cat}</p>
    {!list.length ? <Empty title={tab === 'saved' ? 'Nothing saved here' : 'No roles match'} text={tab === 'saved' ? 'Swipe right in Discover, or save a role from the list.' : 'Try a broader search.'}><button className="btn ghost" onClick={() => tab === 'saved' ? go('/app/discover') : clear()}>{tab === 'saved' ? 'Open Discover' : 'Clear filters'}</button></Empty> :
      <div className="split"><ul className="jlist">{list.map(j => { const ap = apps.some(a => a.jobId === j.id && a.seekerId === me.id), sv = me.saved.includes(j.id), d = left(j.applyBy); return <li key={j.id} className={shown?.id === j.id ? 'on' : ''}><button className="jrow" onClick={() => go('/app/jobs/' + j.id)}><Avatar name={j.company} /><span><strong>{j.title}</strong><small>{j.company}, {j.location}</small><em>{j.salary}<i>{j.type}</i>{ap ? <b className="ok">Applied</b> : j.status === 'Closed' ? <b>Closed</b> : d <= 14 && <b>{d <= 0 ? 'Last day' : d + ' days left'}</b>}</em></span></button>{ap && <button className="icon" aria-label={'Message ' + j.company} title={'Message ' + j.company} onClick={() => go('/app/inbox?to=' + encodeURIComponent(employerOf(j)))}><MessageSquare size={19} /></button>}<button className="icon" aria-pressed={sv} aria-label={(sv ? 'Remove ' : 'Save ') + j.title} onClick={() => { act.save(j.id); act.say(sv ? 'Removed from saved' : 'Saved') }}><Bookmark size={19} fill={sv ? 'currentColor' : 'none'} /></button></li> })}</ul>
        {wide && shown && <div className="panel jpane" key={shown.id}><JobDetail job={shown} onApply={onApply} /></div>}</div>}
    <Sheet side open={!wide && !!picked} onClose={() => go('/app/jobs')} title="Job details">{picked && <JobDetail job={picked} onApply={onApply} />}</Sheet>
  </>
}

const FLOW = ['New', 'Shortlisted', 'Interview', 'Accepted']
export function Applications() {
  const { me, apps, jobs, act } = useStore(), mine = apps.filter(a => a.seekerId === me.id), [ask, setAsk] = useState(null)
  return <><h1 className="h">Applications</h1>
    {!mine.length ? <Empty title="No applications yet" text="Find a role you like and apply in one tap."><a className="btn" href="#/app/jobs">Browse jobs</a></Empty> :
      <div className="apps">{mine.map(a => { const j = jobs.find(x => x.id === a.jobId), k = FLOW.indexOf(a.status); return <article key={a.id} className="panel app-c"><div className="detail-top"><Avatar name={j?.company || 'Employer'} /><div><h2>{j?.title || 'Role removed'}</h2><p className="mut">{j?.company}{j && ', apply by ' + day(j.applyBy)}</p></div><Status s={a.status} /></div>
        {a.status === 'Rejected' ? <p className="mut">This one didn't work out. Your saved roles are still open.</p> : <ol className="track">{FLOW.map((f, i) => <li key={f} className={i <= k ? 'on' : ''}><i />{f === 'New' ? 'Sent' : f}</li>)}</ol>}
        {a.note && <p className="quote">{a.note}</p>}
        {j && <Contact name={j.company} sub="Ask about your application, the interview or the role." to={employerOf(j)} />}
        <div className="row">{j && <a className="btn ghost sm" href={'#/app/jobs/' + j.id}>View role</a>}<button className="btn ghost sm" onClick={() => setAsk(a)}>Withdraw</button></div></article> })}</div>}
    <Sheet open={!!ask} onClose={() => setAsk(null)} title="Withdraw application?"><p>The employer will no longer see it.</p><div className="row end"><button className="btn ghost" onClick={() => setAsk(null)}>Keep it</button><button className="btn bad" onClick={() => { act.withdraw(ask.id); setAsk(null) }}>Withdraw</button></div></Sheet>
  </>
}
