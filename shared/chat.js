// Chat rules, shared by the React app and the Node server so both agree on who can talk to whom.

// Sample jobs from employers without an account have providerId 'x'; give each company its own chat id.
export const employerOf = job => job.providerId && job.providerId !== 'x' ? job.providerId : 'co:' + job.company

// Who you can chat with. Seekers: employers of jobs they applied to. Employers: people who applied to their jobs.
// Anyone you already have messages with stays in the list.
export function contactsOf({ me, apps, jobs, msgs, users = [] }) {
  const m = new Map(), add = (id, name, sub, extra) => { if (id && id !== me.id && !m.has(id)) m.set(id, { id, name, sub, ...extra }) }
  if (me.role === 'seeker') apps.filter(a => a.seekerId === me.id).forEach(a => { const j = jobs.find(x => x.id === a.jobId); if (j) add(employerOf(j), j.company, j.title, { jobId: j.id }) })
  else { const mine = new Map(jobs.filter(j => j.providerId === me.id).map(j => [j.id, j])); apps.filter(a => mine.has(a.jobId)).forEach(a => add(a.seekerId, a.name, mine.get(a.jobId).title, { jobId: a.jobId, email: a.email, loc: a.loc })) }
  msgs.forEach(x => { if (x.from === me.id) add(x.to, x.toName, ''); else if (x.to === me.id) add(x.from, x.fromName, '') })
  for (const c of m.values()) { const u = users.find(u => u.id === c.id); if (u && !c.email) c.email = u.email }
  return m
}

export const tsOf = m => m.ts || new Date((m.date || '2026-01-01') + 'T10:00').getTime()

// unread = messages to me, newer than the last time I opened that chat
export const unreadOf = ({ me, msgs, seen }) => { const mine = seen?.[me.id] || {}; return msgs.filter(m => m.to === me.id && tsOf(m) > (mine[m.from] || 0)).reduce((a, m) => a.add(m.from), new Set()) }
