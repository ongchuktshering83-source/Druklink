import { useEffect, useRef, useState } from 'react'
import { Upload, X, Plus, Check, ArrowRight } from 'lucide-react'
import { useStore } from '../store'
import { LOCATIONS, CATEGORIES } from '../data'
import { calm, Tilt, Avatar } from '../ui'
import { strength } from './Seeker'

// Edit any line directly; the card on the left updates as you type.
export default function Profile() {
  const { me, act } = useStore(), seeker = me.role === 'seeker'
  const [f, setF] = useState({ name: me.name, headline: me.headline || '', location: me.location, about: me.about, email: me.email, alerts: me.alerts || 'Daily', industry: me.industry || 'Technology', teamSize: me.teamSize || '' })
  const [skill, setSkill] = useState(''), [hot, setHot] = useState(-1), [saved, setSaved] = useState(false), [over, setOver] = useState(false)
  const file = useRef(null), refs = useRef({}), tm = useRef(0)
  const flash = () => { setSaved(true); clearTimeout(tm.current); tm.current = setTimeout(() => setSaved(false), 1600) }
  useEffect(() => () => clearTimeout(tm.current), [])
  const put = patch => { act.update(patch); flash() }
  const bind = k => ({ value: f[k], ref: el => { refs.current[k] = el }, onChange: e => { setF({ ...f, [k]: e.target.value }); const v = e.target.value.trim(); if ((k !== 'name' || v) && (k !== 'email' || /^S+@S+.S+$/.test(v))) put({ [k]: v }) }, onBlur: () => { let v = f[k].trim(); if (k === 'name' && !v) { setF({ ...f, name: me.name }); return } if (k === 'email' && !/^\S+@\S+\.\S+$/.test(v)) { setF({ ...f, email: me.email }); return act.say('Enter a valid email', true) } }, onKeyDown: e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur() } })
  const add = e => { e.preventDefault(); const s = skill.trim(); if (!s) return; if (me.skills.some(x => x.toLowerCase() === s.toLowerCase())) return act.say('You already added that', true); if (me.skills.length >= 8) return act.say('Eight is the limit', true); put({ skills: [...me.skills, s] }); setSkill('') }
  const take = x => { if (!x) return; if (!/\.(pdf|docx?)$/i.test(x.name)) return act.say('Choose a PDF or Word file', true); if (x.size > 5242880) return act.say('Choose a file smaller than 5 MB', true); put({ resumeName: x.name }) }
  const pct = seeker ? strength(me) : Math.min(100, 40 + (me.about.length > 20 ? 20 : 0) + (me.skills.length >= 3 ? 25 : 0) + (me.teamSize ? 15 : 0))
  const todo = [...(seeker ? [[me.headline, 'Add a headline', 'headline']] : [[me.teamSize, 'Add your team size', 'teamSize']]), [me.skills.length >= 3, seeker ? 'Add three skills' : 'Add three focus areas', 'skill'], [me.about.length > 20, 'Write a short introduction', 'about'], ...(seeker ? [[me.resumeName, 'Attach a résumé', 'cv']] : [])].filter(x => !x[0])
  const next = k => { if (k === 'cv') file.current.click(); else { refs.current[k]?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' }); refs.current[k]?.focus({ preventScroll: true }) } }

  return <div className="pf">
    <div className="pf-l">
      <Tilt className="pf-card" max={16}><div className="swipe-top"><Avatar name={f.name || '?'} size={84} /><img className="pf-logo" src="./logo.png" alt="" /></div><div><strong>{f.name}</strong><span>{seeker ? f.headline || 'Your headline' : f.industry}</span></div><ul>{me.skills.map((x, i) => <li key={x} className={hot === i ? 'on' : ''}>{x}</li>)}</ul><div className="swipe-foot"><span>{f.location}</span><span>{f.email}</span></div></Tilt>
      <div className="pf-bar"><i style={{ width: pct + '%' }} /></div>
      <div className="pf-cap"><span>{pct}% complete</span>{todo[0] && <button onClick={() => next(todo[0][2])}>{todo[0][1]}<ArrowRight size={16} /></button>}</div>
    </div>
    <div className="pf-r">
      <div className={'pf-saved' + (saved ? ' on' : '')} role="status"><Check size={15} />{saved && 'Saved'}</div>
      <input className="pf-name" id="pf-name" aria-label={seeker ? 'Full name' : 'Organisation name'} maxLength={32} {...bind('name')} />
      {seeker ? <input className="pf-head" id="pf-head" aria-label="Headline" placeholder="Add a headline" {...bind('headline')} /> : <select className="pf-head" id="pf-ind" aria-label="Industry" {...bind('industry')}>{['Technology', ...CATEGORIES].map(c => <option key={c}>{c}</option>)}</select>}

      <dl className="pf-d">
        <div><dt><label htmlFor="pf-loc">Based in</label></dt><dd><select id="pf-loc" {...bind('location')}>{LOCATIONS.map(c => <option key={c}>{c}</option>)}</select></dd></div>
        <div><dt><label htmlFor="pf-email">Email</label></dt><dd><input id="pf-email" type="email" {...bind('email')} /></dd></div>
        {seeker ? <div><dt><label htmlFor="pf-al">Job alerts</label></dt><dd><select id="pf-al" {...bind('alerts')}>{['Instant', 'Daily', 'Weekly', 'Off'].map(c => <option key={c}>{c}</option>)}</select></dd></div> : <div><dt><label htmlFor="pf-ts">Team size</label></dt><dd><input id="pf-ts" placeholder="24 employees" {...bind('teamSize')} /></dd></div>}
      </dl>

      <section><h2>{seeker ? 'Skills' : 'Focus areas'}</h2>
        <ul className="pf-s" onPointerLeave={() => setHot(-1)}>{me.skills.map((s, i) => <li key={s} tabIndex={0} onPointerEnter={() => setHot(i)} onFocus={() => setHot(i)} onBlur={() => setHot(-1)}><i className="dot" /><span>{s}</span><button className="icon" aria-label={'Remove ' + s} onClick={() => { setHot(-1); put({ skills: me.skills.filter(x => x !== s) }) }}><X size={17} /></button></li>)}
          <li className="add"><form onSubmit={add}><span className="sw"><Plus size={18} /></span><input ref={el => { refs.current.skill = el }} id="pf-skill" value={skill} maxLength={24} onChange={e => setSkill(e.target.value)} placeholder="Add another" aria-label="Add a skill" /><button className="lnk" disabled={!skill.trim()}>Add</button></form></li></ul></section>

      <section><h2>About</h2><textarea className="pf-about" id="pf-about" aria-label="About" rows={3} maxLength={400} placeholder="Two or three sentences about your work" {...bind('about')} /></section>

      {seeker && <section><h2>Résumé</h2><div className={'pf-cv' + (over ? ' over' : '')} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]) }}><Upload size={18} /><span>{me.resumeName || 'Drop a PDF or Word file here'}</span><input ref={file} type="file" hidden accept=".pdf,.doc,.docx" onChange={e => { take(e.target.files[0]); e.target.value = '' }} /><button className="lnk" onClick={() => file.current.click()}>{me.resumeName ? 'Replace' : 'Choose'}</button>{me.resumeName && <button className="lnk" onClick={() => put({ resumeName: '' })}>Remove</button>}</div></section>}
      <p className="pf-x">Changes save as you type. <button onClick={act.reset}>Reset demo data</button></p>
    </div>
  </div>
}
