import { useEffect, useRef } from "react"
import { useStore, useRoute } from './store'
import Landing from './pages/Landing'
import Auth from './pages/Auth'
import Portal from './pages/Portal'
import Agent from './Charo'
import { Check, AlertCircle } from 'lucide-react'

export default function App() {
  const { me, toast, ready, offline } = useStore()
  const r = useRoute()
  const pop = useRef(null)
  // popover keeps toasts above open dialogs
  useEffect(() => { const p = pop.current; if (!p.showPopover) return; if (p.matches(":popover-open")) p.hidePopover(); if (toast) p.showPopover() }, [toast])
  useEffect(() => { scrollTo(0, 0) }, [r.split('/')[1]])
  let page
  // wait for the first answer from the server so a reload on #/app doesn't flash the login page
  if (!ready) page = <div className="boot" aria-busy="true" />
  else if (r.startsWith('/app') && me) page = <Portal route={r} />
  else if (r.startsWith('/login') || r.startsWith('/signup') || r.startsWith('/app')) page = <Auth route={r} />
  else page = <Landing />
  return <>{offline && <p className="offline" role="alert">Can't reach the DrukLink server. Changes won't be saved until it's back.</p>}{page}<Agent /><div className="toasts" ref={pop} popover="manual" role="status" aria-live="polite">{toast && <div key={toast.id} className={'toast' + (toast.bad ? ' bad' : '')}>{toast.bad ? <AlertCircle size={17} /> : <Check size={17} />}{toast.text}</div>}</div></>
}
