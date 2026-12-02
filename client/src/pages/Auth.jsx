// FILE: client/src/pages/Auth.jsx
// PURPOSE: the log-in, sign-up and forgot-password pages (addresses #/login/..., #/signup/..., #/forgot/...).
// The left side shows the logo, a spinning ring of cards and a slogan; the right side shows the form.

// React helpers ('hooks'): useEffect (run code after the page appears, e.g. timers), useState (values that change, like what's typed in a box)
import { useEffect, useState } from 'react'
// icons
import { ArrowLeft, Eye, EyeOff, KeyRound, MailCheck } from 'lucide-react'
// the store (data + actions), go() to change page, api() to call the server directly
import { useStore, go, api } from '../store'
// fixed lists: colleges, hiring account types, dzongkhags
import { COLLEGES, HIRERS, LOCATIONS } from '../data'
// shared UI pieces
import { Logo, Field, Seg, Avatar } from '../ui'
// the 3D card ring and the job card face
import { Ring, JobFace } from '../fx'

// sample candidates for the card ring on the "I'm hiring" side: [name, place, skills, experience] -> objects
const PEOPLE = [['Pema Lhamo', 'Thimphu', 'React, CSS', '1 yr experience'], ['Karma Dorji', 'Paro', 'Figma, Illustration', '2 yrs experience'], ['Sonam Choden', 'Bumthang', 'TypeScript', '4 yrs experience'], ['Jigme Norbu', 'Mongar', 'Photography', 'Final-year student'], ['Deki Yangzom', 'Haa', 'Writing, Dzongkha', '3 yrs experience'], ['Ugyen Tshering', 'Gasa', 'Trek guiding', '6 yrs experience']].map(([name, loc, s, exp]) => ({ id: name, name, loc, skills: s.split(', '), exp }))


// Auth page. `route` is the address, e.g. "/signup/provider"
export default function Auth({ route }) {
  // act = actions (login, signup, say); jobs = for the card ring
  const { act, jobs } = useStore()
  // which form: sign-up or log-in; which side: hiring (provider) or looking for work (seeker)
  const signup = route.startsWith('/signup'), hiring = route.endsWith('provider'), role = hiring ? 'provider' : 'seeker'
  // forgot-password mode
  const forgot = route.startsWith('/forgot')
  // f = all form values (name, email, password, password again, college, hiring kind, registration no, TPN, dzongkhag, passkey)
  const [f, setF] = useState({ name: '', email: '', pw: '', pw2: '', college: '', kind: 'company', regNo: '', tpn: '', dz: 'Thimphu', key: '' })
  // err = error message; see = show password as text; busy = waiting for the server; askKey = show the passkey field
  const [err, setErr] = useState(''), [see, setSee] = useState(false), [busy, setBusy] = useState(false), [askKey, setAskKey] = useState(false)
  // up('email') returns a change handler that saves that field's new value and clears the error
  const up = k => e => { setF({ ...f, [k]: e.target.value }); setErr('') }
  // H = labels for the chosen hiring kind; guest = signing up as a guest hirer; mismatch = the two passwords differ
  const H = HIRERS[f.kind], guest = hiring && f.kind === 'guest', mismatch = signup && f.pw2 && f.pw !== f.pw2
  // submit: runs when the form is sent
  const submit = async e => {
    // stop the browser reloading the page; ignore double clicks while busy
    e.preventDefault(); if (busy) return
    if (signup && f.pw !== f.pw2) return setErr("The two passwords don't match.")
    // the passkey is only sent when logging in on the hiring side and one was typed
    const pw = f.pw, key = !signup && hiring && f.key.trim() ? f.key.trim() : null
    // extra sign-up details: college for job seekers; kind (and for non-guests: dzongkhag, registration no, TPN) for hiring
    let extra = {}
    if (signup && !hiring) extra = { college: f.college }
    if (signup && hiring) extra = { kind: f.kind, ...(!guest && { location: f.dz, regNo: f.regNo.trim().toUpperCase(), tpn: f.tpn.trim().toUpperCase() }) }
    // call the server (sign up or log in) and wait; r = error message, 'PASSKEY', or nothing on success
    setBusy(true)
    const r = await (signup ? act.signup(f.name.trim(), f.email, role, pw, extra) : act.login(f.email, role, pw, key))
    setBusy(false)
    // a guest with a plan must add their passkey: show the field and put the cursor in it
    if (r === 'PASSKEY') { setAskKey(true); setErr('This guest account has a plan. Enter your passkey to finish logging in.'); setTimeout(() => document.getElementById('a-key')?.focus(), 50) }
    // an error: show it
    else if (r) setErr(r)
    // success: a welcome toast (the store already moved to #/app)
    else act.say(signup ? (guest ? 'Welcome! Look around, then pick a plan to post jobs.' : 'Account created') : 'Welcome back')
  }
  // swap('login', 'seeker'): switch form or side
  const swap = (m, r) => { setErr(''); go(`/${m}/${r}`) }
  // ring cards: sample people on the hiring side, otherwise the first 7 open jobs
  const cards = hiring ? PEOPLE : jobs.filter(j => j.status === 'Live').slice(0, 7)
  return (
    <div className="auth">
      {/* LEFT SIDE: logo, spinning card ring, slogan */}
      <div className="auth-l">
        <Logo />
        {/* key={role} makes a fresh ring when you switch side; each card shows a person (hiring side) or a job */}
        <div className="auth-art"><Ring key={role} label="Spin the cards" items={cards} render={x => hiring ? <><span className="swipe-top"><Avatar name={x.name} size={44} /><span className="tag">{x.loc}</span></span><strong>{x.name}</strong><small>{x.skills.join(', ')}</small><em>{x.exp}</em></> : <JobFace j={x} />} /></div>
        <h1>{hiring ? <>Your next hire<br /><i>is already here.</i></> : <>Stop scrolling.<br /><i>Start earning.</i></>}</h1>
      </div>
      {/* RIGHT SIDE: back link and the form */}
      <main className="auth-r">
        <a className="lnk back" href="#/"><ArrowLeft size={17} />Home</a>
        {/* forgot-password mode shows ForgotBox (below); otherwise the log-in / sign-up box */}
        {forgot ? <ForgotBox role={role} /> :
        <div className="auth-box">
          <h2>{signup ? 'Make your move' : 'Good to see you'}</h2>
          {/* the two tabs: looking for work / hiring */}
          <Seg label="Account type" items={[['seeker', "I'm looking for work"], ['provider', "I'm hiring"]]} value={role} onChange={r => swap(signup ? 'signup' : 'login', r)} />
          <form onSubmit={submit}>
            {/* sign-up, hiring: choose Company / Business / Guest (guests get an explanation) */}
            {signup && hiring && <div className="field"><span id="a-kind">I'm hiring as a</span><Seg label="Hiring account type" items={Object.entries(HIRERS).map(([k, h]) => [k, h.label])} value={f.kind} onChange={k => { setF({ ...f, kind: k }); setErr('') }} />{guest && <small>Browse DrukLink for free. To post jobs or contact candidates, pick a plan and you'll get a passkey.</small>}</div>}
            {/* sign-up: name (company/business name for hiring accounts) */}
            {signup && <Field label={hiring ? H.name : 'Full name'}><input id="a-name" required value={f.name} onChange={up('name')} autoComplete={hiring && !guest ? 'organization' : 'name'} /></Field>}
            {/* sign-up, job seeker: college dropdown, grouped by type of institution */}
            {signup && !hiring && <Field label="Your college" hint="DrukLink is open to college students and graduates for now."><select id="a-college" required value={f.college} onChange={up('college')}><option value="" disabled>Choose your college</option>{COLLEGES.map(([g, cs]) => <optgroup key={g} label={g}>{cs.map(c => <option key={c}>{c}</option>)}</optgroup>)}</select></Field>}
            {/* sign-up, company/business: registration number, optional TPN, and dzongkhag; `pattern` makes the browser check the format */}
            {signup && hiring && !guest && <fieldset className="reg"><legend>{H.label} registration</legend>
              <Field label={H.reg} hint={H.regHint}><input id="a-reg" required pattern={'[A-Za-z0-9\\-\\/]{4,20}'} title="4 to 20 letters or numbers" value={f.regNo} onChange={up('regNo')} placeholder={H.regEg} /></Field>
              <Field label="Taxpayer Number (TPN), optional" hint="From the Department of Revenue and Customs"><input id="a-tpn" pattern="[A-Za-z0-9]{6,12}" title="6 to 12 letters or numbers" value={f.tpn} onChange={up('tpn')} placeholder="e.g. TTH10234" /></Field>
              <Field label="Registered in"><select id="a-dz" value={f.dz} onChange={up('dz')}>{LOCATIONS.filter(l => l !== 'Remote').map(l => <option key={l}>{l}</option>)}</select></Field>
            </fieldset>}
            {/* email (always) */}
            <Field label="Email"><input id="a-email" type="email" required value={f.email} onChange={up('email')} placeholder="ugyen@gmail.com" autoComplete="email" /></Field>
            {/* password, with an eye button to show/hide it */}
            <Field label="Password" hint={signup ? 'At least 8 characters. Stored securely (hashed) on the server.' : undefined}><span className="pw"><input id="a-pw" type={see ? 'text' : 'password'} required minLength={8} value={f.pw} onChange={up('pw')} placeholder="At least 8 characters" autoComplete={signup ? 'new-password' : 'current-password'} /><button type="button" className="icon" onClick={() => setSee(!see)} aria-label={see ? 'Hide password' : 'Show password'}>{see ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></Field>
            {/* log-in: "Forgot password?" link */}
            {!signup && <button type="button" className="lnk forgot-l" onClick={() => { setErr(''); go('/forgot/' + role) }}>Forgot password?</button>}
            {/* sign-up: type the password again; warns while they don't match */}
            {signup && <Field label="Confirm password" hint={mismatch ? <span className="err">Passwords don't match yet</span> : undefined}><input id="a-pw2" type={see ? 'text' : 'password'} required minLength={8} value={f.pw2} onChange={up('pw2')} aria-invalid={mismatch || undefined} placeholder="Type it again" autoComplete="new-password" /></Field>}
            {/* log-in, hiring: the guest passkey field, or a link that opens it */}
            {!signup && hiring && (askKey
              ? <Field label="Guest passkey" hint="You got it when you picked a plan."><span className="pw"><KeyRound className="pw-ic" size={18} /><input id="a-key" required value={f.key} onChange={up('key')} placeholder="DL-XXXX-XXXX-XXXX" autoComplete="off" spellCheck={false} style={{ paddingLeft: 44, textTransform: 'uppercase' }} /></span></Field>
              : <button type="button" className="lnk key-l" onClick={() => setAskKey(true)}><KeyRound size={16} />Guest with a plan? Add your passkey</button>)}
            {/* error message (role="alert" makes screen readers read it at once) */}
            {err && <p className="err" role="alert">{err}</p>}
            {/* submit button; its text depends on the mode */}
            <button className="btn full" disabled={busy}>{busy ? 'One moment…' : signup ? (guest ? 'Create guest account' : 'Create my account') : 'Log in'}</button>
          </form>
          {/* switch between log-in and sign-up */}
          <button className="lnk" onClick={() => swap(signup ? 'login' : 'signup', role)}>{signup ? 'Already have an account? Log in' : 'New here? Create an account'}</button>
        </div>}
      </main>
    </div>
  )
}

// Forgot password in three steps on one page: email → 6-digit code from the email → new password
function ForgotBox({ role }) {
  const { act } = useStore()
  // step = 'email', 'code' or 'password'; the values typed in each step
  const [step, setStep] = useState('email'), [email, setEmail] = useState(''), [code, setCode] = useState('')
  const [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [see, setSee] = useState(false)
  // err = error; msg = the "we've sent a code" message; busy = waiting; wait = seconds until "Send a new code" works again
  const [err, setErr] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), [wait, setWait] = useState(0)
  // "Send a new code" unlocks after a minute (the server sends at most one email a minute)
  // count `wait` down by 1 every second until it reaches 0
  useEffect(() => { if (!wait) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t) }, [wait])
  // run(fn): run a server step with the busy flag on, showing any error it throws
  const run = async fn => { if (busy) return; setBusy(true); setErr(''); try { await fn() } catch (x) { setErr(x.message) } setBusy(false) }
  // step 1: ask the server to email a code, then show the code step and start the 60-second wait
  const send = () => run(async () => { setMsg((await api('/auth/forgot', { email: email.trim() })).message); setCode(''); setStep('code'); setWait(60) })
  // step 2: check the code with the server; if right, go to the new-password step
  const verify = () => run(async () => { await api('/auth/reset/verify', { email: email.trim(), code }); setStep('password') })
  // step 3: save the new password, then go to log-in (on the right side) with a toast
  const save = () => run(async () => {
    if (pw !== pw2) throw new Error("The two passwords don't match.")
    const d = await api('/auth/reset', { email: email.trim(), code, password: pw })
    act.say('Password changed. Log in with your new password.'); go('/login/' + d.role)
  })
  // onSubmit(send) makes a form handler that stops the page reloading and runs the step
  const onSubmit = f => e => { e.preventDefault(); f() }
  const mismatch = pw2 && pw !== pw2
  return (
    <div className="auth-box">
      <h2>{step === 'password' ? 'Choose a new password' : 'Forgot your password?'}</h2>
      {/* STEP 1: email */}
      {step === 'email' && <>
        <p className="auth-sub">Enter the email you signed up with. We'll email you a 6-digit code.</p>
        <form onSubmit={onSubmit(send)}>
          <Field label="Email"><input id="f-email" type="email" required value={email} onChange={e => { setEmail(e.target.value); setErr('') }} placeholder="ugyen@gmail.com" autoComplete="email" autoFocus /></Field>
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn full" disabled={busy}>{busy ? 'Sending…' : 'Send code'}</button>
        </form>
      </>}
      {/* STEP 2: the 6-digit code. inputMode numeric = phones show a number keypad; one-time-code lets phones fill in the code for you;
          only digits are kept, at most 6; the button only works when exactly 6 digits are typed */}
      {step === 'code' && <>
        <p className="auth-msg" role="status"><MailCheck size={22} />{msg}</p>
        <form onSubmit={onSubmit(verify)}>
          <Field label="6-digit code" hint="It expires in 10 minutes."><input id="f-code" className="otp" required inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} title="The 6 numbers from the email" value={code} onChange={e => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setErr('') }} placeholder="••••••" autoFocus /></Field>
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn full" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Continue'}</button>
        </form>
        {/* go back to change the email, or ask for a new code (with a countdown) */}
        <div className="otp-row">
          <button className="lnk" onClick={() => { setStep('email'); setErr('') }}>Change email</button>
          <button className="lnk" disabled={busy || wait > 0} onClick={send}>{wait ? `Send a new code in ${wait}s` : 'Send a new code'}</button>
        </div>
      </>}
      {/* STEP 3: new password twice, with show/hide */}
      {step === 'password' && <>
        <p className="auth-sub">For {email.trim()}</p>
        <form onSubmit={onSubmit(save)}>
          <Field label="New password" hint="At least 8 characters."><span className="pw"><input id="r-pw" type={see ? 'text' : 'password'} required minLength={8} value={pw} onChange={e => { setPw(e.target.value); setErr('') }} placeholder="At least 8 characters" autoComplete="new-password" autoFocus /><button type="button" className="icon" onClick={() => setSee(!see)} aria-label={see ? 'Hide password' : 'Show password'}>{see ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></Field>
          <Field label="Confirm new password" hint={mismatch ? <span className="err">Passwords don't match yet</span> : undefined}><input id="r-pw2" type={see ? 'text' : 'password'} required minLength={8} value={pw2} onChange={e => { setPw2(e.target.value); setErr('') }} aria-invalid={mismatch || undefined} placeholder="Type it again" autoComplete="new-password" /></Field>
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn full" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
        </form>
      </>}
      <button className="lnk" onClick={() => go('/login/' + role)}><ArrowLeft size={16} />Back to log in</button>
    </div>
  )
}
