// FILE: client/src/chart.jsx
// PURPOSE: the "last 7 days" bar chart on the dashboard (e.g. how many jobs you viewed, saved and applied to each day).

// useState remembers which bar the mouse is over
import { useState } from 'react'

// Real activity for the last seven days, counted from what people actually did.
// dayKey(time): turns a time into a label for its day, e.g. "2026-11-2" (computers count months from 0, so 11 = December)
const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` }
// lastWeek(events, kinds): count the events per day for the last 7 days, per kind (view/save/apply)
export function lastWeek(events, kinds) {
  const today = new Date(), days = []
  // make 7 day slots, from 6 days ago up to today, each starting with 0 of every kind
  for (let i = 6; i >= 0; i--) { const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i); days.push({ key: dayKey(d), date: d, n: Object.fromEntries(kinds.map(k => [k.key, 0])) }) }
  // a quick look-up table: day label -> that day's counts
  const at = Object.fromEntries(days.map(d => [d.key, d]))
  // for each event, add 1 to its day and kind (if the day is in this week and the kind is one we show)
  events.forEach(e => { const d = at[dayKey(e.at)]; if (d && e.k in d.n) d.n[e.k]++ })
  // add a total per day
  return days.map(d => ({ ...d, total: Object.values(d.n).reduce((a, b) => a + b, 0) }))
}
// plural(1, kind) -> "1 view"; plural(3, kind) -> "3 views"
const plural = (n, k) => `${n} ${n === 1 ? k.one : k.many}`

// Activity: the chart itself. kinds = the types of action, each with its labels and colour; empty = text shown when nothing happened
export function Activity({ title, events, kinds, empty }) {
  // h = index of the hovered bar (null = none); days = the 7 counted days; sum = total for the week
  const [h, setH] = useState(null), days = lastWeek(events, kinds), sum = days.reduce((a, d) => a + d.total, 0)
  // the chart's top value: at least 4, otherwise the highest bar rounded up to an even number
  const top = Math.max(4, ...days.map(d => d.total)), scale = top <= 4 ? 4 : Math.ceil(top / 2) * 2
  // label under each bar: "Today" for the last one, else the short weekday ("Mon")
  const name = (d, i) => i === 6 ? 'Today' : d.date.toLocaleDateString('en-GB', { weekday: 'short' })
  // long date for the hover text: "Monday 30 Nov"
  const long = d => d.date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })
  // description of a day: "2 views, 1 save" or "Nothing"
  const say = d => d.total ? kinds.filter(k => d.n[k.key]).map(k => plural(d.n[k.key], k)).join(', ') : 'Nothing'
  // the hovered day, if any
  const cur = h === null ? null : days[h]
  // The chart: a heading showing either the hovered day's details or the week's total (also read aloud by screen readers),
  // two scale numbers on the side, then one button per day. Each button holds a stack of coloured bars (one per kind,
  // height = count / scale), the total above it, or a flat line when nothing happened. Hovering or using the keyboard
  // selects a day. If the whole week is empty, the `empty` message shows. With more than one kind, a colour legend follows.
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
