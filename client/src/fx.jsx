import { useEffect, useRef } from 'react'
import { calm, Avatar } from './ui'

// Draggable 3D ring of cards. Spins slowly, keeps its momentum, click the front card to open it.
export function Ring({ items, render, onOpen, label }) {
  const stage = useRef(null), els = useRef([]), open = useRef(onOpen)
  open.current = onOpen
  const api = useRef({})
  useEffect(() => {
    const n = items.length, step = 360 / n
    let a = 0, v = 0, drag = null, raf, last = performance.now(), goal = null, hover = false
    const paint = () => {
      const w = els.current[0]?.offsetWidth || 220, r = Math.max(w * .95, w / 2 / Math.tan(Math.PI / n) + 22)
      els.current.forEach((el, i) => {
        if (!el) return
        const t = a + i * step, c = Math.cos(t * Math.PI / 180)
        el.style.transform = `translate(-50%,-50%) translateZ(${-r}px) rotateY(${t}deg) translateZ(${r}px)`
        el.style.opacity = Math.max(0, Math.min(1, c * 3)); el.style.filter = `brightness(${.35 + .65 * Math.max(0, c) ** 2})`; el.style.zIndex = Math.round(c * 100) + 100
        el.style.pointerEvents = c > .45 ? 'auto' : 'none'
        el.tabIndex = c > .9 ? 0 : -1
      })
    }
    const tick = now => {
      const dt = Math.max(0, Math.min(.05, (now - last) / 1000)); last = now
      if (goal !== null) { a += (goal - a) * Math.min(1, dt * 7); if (Math.abs(goal - a) < .1) { a = goal; goal = null } }
      else if (!drag) { a += v * dt; v *= Math.exp(-dt * 2.2); if (!hover) a -= dt * 9 }
      paint(); raf = requestAnimationFrame(tick)
    }
    const el = stage.current
    const down = e => { drag = { x: e.clientX, m: 0, t: performance.now(), id: e.pointerId }; goal = null; v = 0 }
    const move = e => {
      if (!drag) return
      const dx = e.clientX - drag.x, now = performance.now(); drag.x = e.clientX; drag.m += Math.abs(dx)
      if (drag.m > 6 && !el.hasPointerCapture(drag.id)) el.setPointerCapture(drag.id)
      a += dx * .35; v = dx * .35 / Math.max(.008, (now - drag.t) / 1000); drag.t = now; if (calm()) paint()
    }
    const up = () => { if (drag) api.current.moved = drag.m > 6; drag = null }
    const en = () => { hover = true }, lv = () => { hover = false }
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerenter', en); el.addEventListener('pointerleave', lv)
    api.current.to = i => { let g = -i * step; while (g - a > 180) g -= 360; while (g - a < -180) g += 360; goal = g; if (calm()) { a = g; goal = null; paint() } }
    api.current.front = i => Math.cos((a + i * step) * Math.PI / 180) > .9
    api.current.turn = d => api.current.to(Math.round(-a / step) + d)
    paint(); if (!calm()) raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['pointerenter', en], ['pointerleave', lv]].forEach(([k, f]) => el.removeEventListener(k, f)) }
  }, [items.length])
  return <div className="ring3" ref={stage} role="group" aria-label={label} onKeyDown={e => { if (e.key === 'ArrowRight') api.current.turn(1); if (e.key === 'ArrowLeft') api.current.turn(-1) }}>
    {items.map((x, i) => <button type="button" key={x.id} ref={el => { els.current[i] = el }} className="ring3-c" onClick={() => { if (api.current.moved) { api.current.moved = false; return } api.current.front(i) ? open.current?.(x) : api.current.to(i) }}>{render(x)}</button>)}
  </div>
}

export const JobFace = ({ j }) => <><span className="swipe-top"><Avatar name={j.company} size={44} /><span className="tag">{j.type}</span></span><strong>{j.title}</strong><small>{j.company}</small><em>{j.salary}</em></>

// Gold and platinum confetti for the moments that matter.
export function party() {
  if (calm()) return
  const c = document.createElement('canvas'); c.className = 'party'; c.width = innerWidth; c.height = innerHeight
  ;(document.querySelector('dialog[open]') || document.body).append(c)
  const g = c.getContext('2d'), cols = ['#ffc000', '#e8ecf4', '#7ba2ff', '#ff6b00'], p = Array.from({ length: 150 }, () => { const a = -Math.PI / 2 + (Math.random() - .5) * 1.9, s = 500 + Math.random() * 900; return { x: innerWidth / 2, y: innerHeight * .72, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: Math.random() * 6, w: 5 + Math.random() * 7, k: 3 + Math.random() * 9, c: cols[Math.random() * 4 | 0] } })
  let t0 = performance.now(), last = t0
  const f = now => {
    const dt = Math.max(0, Math.min(.04, (now - last) / 1000)); last = now; g.clearRect(0, 0, c.width, c.height)
    const life = 1 - (now - t0) / 2600; if (life <= 0) return c.remove()
    p.forEach(o => { o.vy += 1300 * dt; o.vx *= 1 - dt * 1.1; o.x += o.vx * dt; o.y += o.vy * dt; o.r += o.k * dt; g.save(); g.globalAlpha = Math.min(1, life * 2.5); g.translate(o.x, o.y); g.rotate(o.r); g.scale(1, Math.cos(o.r * 1.6)); g.fillStyle = o.c; g.fillRect(-o.w / 2, -o.w / 3, o.w, o.w * .66); g.restore() })
    requestAnimationFrame(f)
  }
  requestAnimationFrame(f); setTimeout(() => c.remove(), 4000)
}

// Scroll flight: roles rush past the camera.
export function Flight({ jobs, onOpen }) {
  const sec = useRef(null), els = useRef([]), txt = useRef([]), box = useRef(null)
  useEffect(() => {
    if (calm()) return
    const GAP = 400, n = jobs.length
    const f = () => {
      const s = sec.current, p = Math.max(0, Math.min(1, (scrollY - s.offsetTop) / (s.offsetHeight - innerHeight)))
      const trip = p * (n * GAP + 450)
      els.current.forEach((el, i) => {
        if (!el) return
        const z = -500 - i * GAP + trip, a = i * 2.4, o = z > 200 ? Math.max(0, 1 - (z - 200) / 130) : Math.max(0, Math.min(1, (z + 1050) / 300))
        el.style.visibility = o > .01 && z < 335 ? 'visible' : 'hidden'; el.style.opacity = o
        el.style.transform = `translate(-50%,-50%) translate3d(${Math.cos(a) * Math.min(innerWidth * (innerWidth < 860 ? .12 : .29), 470)}px, ${Math.sin(a) * innerHeight * .2}px, ${z}px) rotateY(${-Math.cos(a) * 16}deg) rotateX(${Math.sin(a) * 10}deg)`
      })
      const b = Math.max(0, Math.min(1, (p - .55) * 8)), [x, y] = txt.current
      x.style.opacity = 1 - b; x.style.transform = `translate(-50%,-50%) scale(${1 + p * .15})`; y.style.opacity = b; y.style.transform = `translate(-50%,-50%) scale(${.8 + b * .2 + (p - .6) * .2})`
    }
    const m = e => { box.current.style.setProperty('--mx', (e.clientX / innerWidth - .5) * 9 + 'deg'); box.current.style.setProperty('--my', (.5 - e.clientY / innerHeight) * 7 + 'deg') }
    f(); addEventListener('scroll', f, { passive: true }); addEventListener('resize', f); const s = sec.current; s.addEventListener('pointermove', m)
    return () => { removeEventListener('scroll', f); removeEventListener('resize', f); s.removeEventListener('pointermove', m) }
  }, [jobs])
  if (calm()) return null
  return <section className="flight" ref={sec} id="flight"><div className="flight-in">
    <h2 ref={el => { txt.current[0] = el }}>Good jobs<br />move fast.</h2><h2 className="gold" ref={el => { txt.current[1] = el }}>Catch<br />yours.</h2>
    <div className="flight-s" ref={box} aria-hidden="true">{jobs.map((j, i) => <button key={j.id} tabIndex={-1} ref={el => { els.current[i] = el }} className="fly" onClick={() => onOpen(j)}><JobFace j={j} /></button>)}</div>
  </div></section>
}
