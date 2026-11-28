import { useState } from 'react'
import { ArrowRight, Check, Plus } from 'lucide-react'
import { Ring, party } from '../fx'
import { useStore, go } from '../store'
import { CATEGORIES, TYPES, LOCATIONS, STAGES } from '../data'
import { Avatar, Status, Tilt, Count, Sheet, Field, Empty, Chips, Contact, day } from '../ui'
import { Activity } from '../chart'
import { Locked } from './Plans'

const useMine = () => { const { me, jobs, apps } = useStore(); const mine = jobs.filter(j => j.providerId === me.id), ids = new Set(mine.map(j => j.id)); return { mine, inbox: apps.filter(a => ids.has(a.jobId)) } }

export function ProviderHome() {
  const { me } = useStore(), { mine, inbox } = useMine(), c = s => inbox.filter(a => s.includes(a.status)).length, fresh = c(['New'])
  return <>
    <div className="home-g">
      <section className="show"><div className="show-t"><h1>{fresh ? <>{fresh} {fresh > 1 ? 'people' : 'person'}<br /><i>waiting on you.</i></> : <>All caught up.<br /><i>Go bigger.</i></>}</h1><p className="mut">{me.name}</p><a className="btn" href={fresh ? '#/app/applicants' : '#/app/post'}>{fresh ? 'Review now' : 'Post a job'}</a></div>{inbox.length > 2 && <Ring label="Applicants" items={inbox.slice(0, 7)} render={a => <><span className="swipe-top"><Avatar name={a.name} size={44} /><span className="tag">{a.status}</span></span><strong>{a.name}</strong><small>{mine.find(j => j.id === a.jobId)?.title}</small><em>{a.exp}</em></>} onOpen={() => go('/app/applicants')} />}</section>
      <dl className="panel nums two"><div><dt>Open jobs</dt><dd><Count to={mine.filter(j => j.status === 'Live').length} /></dd></div><div><dt>Applicants</dt><dd><Count to={inbox.length} /></dd></div><div><dt>Shortlisted</dt><dd><Count to={c(['Shortlisted', 'Interview'])} /></dd></div><div><dt>Hired</dt><dd><Count to={c(['Accepted'])} /></dd></div></dl>
      <Activity title="Applicants this week" events={inbox.map(a => ({ k: 'apply', at: a.at || 0 }))} kinds={[{ key: 'apply', one: 'applicant', many: 'applicants', color: '#ff6b00' }]} empty="No applicants in the last 7 days. New applications appear here the day they arrive." />
    </div>
    <div className="sec-h"><h2>Job performance</h2><a className="more" href="#/app/manage">Manage jobs <ArrowRight size={17} /></a></div>
    <ul className="panel perf">{mine.map(j => { const n = inbox.filter(a => a.jobId === j.id).length; return <li key={j.id}><strong>{j.title}</strong><span className="mut">{j.views} views</span><span className="pbar"><i style={{ width: Math.min(100, j.views ? n / j.views * 2000 : 0) + '%' }} /></span><b className="num">{n} applied</b></li> })}{!mine.length && <li className="mut">Your jobs will appear here.</li>}</ul>
  </>
}

const BLANK = { title: '', category: 'Design', type: 'Full-time', location: 'Thimphu', salary: '', description: '', req: '', applyBy: '2026-12-31' }
export function PostJob() {
  const { me, act, locked } = useStore(), [s, setS] = useState(0), [f, setF] = useState(BLANK), [done, setDone] = useState(null), [err, setErr] = useState('')
  const up = k => e => { setF({ ...f, [k]: e.target?.value ?? e }); setErr('') }
  const pay = f.salary.trim() ? 'Nu ' + f.salary.replace(/^Nu\s*/i, '') : 'Set the pay'
  const next = e => { e.preventDefault(); if (s < 2) return setS(s + 1); if (!f.title.trim() || !f.salary.trim() || !f.description.trim()) { setErr('Add a title, pay and description before posting.'); setS(!f.title.trim() ? 0 : 1); return } const { req, ...r } = f; act.post({ ...r, title: f.title.trim(), salary: pay, requirements: req.split('\n').map(x => x.trim()).filter(Boolean) })?.then(j => { if (!j) return; setDone(j); act.say('Job posted'); setTimeout(party, 150) }) }
  if (locked) return <><h1 className="h">Post a job</h1><Locked what="Posting a job" /></>
  if (done) return <div className="sent posted"><div className="plane" aria-hidden="true"><Check size={42} /></div><h1 className="h">{done.title} is live.</h1><p className="mut">Job seekers across Bhutan can see it now.</p><div className="row"><a className="btn" href="#/app/manage">View my jobs</a><button className="btn ghost" onClick={() => { setDone(null); setF(BLANK); setS(0) }}>Post another</button></div></div>
  return <><h1 className="h">Post a job</h1>
    <div className="wiz"><form className="wiz-f" onSubmit={next}>
      <ol className="steps">{['Basics', 'Details', 'Review'].map((x, i) => <li key={x}><button type="button" aria-current={s === i ? 'step' : undefined} className={i <= s ? 'on' : ''} onClick={() => setS(i)}>{x}</button></li>)}</ol>
      {err && <p className="err" role="alert">{err}</p>}
      {s === 0 && <><Field label="Job title"><input id="p-title" required value={f.title} onChange={up('title')} placeholder="Senior UI Designer" /></Field><div className="field"><span>Field</span><Chips label="Field" items={CATEGORIES} value={f.category} onChange={up('category')} /></div><div className="field"><span>Type</span><Chips label="Type" items={TYPES} value={f.type} onChange={up('type')} /></div></>}
      {s === 1 && <><div className="two-c"><Field label="Location"><select id="p-loc" value={f.location} onChange={up('location')}>{LOCATIONS.map(l => <option key={l}>{l}</option>)}</select></Field><Field label="Apply by"><input id="p-by" type="date" required min={new Date().toISOString().slice(0, 10)} value={f.applyBy} onChange={up('applyBy')} /></Field></div><Field label="Monthly pay in Ngultrum"><input id="p-pay" required value={f.salary} onChange={up('salary')} placeholder="45–60k" /></Field><Field label="Description"><textarea id="p-desc" required rows={4} value={f.description} onChange={up('description')} placeholder="What will they do each week?" /></Field><Field label="Requirements" hint="One per line, optional"><textarea id="p-req" rows={3} value={f.req} onChange={up('req')} /></Field></>}
      {s === 2 && <dl className="review">{[['Title', f.title || 'Missing'], ['Field', f.category], ['Type', f.type], ['Location', f.location], ['Pay', pay], ['Apply by', day(f.applyBy)], ['Description', f.description || 'Missing']].map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>}
      <div className="row end">{s > 0 && <button type="button" className="btn ghost" onClick={() => setS(s - 1)}>Back</button>}<button className="btn">{s === 2 ? 'Post job' : 'Continue'}</button></div></form>
      <div className="wiz-p"><Tilt className="swipe live" max={14}><div className="swipe-top"><Avatar name={me.name} size={52} /><span className="tag">{f.type}</span></div><div><p className="mut">{me.name}</p><h3>{f.title || 'Your job title'}</h3></div><p className="swipe-txt">{f.description || 'The description appears here as you type.'}</p><div className="swipe-foot"><strong>{pay}</strong><span>{f.location}</span></div></Tilt><p className="mut">Live preview</p></div></div></>
}

export function Manage() {
  const { act } = useStore(), { mine, inbox } = useMine(), [ed, setEd] = useState(null), [del, setDel] = useState(null)
  const up = k => e => setEd({ ...ed, [k]: e.target.value })
  return <><div className="sec-h first"><h1 className="h">Jobs</h1><a className="btn sm" href="#/app/post"><Plus size={17} />Post a job</a></div>
    {!mine.length ? <Empty title="No jobs yet" text="Your first post takes about two minutes."><a className="btn" href="#/app/post">Post a job</a></Empty> :
      <div className="mgrid">{mine.map(j => { const as = inbox.filter(a => a.jobId === j.id); return <article key={j.id} className="panel mjob"><div className="sec-h first"><h2>{j.title}</h2><Status s={j.status} /></div><p className="mut">{j.location}, {j.type}, apply by {day(j.applyBy)}</p>
        <dl className="nums sm"><div><dt>Views</dt><dd>{j.views}</dd></div><div><dt>Applied</dt><dd>{as.length}</dd></div><div><dt>Shortlisted</dt><dd>{as.filter(a => ['Shortlisted', 'Interview'].includes(a.status)).length}</dd></div></dl>
        {as.length > 0 && <div className="contacts">{as.slice(0, 2).map(a => <Contact key={a.id} name={a.name} sub={a.status + ' · ' + a.email} to={a.seekerId} />)}{as.length > 2 && <a className="lnk" href="#/app/inbox">+{as.length - 2} more in Inbox</a>}</div>}
        <div className="row"><a className="btn ghost sm" href={'#/app/applicants?j=' + j.id}>Applicants</a><button className="btn ghost sm" onClick={() => setEd(j)}>Edit</button><button className="btn ghost sm" onClick={() => { const c = j.status === 'Live'; if (act.editJob(j.id, { status: c ? 'Closed' : 'Live' })) act.say(c ? 'Job closed' : 'Job reopened') }}>{j.status === 'Live' ? 'Close' : 'Reopen'}</button><button className="btn ghost sm" onClick={() => setDel(j)}>Delete</button></div></article> })}</div>}
    <Sheet side open={!!ed} onClose={() => setEd(null)} title="Edit job">{ed && <form onSubmit={e => { e.preventDefault(); if (act.editJob(ed.id, ed)) act.say('Changes saved'); setEd(null) }}><Field label="Job title"><input id="e-t" required value={ed.title} onChange={up('title')} /></Field><div className="two-c"><Field label="Field"><select id="e-c" value={ed.category} onChange={up('category')}>{CATEGORIES.map(x => <option key={x}>{x}</option>)}</select></Field><Field label="Type"><select id="e-y" value={ed.type} onChange={up('type')}>{TYPES.map(x => <option key={x}>{x}</option>)}</select></Field><Field label="Location"><select id="e-l" value={ed.location} onChange={up('location')}>{LOCATIONS.map(x => <option key={x}>{x}</option>)}</select></Field><Field label="Apply by"><input id="e-b" type="date" value={ed.applyBy} onChange={up('applyBy')} /></Field></div><Field label="Pay"><input id="e-s" value={ed.salary} onChange={up('salary')} /></Field><Field label="Description"><textarea id="e-d" rows={4} value={ed.description} onChange={up('description')} /></Field><button className="btn full">Save changes</button></form>}</Sheet>
    <Sheet open={!!del} onClose={() => setDel(null)} title={`Delete ${del?.title}?`}><p>Its applicants are removed too. This can't be undone.</p><div className="row end"><button className="btn ghost" onClick={() => setDel(null)}>Keep it</button><button className="btn bad" onClick={() => { act.removeJob(del.id); setDel(null) }}>Delete job</button></div></Sheet>
  </>
}

export function Applicants({ query }) {
  const { jobs, act, locked } = useStore(), { mine, inbox } = useMine()
  const [job, setJob] = useState(query.get('j') || ''), [who, setWho] = useState(null), [drag, setDrag] = useState(null), [over, setOver] = useState(null)
  const list = inbox.filter(a => !job || a.jobId === job), title = a => jobs.find(j => j.id === a.jobId)?.title, cur = inbox.find(a => a.id === who)
  const move = (id, st) => { if (locked) return act.upsell(true); const a = inbox.find(x => x.id === id); if (a && a.status !== st) { act.stage(id, st); act.say(`${a.name} moved to ${st}`); if (st === 'Accepted') party() } }
  return <><div className="sec-h first"><h1 className="h">Applicants</h1><select id="ap-job" className="pick" aria-label="Filter by job" value={job} onChange={e => setJob(e.target.value)}><option value="">All jobs</option>{mine.map(j => <option key={j.id} value={j.id}>{j.title}</option>)}</select></div>
    <p className="mut count">Drag a card to change its stage, or open it.</p>
    <div className="board">{STAGES.map(st => <section key={st} className={'col' + (over === st ? ' over' : '')} aria-label={st} onDragOver={e => { e.preventDefault(); setOver(st) }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null) }} onDrop={e => { e.preventDefault(); move(drag, st); setOver(null); setDrag(null) }}><h2>{st}<b className="num">{list.filter(a => a.status === st).length}</b></h2>
      {list.filter(a => a.status === st).map(a => <button key={a.id} draggable className={'cand' + (drag === a.id ? ' drag' : '')} onDragStart={e => { setDrag(a.id); e.dataTransfer.setData('text', a.id) }} onDragEnd={() => { setDrag(null); setOver(null) }} onClick={() => setWho(a.id)}><span className="detail-top"><Avatar name={a.name} size={38} /><span><strong>{a.name}</strong><small>{title(a)}</small></span></span><small>{a.exp}</small></button>)}
    </section>)}</div>
    <Sheet side open={!!cur} onClose={() => setWho(null)} title="Applicant">{cur && <div className="detail"><div className="detail-top"><Avatar name={cur.name} size={56} /><div><h2>{cur.name}</h2><p className="mut">{title(cur)}, {cur.loc}</p></div></div><p>{cur.exp}</p><div className="row">{cur.skills.map(s => <span className="tag" key={s}>{s}</span>)}</div>
      {cur.note && <><h3>Cover note</h3><p className="quote">{cur.note}</p></>}<div className="attach"><div><strong>{cur.resume || 'No résumé attached'}</strong><small>{cur.email}</small></div></div>
      <h3>Stage</h3><Chips label="Stage" items={STAGES} value={cur.status} onChange={s => move(cur.id, s)} />
      <h3>Contact</h3><Contact name={cur.name} sub={cur.email + (cur.loc ? ' · ' + cur.loc : '')} to={cur.seekerId} /></div>}</Sheet></>
}
