// FILE: client/src/fx.jsx
// PURPOSE: visual effects: the spinning 3D ring of cards (login page), the confetti burst, and the
// "flight" section on the home page where job cards rush towards you as you scroll.

// useEffect = run code after the page appears; useRef = remember values or page elements without redrawing the page
import { useEffect, useRef } from 'react'
// calm() = the 'reduce motion' setting; Avatar = the circle with initials
import { calm, Avatar } from './ui'

// Draggable 3D ring of cards. Spins slowly, keeps its momentum, click the front card to open it.
// items = the things to show; render(x) = how to draw one card; onOpen = what happens when the front card is clicked; label = name read by screen readers
export function Ring({ items, render, onOpen, label }) {
  // stage = the ring's box; els = each card element; open = always the latest onOpen
  const stage = useRef(null), els = useRef([]), open = useRef(onOpen)
  open.current = onOpen
  // api = small functions the code below can call (turn, go to a card, is this card at the front?)
  const api = useRef({})
  useEffect(() => {
    // n = number of cards; step = degrees between two cards
    const n = items.length, step = 360 / n
    // a = current angle; v = spin speed; drag = info about a drag; raf = animation frame number; goal = angle we're turning to; hover = mouse is over the ring
    let a = 0, v = 0, drag = null, raf, last = performance.now(), goal = null, hover = false
    // paint(): place every card around the circle for the current angle
    const paint = () => {
      // w = card width; r = the circle's radius, big enough that cards don't overlap
      const w = els.current[0]?.offsetWidth || 220, r = Math.max(w * .95, w / 2 / Math.tan(Math.PI / n) + 22)
      els.current.forEach((el, i) => {
        if (!el) return
        // t = this card's angle; c = how much it faces us (cosine: 1 = straight at us, -1 = facing away)
        const t = a + i * step, c = Math.cos(t * Math.PI / 180)
        // move it to its spot on the circle in 3D
        el.style.transform = `translate(-50%,-50%) translateZ(${-r}px) rotateY(${t}deg) translateZ(${r}px)`
        // cards further back are faded, darker and drawn behind
        el.style.opacity = Math.max(0, Math.min(1, c * 3)); el.style.filter = `brightness(${.35 + .65 * Math.max(0, c) ** 2})`; el.style.zIndex = Math.round(c * 100) + 100
        // only cards facing us can be clicked
        el.style.pointerEvents = c > .45 ? 'auto' : 'none'
        // only the front card can be reached with the Tab key
        el.tabIndex = c > .9 ? 0 : -1
      })
    }
    // tick(): runs on every animation frame (about 60 times a second)
    const tick = now => {
      // dt = seconds since the last frame (limited, so a pause doesn't make it jump)
      const dt = Math.max(0, Math.min(.05, (now - last) / 1000)); last = now
      // turning to a chosen card: move a share of the remaining distance each frame; stop when very close
      if (goal !== null) { a += (goal - a) * Math.min(1, dt * 7); if (Math.abs(goal - a) < .1) { a = goal; goal = null } }
      // not dragging: keep spinning from the flick, slow down little by little, and drift slowly unless the mouse is on it
      else if (!drag) { a += v * dt; v *= Math.exp(-dt * 2.2); if (!hover) a -= dt * 9 }
      paint(); raf = requestAnimationFrame(tick)
    }
    const el = stage.current
    // mouse/finger pressed: start a drag and stop any spinning
    const down = e => { drag = { x: e.clientX, m: 0, t: performance.now(), id: e.pointerId }; goal = null; v = 0 }
    // mouse/finger moved while dragging: turn the ring with it and measure the speed for the flick
    const move = e => {
      if (!drag) return
      // dx = movement since last time; m = total movement (to tell a drag from a click)
      const dx = e.clientX - drag.x, now = performance.now(); drag.x = e.clientX; drag.m += Math.abs(dx)
      // once a real drag starts, keep following the mouse even if it leaves the ring
      if (drag.m > 6 && !el.hasPointerCapture(drag.id)) el.setPointerCapture(drag.id)
      a += dx * .35; v = dx * .35 / Math.max(.008, (now - drag.t) / 1000); drag.t = now; if (calm()) paint()
    }
    // mouse/finger released: remember if it was a drag (so the click that comes right after is ignored)
    const up = () => { if (drag) api.current.moved = drag.m > 6; drag = null }
    // mouse enters/leaves the ring
    const en = () => { hover = true }, lv = () => { hover = false }
    // start listening for mouse/finger actions
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerenter', en); el.addEventListener('pointerleave', lv)
    // to(i): turn the shortest way round to card i
    api.current.to = i => { let g = -i * step; while (g - a > 180) g -= 360; while (g - a < -180) g += 360; goal = g; if (calm()) { a = g; goal = null; paint() } }
    // front(i): is card i facing us?
    api.current.front = i => Math.cos((a + i * step) * Math.PI / 180) > .9
    // turn(d): move d cards left or right
    api.current.turn = d => api.current.to(Math.round(-a / step) + d)
    // draw once, then animate (unless reduced motion)
    paint(); if (!calm()) raf = requestAnimationFrame(tick)
    // clean-up: stop animating and stop listening
    return () => { cancelAnimationFrame(raf); [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['pointerenter', en], ['pointerleave', lv]].forEach(([k, f]) => el.removeEventListener(k, f)) }
  }, [items.length])
  // Left/Right arrow keys turn the ring. Each card is a button: ignore the click right after a drag;
  // clicking the front card opens it, clicking another card turns it to the front.
  return <div className="ring3" ref={stage} role="group" aria-label={label} onKeyDown={e => { if (e.key === 'ArrowRight') api.current.turn(1); if (e.key === 'ArrowLeft') api.current.turn(-1) }}>
    {items.map((x, i) => <button type="button" key={x.id} ref={el => { els.current[i] = el }} className="ring3-c" onClick={() => { if (api.current.moved) { api.current.moved = false; return } api.current.front(i) ? open.current?.(x) : api.current.to(i) }}>{render(x)}</button>)}
  </div>
}

// JobFace: the inside of a small job card: company avatar, job type, title, company and salary
export const JobFace = ({ j }) => <><span className="swipe-top"><Avatar name={j.company} size={44} /><span className="tag">{j.type}</span></span><strong>{j.title}</strong><small>{j.company}</small><em>{j.salary}</em></>

// Gold and platinum confetti for the moments that matter.
// party(): draws 150 confetti pieces flying up and falling, on a temporary canvas, for about 2.6 seconds
export function party() {
  // no confetti with reduced motion
  if (calm()) return
  // make a full-screen 'canvas' (a blank area we can draw on)
  const c = document.createElement('canvas'); c.className = 'party'; c.width = innerWidth; c.height = innerHeight
  // put it inside an open dialog if there is one (so it shows on top), otherwise in the page
  ;(document.querySelector('dialog[open]') || document.body).append(c)
  // g = the drawing tool; cols = confetti colours; p = 150 pieces, each shot upward at a random angle and speed
  // from near the bottom middle, with a random spin, size and colour
  const g = c.getContext('2d'), cols = ['#ffc000', '#e8ecf4', '#7ba2ff', '#ff6b00'], p = Array.from({ length: 150 }, () => { const a = -Math.PI / 2 + (Math.random() - .5) * 1.9, s = 500 + Math.random() * 900; return { x: innerWidth / 2, y: innerHeight * .72, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: Math.random() * 6, w: 5 + Math.random() * 7, k: 3 + Math.random() * 9, c: cols[Math.random() * 4 | 0] } })
  let t0 = performance.now(), last = t0
  // f(): one animation frame
  const f = now => {
    // dt = seconds since last frame; clear the canvas
    const dt = Math.max(0, Math.min(.04, (now - last) / 1000)); last = now; g.clearRect(0, 0, c.width, c.height)
    // life goes from 1 to 0 over 2.6 seconds; at 0 remove the canvas and stop
    const life = 1 - (now - t0) / 2600; if (life <= 0) return c.remove()
    // for each piece: gravity pulls it down, air slows it sideways, move and spin it, then draw a small turned rectangle
    // (squashing it with cos makes it look like it's flipping); they fade out near the end
    p.forEach(o => { o.vy += 1300 * dt; o.vx *= 1 - dt * 1.1; o.x += o.vx * dt; o.y += o.vy * dt; o.r += o.k * dt; g.save(); g.globalAlpha = Math.min(1, life * 2.5); g.translate(o.x, o.y); g.rotate(o.r); g.scale(1, Math.cos(o.r * 1.6)); g.fillStyle = o.c; g.fillRect(-o.w / 2, -o.w / 3, o.w, o.w * .66); g.restore() })
    requestAnimationFrame(f)
  }
  // start, and remove the canvas after 4 seconds no matter what
  requestAnimationFrame(f); setTimeout(() => c.remove(), 4000)
}

// Flight: job cards fly past as you scroll.
// A tall section: as you scroll through it, job cards fly towards you in 3D, and the headline changes at the end.
export function Flight({ jobs, onOpen }) {
  // sec = the section; els = the flying cards; txt = the two headlines; box = the 3D space that tilts with the mouse
  const sec = useRef(null), els = useRef([]), txt = useRef([]), box = useRef(null)
  useEffect(() => {
    if (calm()) return
    // GAP = distance between cards in depth; n = number of cards
    const GAP = 400, n = jobs.length
    // f(): place everything for the current scroll position
    const f = () => {
      // p = how far through the section we've scrolled (0 to 1)
      const s = sec.current, p = Math.max(0, Math.min(1, (scrollY - s.offsetTop) / (s.offsetHeight - innerHeight)))
      // trip = how far the 'camera' has travelled
      const trip = p * (n * GAP + 450)
      els.current.forEach((el, i) => {
        if (!el) return
        // z = how deep the card is (it comes towards us as we scroll); a = its angle around the centre; o = how see-through it is (fades in far away, fades out as it passes us)
        const z = -500 - i * GAP + trip, a = i * 2.4, o = z > 200 ? Math.max(0, 1 - (z - 200) / 130) : Math.max(0, Math.min(1, (z + 1050) / 300))
        // hide cards that are invisible or already behind us
        el.style.visibility = o > .01 && z < 335 ? 'visible' : 'hidden'; el.style.opacity = o
        // place it in 3D around the centre (closer to the centre on small screens), slightly turned
        el.style.transform = `translate(-50%,-50%) translate3d(${Math.cos(a) * Math.min(innerWidth * (innerWidth < 860 ? .12 : .29), 470)}px, ${Math.sin(a) * innerHeight * .2}px, ${z}px) rotateY(${-Math.cos(a) * 16}deg) rotateX(${Math.sin(a) * 10}deg)`
      })
      // b = blend between the two headlines (switches after 55% of the scroll); x = "Good jobs move fast", y = "Catch yours"
      const b = Math.max(0, Math.min(1, (p - .55) * 8)), [x, y] = txt.current
      // fade/scale the first headline out and the second one in
      x.style.opacity = 1 - b; x.style.transform = `translate(-50%,-50%) scale(${1 + p * .15})`; y.style.opacity = b; y.style.transform = `translate(-50%,-50%) scale(${.8 + b * .2 + (p - .6) * .2})`
    }
    // m(): tilt the whole 3D space a little toward the mouse
    const m = e => { box.current.style.setProperty('--mx', (e.clientX / innerWidth - .5) * 9 + 'deg'); box.current.style.setProperty('--my', (.5 - e.clientY / innerHeight) * 7 + 'deg') }
    // place once, then update on scroll, resize and mouse move (passive = doesn't slow down scrolling)
    f(); addEventListener('scroll', f, { passive: true }); addEventListener('resize', f); const s = sec.current; s.addEventListener('pointermove', m)
    // clean-up
    return () => { removeEventListener('scroll', f); removeEventListener('resize', f); s.removeEventListener('pointermove', m) }
  }, [jobs])
  // with reduced motion, this section isn't shown at all
  if (calm()) return null
  // the section: two headlines, and one button per job (click to open); aria-hidden = screen readers skip it because it's just decoration
  return <section className="flight" ref={sec} id="flight"><div className="flight-in">
    <h2 ref={el => { txt.current[0] = el }}>Good jobs<br />move fast.</h2><h2 className="gold" ref={el => { txt.current[1] = el }}>Catch<br />yours.</h2>
    <div className="flight-s" ref={box} aria-hidden="true">{jobs.map((j, i) => <button key={j.id} tabIndex={-1} ref={el => { els.current[i] = el }} className="fly" onClick={() => onOpen(j)}><JobFace j={j} /></button>)}</div>
  </div></section>
}
