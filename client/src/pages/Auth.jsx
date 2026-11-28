import { useState } from 'react'
import { ArrowLeft, Eye, EyeOff, KeyRound } from 'lucide-react'
import { useStore, go } from '../store'
import { COLLEGES, HIRERS, LOCATIONS } from '../data'
import { Logo, Field, Seg, Avatar } from '../ui'
import { Ring, JobFace } from '../fx'

const PEOPLE = [['Pema Lhamo', 'Thimphu', 'React, CSS', '1 yr experience'], ['Karma Dorji', 'Paro', 'Figma, Illustration', '2 yrs experience'], ['Sonam Choden', 'Bumthang', 'TypeScript', '4 yrs experience'], ['Jigme Norbu', 'Mongar', 'Photography', 'Final-year student'], ['Deki Yangzom', 'Haa', 'Writing, Dzongkha', '3 yrs experience'], ['Ugyen Tshering', 'Gasa', 'Trek guiding', '6 yrs experience']].map(([name, loc, s, exp]) => ({ id: name, name, loc, skills: s.split(', '), exp }))


export default function Auth({ route }) {
  const { act, jobs } = useStore()
  const signup = route.startsWith('/signup'), hiring = route.endsWith('provider'), role = hiring ? 'provider' : 'seeker'
  const [f, setF] = useState({ name: '', email: '', pw: '', pw2: '', college: '', kind: 'company', regNo: '', tpn: '', dz: 'Thimphu', key: '' })
  const [err, setErr] = useState(''), [see, setSee] = useState(false), [busy, setBusy] = useState(false), [askKey, setAskKey] = useState(false)
  const up = k => e => { setF({ ...f, [k]: e.target.value }); setErr('') }
  const H = HIRERS[f.kind], guest = hiring && f.kind === 'guest', mismatch = signup && f.pw2 && f.pw !== f.pw2
  const submit = async e => {
    e.preventDefault(); if (busy) return
    if (signup && f.pw !== f.pw2) return setErr("The two passwords don't match.")
    const pw = f.pw, key = !signup && hiring && f.key.trim() ? f.key.trim() : null
    let extra = {}
    if (signup && !hiring) extra = { college: f.college }
    if (signup && hiring) extra = { kind: f.kind, ...(!guest && { location: f.dz, regNo: f.regNo.trim().toUpperCase(), tpn: f.tpn.trim().toUpperCase() }) }
    setBusy(true)
    const r = await (signup ? act.signup(f.name.trim(), f.email, role, pw, extra) : act.login(f.email, role, pw, key))
    setBusy(false)
    if (r === 'PASSKEY') { setAskKey(true); setErr('This guest account has a plan. Enter your passkey to finish logging in.'); setTimeout(() => document.getElementById('a-key')?.focus(), 50) }
    else if (r) setErr(r)
    else act.say(signup ? (guest ? 'Welcome! Look around, then pick a plan to post jobs.' : 'Account created') : 'Welcome back')
  }
  const swap = (m, r) => { setErr(''); go(`/${m}/${r}`) }
  const cards = hiring ? PEOPLE : jobs.filter(j => j.status === 'Live').slice(0, 7)
  return (
    <div className="auth">
      <div className="auth-l">
        <Logo />
        <div className="auth-art"><Ring key={role} label="Spin the cards" items={cards} render={x => hiring ? <><span className="swipe-top"><Avatar name={x.name} size={44} /><span className="tag">{x.loc}</span></span><strong>{x.name}</strong><small>{x.skills.join(', ')}</small><em>{x.exp}</em></> : <JobFace j={x} />} /></div>
        <h1>{hiring ? <>Your next hire<br /><i>is already here.</i></> : <>Stop scrolling.<br /><i>Start earning.</i></>}</h1>
      </div>
      <main className="auth-r">
        <a className="lnk back" href="#/"><ArrowLeft size={17} />Home</a>
        <div className="auth-box">
          <h2>{signup ? 'Make your move' : 'Good to see you'}</h2>
          <Seg label="Account type" items={[['seeker', "I'm looking for work"], ['provider', "I'm hiring"]]} value={role} onChange={r => swap(signup ? 'signup' : 'login', r)} />
          <form onSubmit={submit}>
            {signup && hiring && <div className="field"><span id="a-kind">I'm hiring as a</span><Seg label="Hiring account type" items={Object.entries(HIRERS).map(([k, h]) => [k, h.label])} value={f.kind} onChange={k => { setF({ ...f, kind: k }); setErr('') }} />{guest && <small>Browse DrukLink for free. To post jobs or contact candidates, pick a plan and you'll get a passkey.</small>}</div>}
            {signup && <Field label={hiring ? H.name : 'Full name'}><input id="a-name" required value={f.name} onChange={up('name')} autoComplete={hiring && !guest ? 'organization' : 'name'} /></Field>}
            {signup && !hiring && <Field label="Your college" hint="DrukLink is open to college students and graduates for now."><select id="a-college" required value={f.college} onChange={up('college')}><option value="" disabled>Choose your college</option>{COLLEGES.map(([g, cs]) => <optgroup key={g} label={g}>{cs.map(c => <option key={c}>{c}</option>)}</optgroup>)}</select></Field>}
            {signup && hiring && !guest && <fieldset className="reg"><legend>{H.label} registration</legend>
              <Field label={H.reg} hint={H.regHint}><input id="a-reg" required pattern={'[A-Za-z0-9\\-\\/]{4,20}'} title="4 to 20 letters or numbers" value={f.regNo} onChange={up('regNo')} placeholder={H.regEg} /></Field>
              <Field label="Taxpayer Number (TPN), optional" hint="From the Department of Revenue and Customs"><input id="a-tpn" pattern="[A-Za-z0-9]{6,12}" title="6 to 12 letters or numbers" value={f.tpn} onChange={up('tpn')} placeholder="e.g. TTH10234" /></Field>
              <Field label="Registered in"><select id="a-dz" value={f.dz} onChange={up('dz')}>{LOCATIONS.filter(l => l !== 'Remote').map(l => <option key={l}>{l}</option>)}</select></Field>
            </fieldset>}
            <Field label="Email"><input id="a-email" type="email" required value={f.email} onChange={up('email')} placeholder="ugyen@gmail.com" autoComplete="email" /></Field>
            <Field label="Password" hint={signup ? 'At least 8 characters. Stored securely (hashed) on the server.' : undefined}><span className="pw"><input id="a-pw" type={see ? 'text' : 'password'} required minLength={8} value={f.pw} onChange={up('pw')} placeholder="At least 8 characters" autoComplete={signup ? 'new-password' : 'current-password'} /><button type="button" className="icon" onClick={() => setSee(!see)} aria-label={see ? 'Hide password' : 'Show password'}>{see ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></Field>
            {signup && <Field label="Confirm password" hint={mismatch ? <span className="err">Passwords don't match yet</span> : undefined}><input id="a-pw2" type={see ? 'text' : 'password'} required minLength={8} value={f.pw2} onChange={up('pw2')} aria-invalid={mismatch || undefined} placeholder="Type it again" autoComplete="new-password" /></Field>}
            {!signup && hiring && (askKey
              ? <Field label="Guest passkey" hint="You got it when you picked a plan."><span className="pw"><KeyRound className="pw-ic" size={18} /><input id="a-key" required value={f.key} onChange={up('key')} placeholder="DL-XXXX-XXXX-XXXX" autoComplete="off" spellCheck={false} style={{ paddingLeft: 44, textTransform: 'uppercase' }} /></span></Field>
              : <button type="button" className="lnk key-l" onClick={() => setAskKey(true)}><KeyRound size={16} />Guest with a plan? Add your passkey</button>)}
            {err && <p className="err" role="alert">{err}</p>}
            <button className="btn full" disabled={busy}>{busy ? 'One moment…' : signup ? (guest ? 'Create guest account' : 'Create my account') : 'Log in'}</button>
          </form>
          <button className="lnk" onClick={() => swap(signup ? 'login' : 'signup', role)}>{signup ? 'Already have an account? Log in' : 'New here? Create an account'}</button>
        </div>
      </main>
    </div>
  )
}
