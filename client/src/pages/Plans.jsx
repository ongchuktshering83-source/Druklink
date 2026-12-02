// FILE: client/src/pages/Plans.jsx
// PURPOSE: everything about paid plans for guest hiring accounts: the "Pick a plan" dialog (with a simulated payment
// and the passkey shown afterwards), the guest banner, and the "needs a plan" box.

// React helpers ('hooks') for remembering values and running code at the right time
import { useEffect, useState } from 'react'
// icons
import { Check, Copy, KeyRound, Lock } from 'lucide-react'
import { useStore } from '../store'
// the plans and the payment apps
import { PLANS, PAY_APPS } from '../data'
import { Sheet, Field } from '../ui'

// nu(2500) -> "Nu 2,500" (Indian-style digit grouping, as used in Bhutan)
const nu = n => 'Nu ' + n.toLocaleString('en-IN')

// Guests pick a plan here. Paying is simulated; afterwards they get a passkey, shown once.
export function Subscribe() {
  // upsell = is the dialog open
  const { upsell, act } = useStore()
  // plan = chosen plan id; pay = payment app; busy = "paying"; key = the new passkey; copied = copy done; kept = "I've saved it" ticked
  const [plan, setPlan] = useState('pro'), [pay, setPay] = useState(PAY_APPS[0]), [busy, setBusy] = useState(false), [key, setKey] = useState(''), [copied, setCopied] = useState(false), [kept, setKept] = useState(false)
  // each time the dialog opens, start fresh
  useEffect(() => { if (upsell) { setKey(''); setCopied(false); setKept(false); setBusy(false) } }, [upsell])
  // p = the chosen plan's details
  const p = PLANS.find(x => x.id === plan)
  // close: not allowed while a new passkey is shown and not yet confirmed as saved (so it isn't lost)
  const close = () => { if (key && !kept) return; act.upsell(false) }
  // buy: wait 1.2 s (pretend the bank app is confirming), then subscribe and show the passkey
  const buy = async e => {
    e.preventDefault(); setBusy(true)
    await new Promise(r => setTimeout(r, 1200)) // stand-in for the bank app's confirm screen
    setKey(await act.subscribe(p, pay)); setBusy(false)
  }
  // copy the passkey so it can be pasted (or tell them to write it down if copying fails)
  const copy = async () => { try { await navigator.clipboard.writeText(key); setCopied(true) } catch { act.say('Copy failed. Write the passkey down instead.', true) } }
  return <Sheet side open={upsell} onClose={close} title={key ? 'Your passkey' : 'Pick a plan'}>
    {/* AFTER paying: the passkey with a Copy button, how to log in from now on, an "I've saved my passkey" tick box,
        and a button (enabled only after ticking) to close and start */}
    {key ? <div className="keybox">
      <p>You're on <strong>{p.name}</strong>. Every feature is open now.</p>
      <div className="key"><KeyRound size={20} /><code>{key}</code><button type="button" className="btn ghost sm" onClick={copy}>{copied ? <><Check size={16} />Copied</> : <><Copy size={16} />Copy</>}</button></div>
      <p className="mut">From now on you log in with your <strong>email</strong>, <strong>password</strong> and this <strong>passkey</strong>. We only show it once, so save it somewhere safe.</p>
      <label className="agree"><input type="checkbox" checked={kept} onChange={e => setKept(e.target.checked)} /><span>I've saved my passkey</span></label>
      <button className="btn full" disabled={!kept} onClick={() => { act.upsell(false); act.say(`Welcome to ${p.name}`) }}>Start using DrukLink</button>
    {/* BEFORE paying: the plans as radio buttons (name, price, benefits), the payment app, an agreement tick box, and Pay */}
    </div> : <form className="plans" onSubmit={buy}>
      <p className="mut">As a guest you can look around. A plan lets you post jobs, move applicants and message candidates.</p>
      <div className="plan-list" role="radiogroup" aria-label="Plans">{PLANS.map(x => <label key={x.id} className={'plan-opt' + (x.id === plan ? ' on' : '')}>
        <input type="radio" name="plan" value={x.id} checked={x.id === plan} onChange={() => setPlan(x.id)} />
        <span className="plan-h"><strong>{x.name}</strong><span><b>{nu(x.price)}</b> / {x.per}</span></span>
        <ul>{x.perks.map(k => <li key={k}><Check size={15} />{k}</li>)}</ul></label>)}</div>
      <Field label="Pay with"><select id="sub-pay" value={pay} onChange={e => setPay(e.target.value)}>{PAY_APPS.map(a => <option key={a}>{a}</option>)}</select></Field>
      <label className="agree"><input type="checkbox" required /><span>I agree to pay {nu(p.price)} each {p.per}. Prototype: no money is taken.</span></label>
      {/* while "paying" it shows e.g. "Waiting for mBoB…" */}
      <button className="btn full" disabled={busy}>{busy ? `Waiting for ${pay.split(' ')[0]}…` : `Pay ${nu(p.price)} and get my passkey`}</button>
    </form>}
  </Sheet>
}

// GuestBar: a banner at the top of every page for guests without a plan, with a "See plans" button
export function GuestBar() {
  const { locked, act } = useStore()
  // nothing to show for everyone else
  if (!locked) return null
  return <div className="guestbar" role="note"><Lock size={18} /><span><strong>Guest view.</strong> You can browse, but posting jobs, moving applicants and messaging need a plan.</span><button className="btn sm" onClick={() => act.upsell(true)}>See plans</button></div>
}

// Locked: shown instead of a feature a guest can't use yet, e.g. <Locked what="Posting a job" />
export function Locked({ what }) {
  const { act } = useStore()
  return <div className="empty locked"><Lock size={34} /><h3>{what} needs a plan</h3><p>Guest accounts can look around for free. Pick a plan to unlock every feature. You'll get a passkey for logging in.</p><button className="btn" onClick={() => act.upsell(true)}>See plans</button></div>
}
