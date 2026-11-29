import { useState } from 'react'
import { ArrowLeft, Check, Eye, EyeOff, KeyRound } from 'lucide-react'
import { useStore, go } from '../store'
import { COLLEGES, HIRERS, LOCATIONS, GUEST_FEE, EDUCATION, PAY_APPS } from '../data'
import { Logo, Field, Seg, Avatar } from '../ui'
import { Ring, JobFace } from '../fx'

const PEOPLE = [['Pema Lhamo', 'Thimphu', 'React, CSS', '1 yr experience'], ['Karma Dorji', 'Paro', 'Figma, Illustration', '2 yrs experience'], ['Sonam Choden', 'Bumthang', 'TypeScript', '4 yrs experience'], ['Jigme Norbu', 'Mongar', 'Photography', 'Final-year student'], ['Deki Yangzom', 'Haa', 'Writing, Dzongkha', '3 yrs experience'], ['Ugyen Tshering', 'Gasa', 'Trek guiding', '6 yrs experience']].map(([name, loc, s, exp]) => ({ id: name, name, loc, skills: s.split(', '), exp }))


export default function Auth({ route }) {
  const { act, jobs } = useStore()
  const signup = route.startsWith('/signup'), hiring = route.endsWith('provider'), role = hiring ? 'provider' : 'seeker'
  const [f, setF] = useState({ name: '', email: '', pw: '', pw2: '', college: '', kind: 'company', regNo: '', tpn: '', dz: 'Thimphu', key: '', who: 'student', cid: '', phone: '', home: 'Thimphu', edu: '', skills: '', about: '' })
  const [err, setErr] = useState(''), [see, setSee] = useState(false), [busy, setBusy] = useState(false), [askKey, setAskKey] = useState(false)
  // Independent Access: a guest job seeker must pay the fee before the account opens
  const [payStep, setPayStep] = useState(false), [payWith, setPayWith] = useState(PAY_APPS[0])
  const up = k => e => { setF({ ...f, [k]: e.target.value }); setErr('') }
  const H = HIRERS[f.kind], guest = hiring && f.kind === 'guest', mismatch = signup && f.pw2 && f.pw !== f.pw2
  const seekGuest = signup && !hiring && f.who === 'guest'
  const fee = 'Nu ' + GUEST_FEE.toLocaleString('en-IN')
  const submit = async e => {
    e.preventDefault(); if (busy) return
    if (signup && f.pw !== f.pw2) return setErr("The two passwords don't match.")
    const pw = f.pw, key = !signup && hiring && f.key.trim() ? f.key.trim() : null
    let extra = {}
    if (signup && !hiring) extra = seekGuest ? { kind: 'guest', cid: f.cid.trim(), phone: f.phone.trim(), location: f.home, education: f.edu, skills: f.skills, about: f.about.trim() } : { college: f.college }
    if (signup && hiring) extra = { kind: f.kind, ...(!guest && { location: f.dz, regNo: f.regNo.trim().toUpperCase(), tpn: f.tpn.trim().toUpperCase() }) }
    setBusy(true)
    const r = await (signup ? act.signup(f.name.trim(), f.email, role, pw, extra) : act.login(f.email, role, pw, key))
    setBusy(false)
    if (r === 'PAYMENT') { setPayStep(true); setErr('') }
    else if (r === 'PASSKEY') { setAskKey(true); setErr('This guest account has a plan. Enter your passkey to finish logging in.'); setTimeout(() => document.getElementById('a-key')?.focus(), 50) }
    else if (r) setErr(r)
    else act.say(signup ? (guest ? 'Welcome! Look around, then pick a plan to post jobs.' : 'Account created') : 'Welcome back')
  }
  const swap = (m, r) => { setErr(''); setPayStep(false); go(`/${m}/${r}`) }
  const payFee = async e => {
    e.preventDefault(); if (busy) return
    setBusy(true)
    await new Promise(r => setTimeout(r, 1200)) // stand-in for the bank app's confirm screen
    const r = await act.payFee(f.email, f.pw, payWith)
    setBusy(false)
    if (r) setErr(r); else act.say('Payment received. Welcome to DrukLink!')
  }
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
          <h2>{payStep ? 'Almost there' : signup ? 'Make your move' : 'Good to see you'}</h2>
          {payStep ? <form className="plans" onSubmit={payFee}>
            <p className="mut">{signup ? <>Thanks{f.name.trim() ? ', ' + f.name.trim().split(' ')[0] : ''}. Your details have been sent to the DrukLink centre.</> : <>Your guest account is waiting for its fee.</>} Pay the one-time Independent Access fee to open your account and start applying.</p>
            <div className="plan-opt on"><span className="plan-h"><strong>Independent Access</strong><span><b>{fee}</b> one-time</span></span>
              <ul>{['Apply for freelance jobs and other roles', 'Message employers you apply to', 'No partner college needed'].map(k => <li key={k}><Check size={15} />{k}</li>)}</ul></div>
            <Field label="Pay with"><select id="a-payw" value={payWith} onChange={e => setPayWith(e.target.value)}>{PAY_APPS.map(a => <option key={a}>{a}</option>)}</select></Field>
            <label className="agree"><input type="checkbox" required /><span>I agree to pay {fee}. Prototype: no money is taken.</span></label>
            {err && <p className="err" role="alert">{err}</p>}
            <button className="btn full" disabled={busy}>{busy ? `Waiting for ${payWith.split(' ')[0]}…` : `Pay ${fee} and open my account`}</button>
            <button type="button" className="lnk" onClick={() => { setPayStep(false); setErr(''); go('/login/seeker') }}>Pay later (you can log in once it's paid)</button>
          </form> : <>
          <Seg label="Account type" items={[['seeker', "I'm looking for work"], ['provider', "I'm hiring"]]} value={role} onChange={r => swap(signup ? 'signup' : 'login', r)} />
          <form onSubmit={submit}>
            {signup && hiring && <div className="field"><span id="a-kind">I'm hiring as a</span><Seg label="Hiring account type" items={Object.entries(HIRERS).map(([k, h]) => [k, h.label])} value={f.kind} onChange={k => { setF({ ...f, kind: k }); setErr('') }} />{guest && <small>Browse DrukLink for free. To post jobs or contact candidates, pick a plan and you'll get a passkey.</small>}</div>}
            {signup && <Field label={hiring ? H.name : 'Full name'}><input id="a-name" required value={f.name} onChange={up('name')} autoComplete={hiring && !guest ? 'organization' : 'name'} /></Field>}
            {signup && !hiring && <div className="field"><span id="a-who">I'm signing up as a</span><Seg label="Job seeker account type" items={[['student', 'College student'], ['guest', 'Guest']]} value={f.who} onChange={w => { setF({ ...f, who: w }); setErr('') }} />{seekGuest && <small>Independent Access: no partner college needed. Pay a small one-time fee of {fee} to apply for freelance jobs. Your details go to the DrukLink centre, and you can log in once it's paid.</small>}</div>}
            {signup && !hiring && !seekGuest && <Field label="Your college" hint="DrukLink is open to college students and graduates for now."><select id="a-college" required value={f.college} onChange={up('college')}><option value="" disabled>Choose your college</option>{COLLEGES.map(([g, cs]) => <optgroup key={g} label={g}>{cs.map(c => <option key={c}>{c}</option>)}</optgroup>)}</select></Field>}
            {signup && hiring && !guest && <fieldset className="reg"><legend>{H.label} registration</legend>
              <Field label={H.reg} hint={H.regHint}><input id="a-reg" required pattern={'[A-Za-z0-9\\-\\/]{4,20}'} title="4 to 20 letters or numbers" value={f.regNo} onChange={up('regNo')} placeholder={H.regEg} /></Field>
              <Field label="Taxpayer Number (TPN), optional" hint="From the Department of Revenue and Customs"><input id="a-tpn" pattern="[A-Za-z0-9]{6,12}" title="6 to 12 letters or numbers" value={f.tpn} onChange={up('tpn')} placeholder="e.g. TTH10234" /></Field>
              <Field label="Registered in"><select id="a-dz" value={f.dz} onChange={up('dz')}>{LOCATIONS.filter(l => l !== 'Remote').map(l => <option key={l}>{l}</option>)}</select></Field>
            </fieldset>}
            {seekGuest && <fieldset className="reg"><legend>Your details</legend>
              <Field label="CID number" hint="The 11 digits on your citizenship ID card"><input id="a-cid" required inputMode="numeric" pattern="[0-9]{11}" title="11 digits" maxLength={11} value={f.cid} onChange={up('cid')} placeholder="e.g. 11512003456" /></Field>
              <Field label="Mobile number"><input id="a-phone" type="tel" required inputMode="numeric" pattern="(17|77|16)[0-9]{6}" title="8 digits starting with 17, 77 or 16" maxLength={8} value={f.phone} onChange={up('phone')} placeholder="e.g. 17123456" autoComplete="tel-national" /></Field>
              <Field label="Dzongkhag you live in"><select id="a-home" value={f.home} onChange={up('home')}>{LOCATIONS.filter(l => l !== 'Remote').map(l => <option key={l}>{l}</option>)}</select></Field>
              <Field label="Highest education"><select id="a-edu" required value={f.edu} onChange={up('edu')}><option value="" disabled>Choose one</option>{EDUCATION.map(x => <option key={x}>{x}</option>)}</select></Field>
              <Field label="Skills" hint="Separate them with commas"><input id="a-skills" required value={f.skills} onChange={up('skills')} placeholder="e.g. Photography, Video editing" /></Field>
              <Field label="What work are you looking for? (optional)"><textarea id="a-about" rows={3} maxLength={400} value={f.about} onChange={up('about')} placeholder="Tell the DrukLink centre a little about yourself" /></Field>
            </fieldset>}
            <Field label="Email"><input id="a-email" type="email" required value={f.email} onChange={up('email')} placeholder="ugyen@gmail.com" autoComplete="email" /></Field>
            <Field label="Password" hint={signup ? 'At least 8 characters. Stored securely (hashed) on the server.' : undefined}><span className="pw"><input id="a-pw" type={see ? 'text' : 'password'} required minLength={8} value={f.pw} onChange={up('pw')} placeholder="At least 8 characters" autoComplete={signup ? 'new-password' : 'current-password'} /><button type="button" className="icon" onClick={() => setSee(!see)} aria-label={see ? 'Hide password' : 'Show password'}>{see ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></Field>
            {signup && <Field label="Confirm password" hint={mismatch ? <span className="err">Passwords don't match yet</span> : undefined}><input id="a-pw2" type={see ? 'text' : 'password'} required minLength={8} value={f.pw2} onChange={up('pw2')} aria-invalid={mismatch || undefined} placeholder="Type it again" autoComplete="new-password" /></Field>}
            {!signup && hiring && (askKey
              ? <Field label="Guest passkey" hint="You got it when you picked a plan."><span className="pw"><KeyRound className="pw-ic" size={18} /><input id="a-key" required value={f.key} onChange={up('key')} placeholder="DL-XXXX-XXXX-XXXX" autoComplete="off" spellCheck={false} style={{ paddingLeft: 44, textTransform: 'uppercase' }} /></span></Field>
              : <button type="button" className="lnk key-l" onClick={() => setAskKey(true)}><KeyRound size={16} />Guest with a plan? Add your passkey</button>)}
            {err && <p className="err" role="alert">{err}</p>}
            <button className="btn full" disabled={busy}>{busy ? 'One moment…' : signup ? (guest ? 'Create guest account' : seekGuest ? 'Send my details' : 'Create my account') : 'Log in'}</button>
          </form>
          <button className="lnk" onClick={() => swap(signup ? 'login' : 'signup', role)}>{signup ? 'Already have an account? Log in' : 'New here? Create an account'}</button>
          </>}
        </div>
      </main>
    </div>
  )
}
