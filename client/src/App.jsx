// FILE: client/src/App.jsx
// PURPOSE: the main part of the website. It decides which page to show (home, log in/sign up, or the logged-in pages)
// and shows the small pop-up messages ("toasts") at the bottom of the screen.

// React 'hooks' are built-in helpers: useEffect = run some code after the page appears; useRef = remember a page element
import { useEffect, useRef } from "react"
// useStore = the app's shared data; useRoute = the current page address after the # (e.g. "/login/seeker")
import { useStore, useRoute } from './store'
// the three main page groups
import Landing from './pages/Landing'
import Auth from './pages/Auth'
import Portal from './pages/Portal'
// tick and warning icons for the toasts
import { Check, AlertCircle } from 'lucide-react'

// `export default` = this is the main thing this file gives to other files; main.jsx uses it as App
export default function App() {
  // me = the logged-in user (or null); toast = the current pop-up message; ready = first data has arrived; offline = can't reach the server
  const { me, toast, ready, offline } = useStore()
  // r = the current page address, e.g. "/app/jobs"
  const r = useRoute()
  // pop = the box that holds the pop-up messages
  const pop = useRef(null)
  // 'popover' is a browser feature that keeps the pop-up messages on top of open dialog boxes
  // whenever `toast` changes: hide the pop-up box if it's showing, then show it again if there's a new message
  useEffect(() => { const p = pop.current; if (!p.showPopover) return; if (p.matches(":popover-open")) p.hidePopover(); if (toast) p.showPopover() }, [toast])
  // when the main section changes (e.g. from /login to /app), scroll to the top of the page
  useEffect(() => { scrollTo(0, 0) }, [r.split('/')[1]])
  // `page` will hold the page to show
  let page
  // wait for the first answer from the server so a reload on #/app doesn't flash the login page
  // aria-busy tells screen readers (apps that read the screen aloud for blind users) that the page is loading
  if (!ready) page = <div className="boot" aria-busy="true" />
  // logged in and on an /app address: show the logged-in pages (dashboard, jobs, inbox...)
  else if (r.startsWith('/app') && me) page = <Portal route={r} />
  // login, sign-up, forgot password, or /app while logged out: the login/sign-up page
  else if (['/login', '/signup', '/app', '/forgot'].some(p => r.startsWith(p))) page = <Auth route={r} />
  // anything else: the home (landing) page
  else page = <Landing />
  // <>...</> groups things together without adding an extra box. It shows: a red 'offline' bar when the server
  // can't be reached, then the page, then the pop-up message area. role/aria-live make screen readers read new messages aloud.
  // A toast gets the "bad" style and a warning icon for errors, or a tick icon for success.
  return <>{offline && <p className="offline" role="alert">Can't reach the DrukLink server. Changes won't be saved until it's back.</p>}{page}<div className="toasts" ref={pop} popover="manual" role="status" aria-live="polite">{toast && <div key={toast.id} className={'toast' + (toast.bad ? ' bad' : '')}>{toast.bad ? <AlertCircle size={17} /> : <Check size={17} />}{toast.text}</div>}</div></>
}
