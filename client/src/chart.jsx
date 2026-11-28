import { useState } from 'react'

// Real activity for the last seven days, counted from what people actually did.
const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` }
export function lastWeek(events, kinds) {
  const today = new Date(), days = []
  for (let i = 6; i >= 0; i--) { const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i); days.push({ key: dayKey(d), date: d, n: Object.fromEntries(kinds.map(k => [k.key, 0])) }) }
  const at = Object.fromEntries(days.map(d => [d.key, d]))
  events.forEach(e => { const d = at[dayKey(e.at)]; if (d && e.k in d.n) d.n[e.k]++ })
  return days.map(d => ({ ...d, total: Object.values(d.n).reduce((a, b) => a + b, 0) }))
}
const plural = (n, k) => `${n} ${n === 1 ? k.one : k.many}`

export function Activity({ title, events, kinds, empty }) {
  const [h, setH] = useState(null), days = lastWeek(events, kinds), sum = days.reduce((a, d) => a + d.total, 0)
  const top = Math.max(4, ...days.map(d => d.total)), scale = top <= 4 ? 4 : Math.ceil(top / 2) * 2
  const name = (d, i) => i === 6 ? 'Today' : d.date.toLocaleDateString('en-GB', { weekday: 'short' })
  const long = d => d.date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })
  const say = d => d.total ? kinds.filter(k => d.n[k.key]).map(k => plural(d.n[k.key], k)).join(', ') : 'Nothing'
  const cur = h === null ? null : days[h]
  return <section className="panel chart">
    <div className="chart-h"><h2>{title}</h2><span className="mut" aria-live="polite">{cur ? `${long(cur)}: ${say(cur)}` : `Last 7 days, ${sum} in total`}</span></div>
    <div className="plot">
      <span className="tick t1" aria-hidden="true">{scale}</span><span className="tick t2" aria-hidden="true">{scale / 2}</span>
      <div className="bars" onPointerLeave={() => setH(null)}>{days.map((d, i) => <button key={d.key} className={(h === i ? 'on' : '') + (i === 6 ? ' today' : '')} onPointerEnter={() => setH(i)} onFocus={() => setH(i)} onBlur={() => setH(null)} aria-label={`${long(d)}: ${say(d)}`}>
        <span className="stack">{d.total > 0 && <b className="val" style={{ bottom: `calc(${d.total / scale * 100}% + 4px)` }}>{d.total}</b>}{kinds.map(k => d.n[k.key] > 0 && <i key={k.key} style={{ height: d.n[k.key] / scale * 100 + '%', background: k.color }} />)}{!d.total && <i className="zero" />}</span>
        <small>{name(d, i)}</small></button>)}</div>
      {!sum && <p className="chart-empty">{empty}</p>}
    </div>
    {kinds.length > 1 && <ul className="legend">{kinds.map(k => <li key={k.key}><i style={{ background: k.color }} />{k.many[0].toUpperCase() + k.many.slice(1)}</li>)}</ul>}
  </section>
}
