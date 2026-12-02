// FILE: shared/chat.js
// PURPOSE: the chat rules.
// Chat rules, shared by the React app and the Node server so both agree on who can talk to whom.

// Sample jobs from employers without an account have providerId 'x'; give each company its own chat id.
// employerOf(job): the chat id of a job's employer: their user id, or "co:Company Name" for sample companies
export const employerOf = job => job.providerId && job.providerId !== 'x' ? job.providerId : 'co:' + job.company

// Who you can chat with. Seekers: employers of jobs they applied to. Employers: people who applied to their jobs.
// Anyone you already have messages with stays in the list.
// Gives back a Map (a list of pairs): chat id -> { id, name, sub (job title), other details }
export function contactsOf({ me, apps, jobs, msgs, users = [] }) {
  // m = the contacts found so far; add() puts one in, skipping empty ids, myself, and anyone already added
  const m = new Map(), add = (id, name, sub, extra) => { if (id && id !== me.id && !m.has(id)) m.set(id, { id, name, sub, ...extra }) }
  // job seeker: for each of MY applications, find the job and add its employer (with the company name and job title)
  if (me.role === 'seeker') apps.filter(a => a.seekerId === me.id).forEach(a => { const j = jobs.find(x => x.id === a.jobId); if (j) add(employerOf(j), j.company, j.title, { jobId: j.id }) })
  // employer: mine = my jobs by id; for each application to one of my jobs, add the applicant (name, job title, email, location)
  else { const mine = new Map(jobs.filter(j => j.providerId === me.id).map(j => [j.id, j])); apps.filter(a => mine.has(a.jobId)).forEach(a => add(a.seekerId, a.name, mine.get(a.jobId).title, { jobId: a.jobId, email: a.email, loc: a.loc })) }
  // also add everyone I already have messages with (the person on the other side of each message)
  msgs.forEach(x => { if (x.from === me.id) add(x.to, x.toName, ''); else if (x.to === me.id) add(x.from, x.fromName, '') })
  // fill in missing emails from the users list when we have them
  for (const c of m.values()) { const u = users.find(u => u.id === c.id); if (u && !c.email) c.email = u.email }
  return m
}

// tsOf(m): a message's time in milliseconds; older messages without a time use their date at 10:00
export const tsOf = m => m.ts || new Date((m.date || '2026-01-01') + 'T10:00').getTime()

// unread = messages to me, newer than the last time I opened that chat
// gives back a Set (a list with no repeats) of the people who sent me unread messages (for the unread dots)
export const unreadOf = ({ me, msgs, seen }) => { const mine = seen?.[me.id] || {}; return msgs.filter(m => m.to === me.id && tsOf(m) > (mine[m.from] || 0)).reduce((a, m) => a.add(m.from), new Set()) }
