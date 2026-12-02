// FILE: client/src/pages/Provider.jsx
// PURPOSE: the pages for hiring accounts: Home (dashboard), Post a job (3-step form), Jobs (manage my posts),
// and Applicants (a board where candidates are dragged between stages).

// useState remembers values that change on the page (like what's typed in the form)
import { useState } from 'react'
// icons
import { ArrowRight, Check, Plus } from 'lucide-react'
// card ring and confetti
import { Ring, party } from '../fx'
import { useStore, go } from '../store'
// fixed lists for the forms
import { CATEGORIES, TYPES, LOCATIONS, STAGES } from '../data'
// shared UI pieces and the date helper
import { Avatar, Status, Tilt, Count, Sheet, Field, Empty, Chips, Contact, day } from '../ui'
// 7-day chart
import { Activity } from '../chart'
// "pick a plan to do this" box for guests
import { Locked } from './Plans'

// useMine(): my jobs (mine) and the applications to them (inbox)
const useMine = () => { const { me, jobs, apps } = useStore(); const mine = jobs.filter(j => j.providerId === me.id), ids = new Set(mine.map(j => j.id)); return { mine, inbox: apps.filter(a => ids.has(a.jobId)) } }

// HOME page for hiring accounts (#/app)
export function ProviderHome() {
  // c(stages) = how many applicants are in those stages; fresh = how many are still "New"
  const { me } = useStore(), { mine, inbox } = useMine(), c = s => inbox.filter(a => s.includes(a.status)).length, fresh = c(['New'])
  return <>
    <div className="home-g">
      {/* headline: "3 people waiting on you" or "All caught up", a button to review or post, and a ring of up to 7 applicants */}
      <section className="show"><div className="show-t"><h1>{fresh ? <>{fresh} {fresh > 1 ? 'people' : 'person'}<br /><i>waiting on you.</i></> : <>All caught up.<br /><i>Go bigger.</i></>}</h1><p className="mut">{me.name}</p><a className="btn" href={fresh ? '#/app/applicants' : '#/app/post'}>{fresh ? 'Review now' : 'Post a job'}</a></div>{inbox.length > 2 && <Ring label="Applicants" items={inbox.slice(0, 7)} render={a => <><span className="swipe-top"><Avatar name={a.name} size={44} /><span className="tag">{a.status}</span></span><strong>{a.name}</strong><small>{mine.find(j => j.id === a.jobId)?.title}</small><em>{a.exp}</em></>} onOpen={() => go('/app/applicants')} />}</section>
      {/* four numbers: open jobs, applicants, shortlisted (incl. interview), hired */}
      <dl className="panel nums two"><div><dt>Open jobs</dt><dd><Count to={mine.filter(j => j.status === 'Live').length} /></dd></div><div><dt>Applicants</dt><dd><Count to={inbox.length} /></dd></div><div><dt>Shortlisted</dt><dd><Count to={c(['Shortlisted', 'Interview'])} /></dd></div><div><dt>Hired</dt><dd><Count to={c(['Accepted'])} /></dd></div></dl>
      {/* chart of applications received per day this week */}
      <Activity title="Applicants this week" events={inbox.map(a => ({ k: 'apply', at: a.at || 0 }))} kinds={[{ key: 'apply', one: 'applicant', many: 'applicants', color: '#ff6b00' }]} empty="No applicants in the last 7 days. New applications appear here the day they arrive." />
    </div>
    {/* job performance: for each job, its views, a bar for applications compared with views, and the number applied */}
    <div className="sec-h"><h2>Job performance</h2><a className="more" href="#/app/manage">Manage jobs <ArrowRight size={17} /></a></div>
    <ul className="panel perf">{mine.map(j => { const n = inbox.filter(a => a.jobId === j.id).length; return <li key={j.id}><strong>{j.title}</strong><span className="mut">{j.views} views</span><span className="pbar"><i style={{ width: Math.min(100, j.views ? n / j.views * 2000 : 0) + '%' }} /></span><b className="num">{n} applied</b></li> })}{!mine.length && <li className="mut">Your jobs will appear here.</li>}</ul>
  </>
}

// the empty "post a job" form values (req = requirements, one per line)
const BLANK = { title: '', category: 'Design', type: 'Full-time', location: 'Thimphu', salary: '', description: '', req: '', applyBy: '2026-12-31' }
// POST A JOB page (#/app/post): 3 steps (Basics, Details, Review) with a live preview card
export function PostJob() {
  // s = current step (0, 1, 2); f = form values; done = the job just posted; err = error message; locked = guest without a plan
  const { me, act, locked } = useStore(), [s, setS] = useState(0), [f, setF] = useState(BLANK), [done, setDone] = useState(null), [err, setErr] = useState('')
  // up('title') makes a change handler; works for normal inputs (e.target.value) and for Chips (which pass the value directly)
  const up = k => e => { setF({ ...f, [k]: e.target?.value ?? e }); setErr('') }
  // pay as shown: always starts with "Nu " (even if they typed it), or "Set the pay" when empty
  const pay = f.salary.trim() ? 'Nu ' + f.salary.replace(/^Nu\s*/i, '') : 'Set the pay'
  // next(): on steps 0-1 go to the next step. On the last step: check title, pay and description (and jump back to the
  // step with the missing field), then post the job with requirements split into lines. On success: show "is live", a toast and confetti.
  const next = e => { e.preventDefault(); if (s < 2) return setS(s + 1); if (!f.title.trim() || !f.salary.trim() || !f.description.trim()) { setErr('Add a title, pay and description before posting.'); setS(!f.title.trim() ? 0 : 1); return } const { req, ...r } = f; act.post({ ...r, title: f.title.trim(), salary: pay, requirements: req.split('\n').map(x => x.trim()).filter(Boolean) })?.then(j => { if (!j) return; setDone(j); act.say('Job posted'); setTimeout(party, 150) }) }
  // guests without a plan see the "pick a plan" box instead of the form
  if (locked) return <><h1 className="h">Post a job</h1><Locked what="Posting a job" /></>
  // after posting: a success screen with "View my jobs" and "Post another" (which resets the form)
  if (done) return <div className="sent posted"><div className="plane" aria-hidden="true"><Check size={42} /></div><h1 className="h">{done.title} is live.</h1><p className="mut">Job seekers across Bhutan can see it now.</p><div className="row"><a className="btn" href="#/app/manage">View my jobs</a><button className="btn ghost" onClick={() => { setDone(null); setF(BLANK); setS(0) }}>Post another</button></div></div>
  return <><h1 className="h">Post a job</h1>
    <div className="wiz"><form className="wiz-f" onSubmit={next}>
      {/* the step buttons (Basics / Details / Review); finished and current steps are highlighted, and you can click to jump */}
      <ol className="steps">{['Basics', 'Details', 'Review'].map((x, i) => <li key={x}><button type="button" aria-current={s === i ? 'step' : undefined} className={i <= s ? 'on' : ''} onClick={() => setS(i)}>{x}</button></li>)}</ol>
      {err && <p className="err" role="alert">{err}</p>}
      {/* STEP 1: title, field (category) and job type */}
      {s === 0 && <><Field label="Job title"><input id="p-title" required value={f.title} onChange={up('title')} placeholder="Senior UI Designer" /></Field><div className="field"><span>Field</span><Chips label="Field" items={CATEGORIES} value={f.category} onChange={up('category')} /></div><div className="field"><span>Type</span><Chips label="Type" items={TYPES} value={f.type} onChange={up('type')} /></div></>}
      {/* STEP 2: location, apply-by date (not before today), monthly pay, description, requirements */}
      {s === 1 && <><div className="two-c"><Field label="Location"><select id="p-loc" value={f.location} onChange={up('location')}>{LOCATIONS.map(l => <option key={l}>{l}</option>)}</select></Field><Field label="Apply by"><input id="p-by" type="date" required min={new Date().toISOString().slice(0, 10)} value={f.applyBy} onChange={up('applyBy')} /></Field></div><Field label="Monthly pay in Ngultrum"><input id="p-pay" required value={f.salary} onChange={up('salary')} placeholder="45–60k" /></Field><Field label="Description"><textarea id="p-desc" required rows={4} value={f.description} onChange={up('description')} placeholder="What will they do each week?" /></Field><Field label="Requirements" hint="One per line, optional"><textarea id="p-req" rows={3} value={f.req} onChange={up('req')} /></Field></>}
      {/* STEP 3: a summary of everything to check before posting */}
      {s === 2 && <dl className="review">{[['Title', f.title || 'Missing'], ['Field', f.category], ['Type', f.type], ['Location', f.location], ['Pay', pay], ['Apply by', day(f.applyBy)], ['Description', f.description || 'Missing']].map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>}
      {/* Back (from step 2 on) and Continue / Post job */}
      <div className="row end">{s > 0 && <button type="button" className="btn ghost" onClick={() => setS(s - 1)}>Back</button>}<button className="btn">{s === 2 ? 'Post job' : 'Continue'}</button></div></form>
      {/* live preview: the job card as seekers will see it, updating as you type */}
      <div className="wiz-p"><Tilt className="swipe live" max={14}><div className="swipe-top"><Avatar name={me.name} size={52} /><span className="tag">{f.type}</span></div><div><p className="mut">{me.name}</p><h3>{f.title || 'Your job title'}</h3></div><p className="swipe-txt">{f.description || 'The description appears here as you type.'}</p><div className="swipe-foot"><strong>{pay}</strong><span>{f.location}</span></div></Tilt><p className="mut">Live preview</p></div></div></>
}

// JOBS page for hiring accounts (#/app/manage): see, edit, close/reopen and delete my job posts
export function Manage() {
  // ed = the job being edited (a copy); del = the job to confirm deleting
  const { act } = useStore(), { mine, inbox } = useMine(), [ed, setEd] = useState(null), [del, setDel] = useState(null)
  // up('title') = change handler for the edit form
  const up = k => e => setEd({ ...ed, [k]: e.target.value })
  return <><div className="sec-h first"><h1 className="h">Jobs</h1><a className="btn sm" href="#/app/post"><Plus size={17} />Post a job</a></div>
    {/* No jobs: a message. Otherwise one card per job: title + status, place/type/date, numbers (views, applied, shortlisted),
        the first two applicants with Message buttons (+ "N more"), and buttons: Applicants, Edit, Close/Reopen, Delete. */}
    {!mine.length ? <Empty title="No jobs yet" text="Your first post takes about two minutes."><a className="btn" href="#/app/post">Post a job</a></Empty> :
      <div className="mgrid">{mine.map(j => { const as = inbox.filter(a => a.jobId === j.id); return <article key={j.id} className="panel mjob"><div className="sec-h first"><h2>{j.title}</h2><Status s={j.status} /></div><p className="mut">{j.location}, {j.type}, apply by {day(j.applyBy)}</p>
        <dl className="nums sm"><div><dt>Views</dt><dd>{j.views}</dd></div><div><dt>Applied</dt><dd>{as.length}</dd></div><div><dt>Shortlisted</dt><dd>{as.filter(a => ['Shortlisted', 'Interview'].includes(a.status)).length}</dd></div></dl>
        {as.length > 0 && <div className="contacts">{as.slice(0, 2).map(a => <Contact key={a.id} name={a.name} sub={a.status + ' · ' + a.email} to={a.seekerId} />)}{as.length > 2 && <a className="lnk" href="#/app/inbox">+{as.length - 2} more in Inbox</a>}</div>}
        <div className="row"><a className="btn ghost sm" href={'#/app/applicants?j=' + j.id}>Applicants</a><button className="btn ghost sm" onClick={() => setEd(j)}>Edit</button><button className="btn ghost sm" onClick={() => { const c = j.status === 'Live'; if (act.editJob(j.id, { status: c ? 'Closed' : 'Live' })) act.say(c ? 'Job closed' : 'Job reopened') }}>{j.status === 'Live' ? 'Close' : 'Reopen'}</button><button className="btn ghost sm" onClick={() => setDel(j)}>Delete</button></div></article> })}</div>}
    {/* edit dialog: title, field, type, location, date, pay, description; saving sends the changes and shows a toast */}
    <Sheet side open={!!ed} onClose={() => setEd(null)} title="Edit job">{ed && <form onSubmit={e => { e.preventDefault(); if (act.editJob(ed.id, ed)) act.say('Changes saved'); setEd(null) }}><Field label="Job title"><input id="e-t" required value={ed.title} onChange={up('title')} /></Field><div className="two-c"><Field label="Field"><select id="e-c" value={ed.category} onChange={up('category')}>{CATEGORIES.map(x => <option key={x}>{x}</option>)}</select></Field><Field label="Type"><select id="e-y" value={ed.type} onChange={up('type')}>{TYPES.map(x => <option key={x}>{x}</option>)}</select></Field><Field label="Location"><select id="e-l" value={ed.location} onChange={up('location')}>{LOCATIONS.map(x => <option key={x}>{x}</option>)}</select></Field><Field label="Apply by"><input id="e-b" type="date" value={ed.applyBy} onChange={up('applyBy')} /></Field></div><Field label="Pay"><input id="e-s" value={ed.salary} onChange={up('salary')} /></Field><Field label="Description"><textarea id="e-d" rows={4} value={ed.description} onChange={up('description')} /></Field><button className="btn full">Save changes</button></form>}</Sheet>
    {/* delete confirmation (also removes its applicants) */}
    <Sheet open={!!del} onClose={() => setDel(null)} title={`Delete ${del?.title}?`}><p>Its applicants are removed too. This can't be undone.</p><div className="row end"><button className="btn ghost" onClick={() => setDel(null)}>Keep it</button><button className="btn bad" onClick={() => { act.removeJob(del.id); setDel(null) }}>Delete job</button></div></Sheet>
  </>
}

// APPLICANTS page (#/app/applicants, optional ?j=<job id>): a board with one column per stage
export function Applicants({ query }) {
  const { jobs, act, locked } = useStore(), { mine, inbox } = useMine()
  // job = job filter; who = applicant opened in the side dialog; drag = card being dragged; over = column being dragged over
  const [job, setJob] = useState(query.get('j') || ''), [who, setWho] = useState(null), [drag, setDrag] = useState(null), [over, setOver] = useState(null)
  // list = applicants for the chosen job (or all); title(a) = the job title of an application; cur = the opened applicant
  const list = inbox.filter(a => !job || a.jobId === job), title = a => jobs.find(j => j.id === a.jobId)?.title, cur = inbox.find(a => a.id === who)
  // move(id, stage): guests without a plan see the plans dialog; otherwise change the stage (if different), show a toast,
  // and fire confetti when someone is accepted
  const move = (id, st) => { if (locked) return act.upsell(true); const a = inbox.find(x => x.id === id); if (a && a.status !== st) { act.stage(id, st); act.say(`${a.name} moved to ${st}`); if (st === 'Accepted') party() } }
  // title and a job filter dropdown
  return <><div className="sec-h first"><h1 className="h">Applicants</h1><select id="ap-job" className="pick" aria-label="Filter by job" value={job} onChange={e => setJob(e.target.value)}><option value="">All jobs</option>{mine.map(j => <option key={j.id} value={j.id}>{j.title}</option>)}</select></div>
    <p className="mut count">Drag a card to change its stage, or open it.</p>
    {/* The board: one column per stage, with its count. You can drag a card and drop it on a column: onDragOver lights up the
        column under it, onDrop moves the card there. Clicking a card opens that person's details on the side. */}
    <div className="board">{STAGES.map(st => <section key={st} className={'col' + (over === st ? ' over' : '')} aria-label={st} onDragOver={e => { e.preventDefault(); setOver(st) }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null) }} onDrop={e => { e.preventDefault(); move(drag, st); setOver(null); setDrag(null) }}><h2>{st}<b className="num">{list.filter(a => a.status === st).length}</b></h2>
      {list.filter(a => a.status === st).map(a => <button key={a.id} draggable className={'cand' + (drag === a.id ? ' drag' : '')} onDragStart={e => { setDrag(a.id); e.dataTransfer.setData('text', a.id) }} onDragEnd={() => { setDrag(null); setOver(null) }} onClick={() => setWho(a.id)}><span className="detail-top"><Avatar name={a.name} size={38} /><span><strong>{a.name}</strong><small>{title(a)}</small></span></span><small>{a.exp}</small></button>)}
    </section>)}</div>
    {/* applicant dialog: name, job and place, experience, skills, cover note, CV and email, stage chips (another way to move
        them, works on phones), and a contact strip to message them */}
    <Sheet side open={!!cur} onClose={() => setWho(null)} title="Applicant">{cur && <div className="detail"><div className="detail-top"><Avatar name={cur.name} size={56} /><div><h2>{cur.name}</h2><p className="mut">{title(cur)}, {cur.loc}</p></div></div><p>{cur.exp}</p><div className="row">{cur.skills.map(s => <span className="tag" key={s}>{s}</span>)}</div>
      {cur.note && <><h3>Cover note</h3><p className="quote">{cur.note}</p></>}<div className="attach"><div><strong>{cur.resume || 'No résumé attached'}</strong><small>{cur.email}</small></div></div>
      <h3>Stage</h3><Chips label="Stage" items={STAGES} value={cur.status} onChange={s => move(cur.id, s)} />
      <h3>Contact</h3><Contact name={cur.name} sub={cur.email + (cur.loc ? ' · ' + cur.loc : '')} to={cur.seekerId} /></div>}</Sheet></>
}
