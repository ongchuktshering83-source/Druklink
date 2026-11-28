import { useEffect, useRef, useState } from 'react'
import { Mic, MicOff, Send, X, MessageSquare, Volume2, VolumeX, PhoneOff, Check, AudioLines, Trash2 } from 'lucide-react'
import { useStore, go } from './store'
import { Avatar } from './ui'
import { party } from './fx'
import { turn, context, hello, starters, resume, formOf } from './agent'
import { best, repair, vocabulary } from './hearing'

const Rec = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window
// written text -> text that sounds right
const spoken = t => t.replace(/\bNu\b\.?/g, '').replace(/(\d+)\s*[–-]\s*(\d+)k\b/g, '$1 to $2 thousand').replace(/(\d+)k\b/g, '$1 thousand').replace(/[“”]/g, '').replace(/DrukLink/g, 'Drook Link').replace(/Charo/g, 'Chaaro').replace(/résumé/gi, 'resume').replace(/support@druklink\.bt/g, 'support at druklink dot b t')

export default function Agent() {
  const store = useStore(), { me, act } = store
  const ctx = useRef(null); ctx.current = context(store)
  const brain = useRef({}), [open, setOpen] = useState(false), [voice, setVoice] = useState(false), [on, setOn] = useState(false), [aloud, setAloud] = useState(false)
  const [msgs, setMsgs] = useState([]), [chips, setChips] = useState([]), [form, setForm] = useState(null), [text, setText] = useState(''), [busy, setBusy] = useState(false)
  const [mode, setMode] = useState('idle'), [paused, setPaused] = useState(false), [heard, setHeard] = useState(''), [issue, setIssue] = useState(''), [nudge, setNudge] = useState(false)
  const list = useRef(null), input = useRef(null), launch = useRef(null)
  const live = useRef({ voice: false, aloud: false, on: false, paused: false, rec: null, timer: 0, net: 0, say: 0, id: 0 })
  live.current.voice = voice; live.current.aloud = aloud; live.current.mode = mode

  // ---------- speaking ----------
  // clear, gentle voices first; which ones exist depends on the browser and computer
  const VOICES = [/neerja.*natural/i, /sonia.*natural/i, /libby.*natural/i, /jenny.*natural/i, /aria.*natural/i, /google uk english female/i, /samantha/i, /hazel/i, /susan/i, /zira/i, /heera/i]
  const TONE = { pitch: 1.12, rate: 0.96, volume: 0.85 } // pitch: sharper or deeper, rate: speed, volume: softness
  const pickVoice = () => { const v = speechSynthesis.getVoices().filter(x => /^en/i.test(x.lang)); for (const want of VOICES) { const hit = v.find(x => want.test(x.name)); if (hit) return hit } return v.find(x => /natural/i.test(x.name)) || v[0] }
  const hush = () => { live.current.say++; if (canSpeak) speechSynthesis.cancel() }
  const speak = (t, then) => {
    hush(); const my = live.current.say
    if (!canSpeak) { then?.(); return }
    const parts = spoken(t).match(/[^.!?]+[.!?]*/g) || [t], v = pickVoice(); let i = 0
    setMode('speaking')
    const next = () => {
      if (my !== live.current.say) return
      if (i >= parts.length) { setMode('idle'); then?.(); return }
      const u = new SpeechSynthesisUtterance(parts[i++].trim()); if (v) { u.voice = v; u.lang = v.lang } else u.lang = 'en-GB'
      Object.assign(u, TONE); let moved = false; const on = () => { if (!moved) { moved = true; clearTimeout(g); next() } }
      const g = setTimeout(on, 3500 + u.text.length * 110) // some browsers never fire onend
      u.onend = on; u.onerror = on; live.current.utter = u; speechSynthesis.resume(); speechSynthesis.speak(u)
    }
    next()
  }

  // ---------- listening ----------
  // Once switched on, the conversation keeps going (listen, answer aloud, listen) until the user switches it off.
  const stopRec = () => { clearTimeout(live.current.timer); clearTimeout(live.current.done); clearTimeout(live.current.boot); const r = live.current.rec; live.current.rec = null; if (r) { r.onresult = r.onend = r.onerror = null; try { r.abort() } catch {} } setHeard('') }
  const hold = p => { live.current.paused = p; setPaused(p) }
  const again = (wait = 250) => { clearTimeout(live.current.timer); live.current.timer = setTimeout(() => { if (live.current.on && !live.current.paused && !document.hidden) listen() }, wait) }
  const off = () => { live.current.on = false; hold(false); setOn(false); setAloud(false); hush(); stopRec(); setMode('idle') }
  const fail = m => { off(); setIssue(m) }
  const turnOn = () => {
    if (!Rec) { setIssue('Voice input works in Chrome, Edge and Safari. You can type to me here instead.'); return false }
    live.current.on = live.current.aloud = true; live.current.net = 0; hold(false); setOn(true); setAloud(true); setIssue(''); return true
  }
  const listen = () => {
    hush(); stopRec(); hold(false)
    const r = new Rec(), L = live.current, vocab = vocabulary(store.jobs); L.rec = r
    r.lang = 'en-IN'; r.interimResults = true; r.maxAlternatives = 5
    r.continuous = !/android/i.test(navigator.userAgent) // keep hearing through short pauses; Android repeats words in this mode
    let said = '', err = ''
    const finish = () => { if (L.rec === r && said) { clearTimeout(L.done); handle(repair(said), true) } }
    r.onstart = () => clearTimeout(L.boot)
    r.onresult = e => {
      let t = '', final = true
      for (const x of e.results) { t += best(x, vocab) + ' '; if (!x.isFinal) final = false }
      said = t.trim(); L.net = 0; setHeard(repair(said)); setIssue('')
      clearTimeout(L.done); L.done = setTimeout(finish, final ? 1300 : 2200) // wait for a real pause, so nobody is cut off
    }
    r.onerror = e => { err = e.error }
    r.onend = () => {
      if (L.rec !== r) return
      clearTimeout(L.boot)
      if (said) return finish()
      L.rec = null; setHeard('')
      if (err === 'not-allowed' || err === 'service-not-allowed') return fail('The microphone is blocked. Allow it from the icon beside the address bar, then tap the mic.')
      if (err === 'audio-capture') return fail('No microphone was found.')
      if (err === 'network' && ++L.net > 1) setIssue('I am reconnecting. You can also type or tap.')
      // silence or a hiccup: keep listening
      again(err === 'network' ? Math.min(400 * 2 ** (L.net - 1), 5000) : err === 'aborted' ? 600 : 120)
    }
    L.boot = setTimeout(() => { if (L.rec === r && L.on) { stopRec(); again(300) } }, 15000) // never started (allows time for the permission prompt)
    try { r.start(); setMode('listening') } catch { L.rec = null; again(600) }
  }
  const pause = () => { hold(true); hush(); stopRec(); setMode('idle') }

  // ---------- one exchange ----------
  const add = m => setMsgs(x => [...x, { id: ++live.current.id, ...m }])
  const run = fx => fx?.forEach(f => {
    const a = { post: () => act.post(f.job), apply: () => act.apply(f.job, f.me, f.note), update: () => act.update(f.patch), save: () => act.save(f.id), stage: () => act.stage(f.id, f.to), withdraw: () => act.withdraw(f.id), editJob: () => act.editJob(f.id, f.patch), removeJob: () => act.removeJob(f.id), message: () => act.message(f.m), logout: () => act.logout(), go: () => setTimeout(() => go(f.path), 60), party: () => setTimeout(party, 250), hangup: () => setTimeout(endVoice, 2200) }[f.do]
    a?.()
  })
  const reply = r => {
    add({ who: 'bot', text: r.say, jobs: r.jobs }); setChips(r.chips || []); setForm(formOf(brain.current.task, ctx.current))
    run(r.fx)
    const next = () => !r.fx?.some(f => f.do === 'hangup') && again()
    if (live.current.voice || live.current.aloud) speak(r.say, next); else next()
  }
  const handle = (t, byVoice) => {
    if (!t.trim()) return
    hush(); stopRec(); setIssue(''); add({ who: 'me', text: t.trim() }); if (!byVoice) setText(''); setChips([]); setBusy(true); setMode('thinking')
    setTimeout(() => {
      setBusy(false); setMode('idle')
      let r; try { r = turn(brain.current, t, ctx.current) } catch (e) { console.error(e); brain.current = {}; r = { say: 'Something went wrong on my side, so I stopped that task. Please try again.', chips: starters(ctx.current) } }
      reply(r)
    }, live.current.on ? 120 : 420)
  }

  // ---------- opening, closing, resuming after login ----------
  const start = v => {
    setOpen(true); setNudge(false); const first = !msgs.length, h = hello(ctx.current)
    if (first) { add({ who: 'bot', text: h }); setChips(starters(ctx.current)) }
    if (v) { if (turnOn()) { setVoice(true); live.current.voice = true; stopRec(); speak(first ? h : 'I am listening.', () => again()) } }
    else setTimeout(() => input.current?.focus({ preventScroll: true }), 80)
  }
  const micToggle = () => { if (on) off(); else if (turnOn()) listen() }
  const toChat = () => { live.current.voice = false; setVoice(false); if (live.current.paused) off() } // the conversation stays on
  const endVoice = () => { live.current.voice = false; setVoice(false); off(); setIssue('') }
  const close = () => { endVoice(); setOpen(false); launch.current?.focus() }
  const wipe = () => { hush(); stopRec(); brain.current = {}; setForm(null); setMsgs([]); setTimeout(() => { const h = hello(ctx.current); add({ who: 'bot', text: h }); setChips(starters(ctx.current)); if (live.current.on) speak(h, () => again()) }, 0) }
  useEffect(() => { const r = resume(brain.current, ctx.current); if (r) { setOpen(true); setTimeout(() => reply(r), 700) } else if (msgs.length && !brain.current.task) setChips(starters(ctx.current)) }, [me?.id])
  useEffect(() => { list.current?.scrollTo({ top: 1e6, behavior: 'smooth' }) }, [msgs, busy, form, chips])
  useEffect(() => { const t = setTimeout(() => setNudge(true), 6000), u = setTimeout(() => setNudge(false), 15000); if (canSpeak) speechSynthesis.getVoices(); return () => { clearTimeout(t); clearTimeout(u); hush(); stopRec() } }, [])
  useEffect(() => { const f = e => { if (e.key === 'Escape' && open && !document.querySelector('dialog[open]')) close() }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) })
  useEffect(() => { const f = () => { if (document.hidden) { hush(); stopRec(); setMode('idle') } else if (live.current.mode === 'idle') again() }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f) }, [])

  const revive = useRef(); revive.current = () => { const L = live.current; if (L.on && !L.paused && !L.rec && !document.hidden && (L.mode === 'idle' || L.mode === 'listening') && !speechSynthesis.speaking) again(0) }
  useEffect(() => { if (!canSpeak || !on) return; const t = setInterval(() => revive.current(), 6000); return () => clearInterval(t) }, [on])

  const face = mode === 'idle' && on && !paused ? 'listening' : mode // no flicker to "off" between turns
  const last = [...msgs].reverse().find(m => m.who === 'bot'), done = form ? form.rows.filter(r => r.value).length : 0
  const Form = form && <div className="ag-form"><div className="ag-form-h"><strong>{form.title}</strong><span>{done} of {form.rows.length}</span></div><div className="ag-bar"><i style={{ width: done / form.rows.length * 100 + '%' }} /></div>
    <ul>{form.rows.map(r => <li key={r.k} className={r.now ? 'now' : ''}><button disabled={!r.value} onClick={() => handle('Change ' + r.label.toLowerCase())} title={r.value ? 'Change' : undefined}><span>{r.label}</span><b>{r.value || (r.now ? 'Listening for this' : '')}</b>{r.value && <Check size={15} />}</button></li>)}</ul></div>
  const Chips = chips.length > 0 && <div className="ag-chips">{chips.map(x => <button key={x} onClick={() => handle(x)}>{x}</button>)}</div>
  const status = { listening: 'Listening', speaking: 'Speaking', thinking: 'One moment', idle: paused ? 'Paused, tap to talk' : 'Tap the mic to talk' }[face]

  return <>
    {!open && <div className={'ag-launch' + (me ? ' in-app' : '')}>{nudge && <button className="ag-nudge" onClick={() => start(false)}>Need a hand? Ask me, or just talk.</button>}
      <button className="ag-open" ref={launch} onClick={() => start(false)} aria-label="Open the DrukLink assistant"><img src="./mark.png" alt="" width="26" /><span>Ask Charo</span></button></div>}
    {open && <section className={'ag' + (voice ? ' talk' : '') + (me ? ' in-app' : '')} role="dialog" aria-label="Charo, the DrukLink assistant">
      <header><span className={'ag-face ' + face}><img src="./mark.png" alt="" /></span><div><strong>Charo</strong><small>{voice ? status : on ? status + ' · voice on' : 'DrukLink assistant'}</small></div>
        {!voice && <button className="icon" onClick={wipe} aria-label="Start a new chat" title="New chat"><Trash2 size={18} /></button>}
        {canSpeak && !voice && <button className="icon" aria-pressed={aloud} onClick={() => { if (aloud) { live.current.aloud = false; hush(); if (face === 'speaking') { setMode('idle'); again() } } setAloud(!aloud) }} aria-label={aloud ? 'Stop reading replies aloud' : 'Read replies aloud'} title="Read aloud">{aloud ? <Volume2 size={19} /> : <VolumeX size={19} />}</button>}
        <button className="icon" onClick={close} aria-label="Close assistant"><X size={20} /></button></header>

      {voice ? <div className="ag-voice">
        <button className={'orb ' + face} onClick={() => face === 'listening' ? pause() : turnOn() && listen()} aria-label={face === 'listening' ? 'Stop listening' : 'Start listening'}><i /><i /><i /><span>{face === 'speaking' ? <AudioLines size={40} /> : face === 'idle' ? <MicOff size={36} /> : <Mic size={40} />}</span></button>
        <p className="ag-heard" aria-live="polite">{heard || issue || (face === 'speaking' || face === 'idle' ? last?.text : face === 'thinking' ? msgs.at(-1)?.text : 'Go ahead, I am listening.')}</p>
        {Form}{Chips}
        <div className="ag-ctl"><button className="btn ghost" onClick={toChat}><MessageSquare size={18} />Back to chat</button><button className="btn end" onClick={close}><PhoneOff size={18} />End</button></div>
      </div> : <>
        <div className="ag-list" ref={list} aria-live="polite">
          {msgs.map(m => <div key={m.id} className={'ag-m ' + m.who}><p>{m.text}</p>{m.jobs && <ul className="ag-jobs">{m.jobs.map(id => store.jobs.find(j => j.id === id)).filter(Boolean).map(j => <li key={j.id}><Avatar name={j.company} size={38} /><span><strong>{j.title}</strong><small>{j.company}, {j.location}</small><em>{j.salary}</em></span>{me?.role !== 'provider' && (ctx.current.applied.has(j.id) ? <small>Applied</small> : <button onClick={() => handle('Apply for ' + j.title + ' at ' + j.company)}>Apply</button>)}</li>)}</ul>}</div>)}
          {busy && <div className="ag-m bot"><p className="dots"><i /><i /><i /></p></div>}
          {Form}{Chips}
        </div>
        {issue && <p className="ag-issue" role="alert">{issue}</p>}
        <form className="ag-in" onSubmit={e => { e.preventDefault(); handle(text) }}><input id="ag-t" ref={input} value={text} onChange={e => setText(e.target.value)} placeholder={on ? heard || (face === 'listening' ? 'Listening, go ahead' : status) : 'Ask, or tell me what to do'} aria-label="Message Charo" autoComplete="off" maxLength={500} />
          <button type="button" className={'icon' + (on ? ' rec' : '')} aria-pressed={on} onClick={micToggle} aria-label={on ? 'Turn voice off' : 'Turn voice on'} title={on ? 'Turn voice off' : 'Turn voice on'}><Mic size={20} /></button>
          {text.trim() ? <button className="ag-go" aria-label="Send"><Send size={18} /></button> : <button type="button" className="ag-go" onClick={() => start(true)} aria-label="Start a voice conversation" title="Talk to Charo"><AudioLines size={20} /></button>}</form>
      </>}
    </section>}
  </>
}
