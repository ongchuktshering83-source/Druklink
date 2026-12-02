// FILE: client/src/pages/Profile.jsx
// PURPOSE: the Profile page (#/app/profile). Every field can be edited in place and saves as you type;
// a 3D card on the left previews the profile, with a completeness bar and a hint for what to add next.

// React helpers ('hooks') for remembering values and running code at the right time
import { useEffect, useRef, useState } from 'react'
// icons
import { Upload, X, Plus, Check, ArrowRight } from 'lucide-react'
import { useStore } from '../store'
// dzongkhags and industries for the dropdowns
import { LOCATIONS, CATEGORIES } from '../data'
import { calm, Tilt, Avatar } from '../ui'
// profile strength formula for job seekers
import { strength } from './Seeker'

// Edit any line directly; the card on the left updates as you type.
export default function Profile() {
  const { me, act } = useStore(), seeker = me.role === 'seeker'
  // f = the text fields as typed (copied from my profile at the start)
  const [f, setF] = useState({ name: me.name, headline: me.headline || '', location: me.location, about: me.about, email: me.email, alerts: me.alerts || 'Daily', industry: me.industry || 'Technology', teamSize: me.teamSize || '' })
  // skill = new skill being typed; hot = hovered skill (highlighted on the card); saved = show "Saved"; over = file dragged over the CV box
  const [skill, setSkill] = useState(''), [hot, setHot] = useState(-1), [saved, setSaved] = useState(false), [over, setOver] = useState(false)
  // file = hidden file picker for the CV; refs = handles to each field (to scroll to it); tm = the 'Saved' timer
  const file = useRef(null), refs = useRef({}), tm = useRef(0)
  // flash(): show "Saved" for 1.6 seconds
  const flash = () => { setSaved(true); clearTimeout(tm.current); tm.current = setTimeout(() => setSaved(false), 1600) }
  // when leaving the page, stop the timer
  useEffect(() => () => clearTimeout(tm.current), [])
  // put(patch): save a change to my profile and flash "Saved"
  const put = patch => { act.update(patch); flash() }
  // bind('name') gives a box everything it needs: its value, a handle, and what to do when you type, leave it, or press Enter.
  // onChange (while typing): update the field and save it (a name can't be empty; an email only saves if it matches the pattern —
  //   note: this pattern is missing its backslashes, so almost no email matches it; the check when leaving the box uses the correct one).
  // onBlur (leaving the field): an empty name goes back to the saved one; an invalid email goes back and shows an error.
  // onKeyDown: Enter in a one-line input leaves the field.
  const bind = k => ({ value: f[k], ref: el => { refs.current[k] = el }, onChange: e => { setF({ ...f, [k]: e.target.value }); const v = e.target.value.trim(); if ((k !== 'name' || v) && (k !== 'email' || /^S+@S+.S+$/.test(v))) put({ [k]: v }) }, onBlur: () => { let v = f[k].trim(); if (k === 'name' && !v) { setF({ ...f, name: me.name }); return } if (k === 'email' && !/^\S+@\S+\.\S+$/.test(v)) { setF({ ...f, email: me.email }); return act.say('Enter a valid email', true) } }, onKeyDown: e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur() } })
  // add a skill: not empty, not a duplicate (ignoring case), at most 8; then save and clear the box
  const add = e => { e.preventDefault(); const s = skill.trim(); if (!s) return; if (me.skills.some(x => x.toLowerCase() === s.toLowerCase())) return act.say('You already added that', true); if (me.skills.length >= 8) return act.say('Eight is the limit', true); put({ skills: [...me.skills, s] }); setSkill('') }
  // take(file): accept a CV that is PDF/DOC/DOCX and under 5 MB; only its file name is saved (the file isn't uploaded in this prototype)
  const take = x => { if (!x) return; if (!/\.(pdf|docx?)$/i.test(x.name)) return act.say('Choose a PDF or Word file', true); if (x.size > 5242880) return act.say('Choose a file smaller than 5 MB', true); put({ resumeName: x.name }) }
  // pct = profile completeness (seekers use strength(); hiring accounts: about, 3 focus areas, team size)
  const pct = seeker ? strength(me) : Math.min(100, 40 + (me.about.length > 20 ? 20 : 0) + (me.skills.length >= 3 ? 25 : 0) + (me.teamSize ? 15 : 0))
  // todo = the missing items as [done?, hint text, field]; only the not-done ones are kept
  const todo = [...(seeker ? [[me.headline, 'Add a headline', 'headline']] : [[me.teamSize, 'Add your team size', 'teamSize']]), [me.skills.length >= 3, seeker ? 'Add three skills' : 'Add three focus areas', 'skill'], [me.about.length > 20, 'Write a short introduction', 'about'], ...(seeker ? [[me.resumeName, 'Attach a résumé', 'cv']] : [])].filter(x => !x[0])
  // next(field): jump to that field (scroll to it and focus it), or open the CV picker
  const next = k => { if (k === 'cv') file.current.click(); else { refs.current[k]?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' }); refs.current[k]?.focus({ preventScroll: true }) } }

  return <div className="pf">
    {/* LEFT: preview card (avatar, logo, name, headline/industry, skills with the hovered one lit, place and email),
        the completeness bar, and a button for the next thing to add */}
    <div className="pf-l">
      <Tilt className="pf-card" max={16}><div className="swipe-top"><Avatar name={f.name || '?'} size={84} /><img className="pf-logo" src="./logo.png" alt="" /></div><div><strong>{f.name}</strong><span>{seeker ? f.headline || 'Your headline' : f.industry}</span></div><ul>{me.skills.map((x, i) => <li key={x} className={hot === i ? 'on' : ''}>{x}</li>)}</ul><div className="swipe-foot"><span>{f.location}</span><span>{f.email}</span></div></Tilt>
      <div className="pf-bar"><i style={{ width: pct + '%' }} /></div>
      <div className="pf-cap"><span>{pct}% complete</span>{todo[0] && <button onClick={() => next(todo[0][2])}>{todo[0][1]}<ArrowRight size={16} /></button>}</div>
    </div>
    {/* RIGHT: the editable fields */}
    <div className="pf-r">
      {/* "Saved" indicator */}
      <div className={'pf-saved' + (saved ? ' on' : '')} role="status"><Check size={15} />{saved && 'Saved'}</div>
      {/* big name field; then headline (seekers) or industry dropdown (hiring) */}
      <input className="pf-name" id="pf-name" aria-label={seeker ? 'Full name' : 'Organisation name'} maxLength={32} {...bind('name')} />
      {seeker ? <input className="pf-head" id="pf-head" aria-label="Headline" placeholder="Add a headline" {...bind('headline')} /> : <select className="pf-head" id="pf-ind" aria-label="Industry" {...bind('industry')}>{['Technology', ...CATEGORIES].map(c => <option key={c}>{c}</option>)}</select>}

      {/* details: location, email, and job alerts (seekers) or team size (hiring) */}
      <dl className="pf-d">
        <div><dt><label htmlFor="pf-loc">Based in</label></dt><dd><select id="pf-loc" {...bind('location')}>{LOCATIONS.map(c => <option key={c}>{c}</option>)}</select></dd></div>
        <div><dt><label htmlFor="pf-email">Email</label></dt><dd><input id="pf-email" type="email" {...bind('email')} /></dd></div>
        {seeker ? <div><dt><label htmlFor="pf-al">Job alerts</label></dt><dd><select id="pf-al" {...bind('alerts')}>{['Instant', 'Daily', 'Weekly', 'Off'].map(c => <option key={c}>{c}</option>)}</select></dd></div> : <div><dt><label htmlFor="pf-ts">Team size</label></dt><dd><input id="pf-ts" placeholder="24 employees" {...bind('teamSize')} /></dd></div>}
      </dl>

      {/* skills / focus areas: each with a remove X (hover/focus lights it on the card), and an "Add another" box */}
      <section><h2>{seeker ? 'Skills' : 'Focus areas'}</h2>
        <ul className="pf-s" onPointerLeave={() => setHot(-1)}>{me.skills.map((s, i) => <li key={s} tabIndex={0} onPointerEnter={() => setHot(i)} onFocus={() => setHot(i)} onBlur={() => setHot(-1)}><i className="dot" /><span>{s}</span><button className="icon" aria-label={'Remove ' + s} onClick={() => { setHot(-1); put({ skills: me.skills.filter(x => x !== s) }) }}><X size={17} /></button></li>)}
          <li className="add"><form onSubmit={add}><span className="sw"><Plus size={18} /></span><input ref={el => { refs.current.skill = el }} id="pf-skill" value={skill} maxLength={24} onChange={e => setSkill(e.target.value)} placeholder="Add another" aria-label="Add a skill" /><button className="lnk" disabled={!skill.trim()}>Add</button></form></li></ul></section>

      {/* about text (max 400 characters) */}
      <section><h2>About</h2><textarea className="pf-about" id="pf-about" aria-label="About" rows={3} maxLength={400} placeholder="Two or three sentences about your work" {...bind('about')} /></section>

      {/* seekers: CV box — drop a file on it or click Choose; Replace / Remove when one is set */}
      {seeker && <section><h2>Résumé</h2><div className={'pf-cv' + (over ? ' over' : '')} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]) }}><Upload size={18} /><span>{me.resumeName || 'Drop a PDF or Word file here'}</span><input ref={file} type="file" hidden accept=".pdf,.doc,.docx" onChange={e => { take(e.target.files[0]); e.target.value = '' }} /><button className="lnk" onClick={() => file.current.click()}>{me.resumeName ? 'Replace' : 'Choose'}</button>{me.resumeName && <button className="lnk" onClick={() => put({ resumeName: '' })}>Remove</button>}</div></section>}
      {/* footer with the Reset demo data button */}
      <p className="pf-x">Changes save as you type. <button onClick={act.reset}>Reset demo data</button></p>
    </div>
  </div>
}
