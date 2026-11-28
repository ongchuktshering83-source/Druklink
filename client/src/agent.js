import { LOCATIONS, CATEGORIES, TYPES, STAGES, dzOf } from './data.js'

// The brain of Charo. Pure logic: turn(state, text, ctx) returns what to say and what to do.
// It understands commands and collects details itself, so it needs no AI service and no API key.

const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()
const cap = s => s.charAt(0).toUpperCase() + s.slice(1)
const title = s => s.trim().replace(/\s+/g, ' ').split(' ').map(w => /^(ui|ux|it|hr|qa|seo|cs)$/i.test(w) ? w.toUpperCase() : w.length > 2 || /^[a-z]$/i.test(w) === false ? cap(w) : w).join(' ').replace(/ (And|Of|For|In|At|The) /g, m => m.toLowerCase())
export const pretty = d => { const t = new Date(d + 'T00:00'); return isNaN(t) ? d : t.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) }
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const lev = (a, b) => { const m = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let p = m[0]; m[0] = i; for (let j = 1; j <= b.length; j++) { const t = m[j]; m[j] = Math.min(m[j] + 1, m[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t } } return m[b.length] }

// ---------- reading details out of a sentence ----------
export function findLocation(t) {
  const s = ' ' + norm(t).replace(/[^a-z ]/g, ' ') + ' '
  const hit = [...LOCATIONS].sort((a, b) => b.length - a.length).find(l => s.includes(' ' + norm(l) + ' '))
  if (hit) return hit
  if (/ wangdue? /.test(s)) return 'Wangdue Phodrang'
  if (/ (from home|work from home|anywhere|online) /.test(s)) return 'Remote'
  for (const w of s.split(' ')) if (w.length > 4) { const l = LOCATIONS.find(l => !l.includes(' ') && l !== 'Remote' && l[0].toLowerCase() === w[0] && lev(norm(l), w) <= (w.length > 6 ? 2 : 1)); if (l) return l }
  return null
}
export function findType(t) { const s = norm(t); return /full[ -]?time|permanent/.test(s) ? 'Full-time' : /part[ -]?time|intern/.test(s) ? 'Part-time' : /freelanc|gig/.test(s) ? 'Freelance' : /contract|temporary/.test(s) ? 'Contract' : /\bremote\b/.test(s) ? 'Remote' : null }
const CATW = { Design: /design|ui\b|ux\b|graphic|illustrat|fashion|architect/, Engineering: /engineer|develop|programm|software|coding|coder|technician|electric|mechanic|\bit\b|web\b|\bapp\b|data scien|construction|plumber/, Tourism: /touris|tour\b|trek|guide|hotel|travel|homestay|chef|cook|waiter|host|driver|hospitality/, Finance: /financ|account|bank|cashier|sales|market|logistic|data entry|admin|shop|retail|business/, Agriculture: /agri|farm|crop|dairy|garden|livestock|horticult/, Education: /educat|teach|tutor|school|train|lectur/, Health: /health|nurse|doctor|clinic|medic|pharma|care\b/, Media: /media|writ|photo|video|content|journal|edit|social|music/ }
export function findCategory(t) { const s = norm(t); return CATEGORIES.find(c => new RegExp('\\b' + c.toLowerCase() + '\\b').test(s)) || CATEGORIES.find(c => CATW[c].test(s)) || null }
const num = (a, k) => { const n = parseFloat(a.replace(/,/g, '')); return k || n < 500 ? n * 1000 : n }
const WORDN = { ten: 10, fifteen: 15, twenty: 20, 'twenty five': 25, thirty: 30, 'thirty five': 35, forty: 40, fourty: 40, 'forty five': 45, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }
export function findPay(t, loose) {
  let s = norm(t); for (const w of Object.keys(WORDN).sort((a, b) => b.length - a.length)) s = s.replace(new RegExp('\\b' + w + '( thousand)?\\b', 'g'), WORDN[w] + 'k')
  const m = s.match(/([\d][\d,.]*)\s*(k|thousand)?\s*(?:-|–|to|and)\s*(?:nu\.?\s*)?([\d][\d,.]*)\s*(k|thousand)?/)
  const show = n => n % 1000 ? n.toLocaleString('en-IN') : n / 1000 + 'k'
  const pay = loose || /\bnu\b|nu\.|ngultrum|salary|pay\b|paying|\dk\b|thousand|per month|a month|monthly/.test(s)
  if (m && (pay || m[2] || m[4])) { const b = num(m[3], m[4]), a = num(m[1], m[2] || m[4]); if (a >= 500 && b >= a) return `Nu ${a % 1000 || b % 1000 ? show(a) + '–' + show(b) : a / 1000 + '–' + show(b)}` }
  const o = s.match(/(?:nu\.?\s*)?([\d][\d,.]*)\s*(k|thousand)?/)
  if (o && pay) { const n = num(o[1], o[2]); if (n >= 500) return 'Nu ' + show(n) }
  if (loose && /negotiab|discuss|flexible/.test(s)) return 'Negotiable'
  return null
}
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], DAY = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
export function findDate(t, now = new Date()) {
  const s = norm(t), d = new Date(now.getFullYear(), now.getMonth(), now.getDate()), add = n => { d.setDate(d.getDate() + n); return iso(d) }
  let m = s.match(/(20\d\d)-(\d\d?)-(\d\d?)/); if (m) return iso(new Date(+m[1], m[2] - 1, +m[3]))
  if (/day after tomorrow/.test(s)) return add(2); if (/tomorrow/.test(s)) return add(1); if (/\btoday\b/.test(s)) return iso(d)
  const W = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 }
  m = s.match(/(?:in |within |after )?(\d+|a|an|one|two|three|four|five|six) (day|week|month)s?/); if (m && /in |within|after|week|month|day/.test(s)) { const n = +m[1] || W[m[1]]; if (m[2] === 'month') { d.setMonth(d.getMonth() + n); return iso(d) } return add(n * (m[2] === 'week' ? 7 : 1)) }
  if (/end of (the |this )?month/.test(s)) return iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)); if (/next month/.test(s)) { d.setMonth(d.getMonth() + 1); return iso(d) } if (/next week/.test(s)) return add(7)
  const a = s.match(/(\d{1,2})(?:st|nd|rd|th)?(?: of)? (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:,? (20\d\d))?/), b = s.match(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\d{1,2})(?:st|nd|rd|th)?(?:,? (20\d\d))?/)
  if (a || b) { const dd = +(a ? a[1] : b[2]), mm = MON.indexOf(a ? a[2] : b[1]), yy = (a || b)[3]; if (dd < 1 || dd > 31) return null; let x = new Date(yy ? +yy : d.getFullYear(), mm, dd); if (x.getMonth() !== mm) return null; if (!yy && x < d) x = new Date(d.getFullYear() + 1, mm, dd); return iso(x) }
  m = s.match(/(\d{1,2})[/.](\d{1,2})(?:[/.](20\d\d))?/); if (m && +m[2] >= 1 && +m[2] <= 12) { let x = new Date(m[3] ? +m[3] : d.getFullYear(), m[2] - 1, +m[1]); if (!m[3] && x < d) x.setFullYear(x.getFullYear() + 1); return iso(x) }
  const w = DAY.findIndex(x => s.includes(x)); if (w >= 0) return add(((w - d.getDay() + 7) % 7) || 7)
  return null
}
const STOP = new Set('a an the for to of in at on job jobs role roles position apply applying application please i want would like me my can you as that this one first with and from is save open show details about tell'.split(' '))
const toks = s => norm(s).replace(/[^a-z0-9& ]/g, ' ').split(' ').filter(w => w && !STOP.has(w))
export function findJobs(t, jobs) {
  const q = toks(t); if (!q.length) return []
  const like = (a, b) => a === b || (a.length > 3 && b.length > 3 && (a.startsWith(b) || b.startsWith(a))) || (a.length > 5 && lev(a, b) <= 1)
  return jobs.map(j => { const T = toks(j.title), C = toks(j.company); return { j, s: T.filter(w => q.some(x => like(x, w))).length * 3 / Math.sqrt(T.length) + C.filter(w => q.some(x => like(x, w))).length * 2 / Math.sqrt(C.length) } }).filter(x => x.s > 1).sort((a, b) => b.s - a.s).map(x => x.j)
}

// ---------- knowledge ----------
const FAQ = [
  [/(what is|what's|about|tell me about|explain|describe).*(druk ?link|this (site|web|website|app|platform))|who are you for|what does (druk ?link|this)/, () => "DrukLink is a job and freelance portal for Bhutan. Job seekers, students and freelancers find work across all twenty dzongkhags, and employers post roles and hire. Every post shows the task, the monthly pay in Ngultrum and a clear deadline."],
  [/(who|whom).*(for|use)|target|purpose|why (druk ?link|should i)|mission|goal/, () => "It's for students, job seekers and freelancers looking for work close to home, and for businesses that need good people quickly. The goal is simple, fair and local hiring across Bhutan."],
  [/who (made|built|created|are you)|your name|are you (a )?(human|real|robot|bot|ai)/, () => "I'm Charo, the DrukLink assistant. I'm a program, not a person. I can answer questions about DrukLink and do tasks for you, like posting a job or applying for one."],
  [/(is|it).*(free)|how much.*(cost|charge)|price|pricing|fee\b|fees|subscription/, () => "It's free for job seekers. Employers get two free job posts a month, with unlimited applicant management."],
  [/how.*(apply|application work)/, () => "Open any role and choose Apply now, add a short note and send. Or tell me the role, like “apply for UI Designer”, and I'll ask for what's needed and send it for you.", ['Show me jobs']],
  [/how.*(post|publish|hire|recruit)/, () => "Employers post in three steps: basics, details, then review. Or just say “post a job” and I'll ask you a few questions and publish it.", ['Post a job']],
  [/how.*(sign ?up|register|create.*account|join)/, () => "Choose Sign up, pick “I'm looking for work” or “I'm hiring”, then enter your name, email and a password. Any Gmail works.", ['Sign up as job seeker', 'Sign up to hire']],
  [/how.*(log ?in|sign ?in)|can'?t log ?in|login (problem|issue)/, () => "Choose Log in, then pick the same account type you signed up with. Job seeker accounts only work under “I'm looking for work”, and hiring accounts only under “I'm hiring”.", ['Log in']],
  [/forg[oe]t.*password|reset.*password|password/, () => "Passwords are stored securely (hashed) on the DrukLink server, so nobody can read them, me included. Password reset by email isn't set up yet; contact support if you're locked out. Please don't share passwords with me."],
  [/(discover|swipe)/, () => "Discover shows one job card at a time. Drag right to save it, or left to skip.", ['Open Discover']],
  [/(shortlist|stages?|status(es)?).*(work|mean)|what.*(shortlisted|stages)/, () => "Applications move through New, Shortlisted, Interview, then Accepted or Rejected. Employers drag cards between stages, and the applicant is notified each time."],
  [/(privacy|my data|who can see|safe|secure)/, () => "Your profile is shared only with employers you apply to, and only they can message you. Your password is stored hashed on the server."],
  [/(contact|support|phone|email us|help ?line|call)/, () => "You can reach the team at support@druklink.bt or +975 2 000 000, Monday to Friday, 9am to 5pm Bhutan time."],
  [/(resume|résumé|\bcv\b)/, () => "Add your résumé under Profile, as a PDF or Word file up to 5 MB. It's attached to your applications automatically.", ['Open profile']],
  [/(profile).*(complete|strength|improve|better)/, () => "Add a headline, at least three skills, a short introduction and a résumé. You can tell me, for example “add skill photography”.", ['Open profile']],
  [/(dzongkhag|district|where).*(cover|available|many|all|list)|which (dzongkhag|district|places)/, c => { const n = {}; c.live.forEach(j => { const d = dzOf(j.location); if (d === 'Remote') return; n[d] = (n[d] || 0) + 1 }); const top = Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} with ${v}`).join(', '); return `DrukLink covers all twenty dzongkhags, plus remote work. Right now the most open roles are in ${top}.` }],
  [/how many (jobs|roles|openings)/, c => `There are ${c.live.length} open roles right now.`, ['Show me jobs']],
  [/(which|what).*(field|categor|type)s?.*(job|work|there|have)?/, () => `Fields include ${CATEGORIES.slice(0, -1).join(', ')} and ${CATEGORIES.at(-1)}. Roles can be ${TYPES.map(x => x.toLowerCase()).join(', ')}.`],
]
const faq = (s, c) => { const f = FAQ.find(([r]) => r.test(s)); return f && { say: f[1](c), chips: f[2] || [] } }
const isQ = s => /\?$/.test(s) || /^(what|how|why|who|whom|where|when|which|is it|does|do you|can i|are you)\b/.test(s)

// ---------- tasks that collect information ----------
const SKIP = /^(skip|no|none|nothing|nope|no thanks|not now|leave it|next)$/
const YES = /^(yes|yeah|yep|yup|sure|ok|okay|confirm|correct|right|do it|go ahead|post it|send it|submit|publish|please do|looks good|that's right|perfect|done|apply|delete it|log out|save it)\b/
const NO = /^(no|nope|nah|don't|do not|not yet)\b/
const SLOTS = {
  post: [
    ['title', 'What role are you hiring for?', (t, _, d) => { const x = t.replace(/^(i'?m |we'?re |i am |we are )?(looking for|hiring|need(ing)?|i need|we need|want|it'?s|the role is|a job for|for)\s+/i, '').replace(/^(an?|the)\s+/i, '').replace(/[.!?]+$/, ''); if (x.length < 2 || x.length > 60) return null; if (!d.category) { const c = findCategory(x); if (c) d.category = c } return title(x) }, 'Tell me the job title, for example “Web Developer”.'],
    ['type', 'Is it full-time, part-time, remote, freelance or contract?', t => findType(t), 'Choose full-time, part-time, remote, freelance or contract.', TYPES],
    ['category', 'Which field does it belong to?', t => findCategory(t), 'Choose one of the fields below.', CATEGORIES],
    ['location', 'Which dzongkhag or town is it in? You can also say remote.', t => findLocation(t), 'I need a dzongkhag, a town like Phuentsholing, or remote.', ['Thimphu', 'Paro', 'Phuentsholing', 'Remote']],
    ['salary', 'What is the monthly pay in Ngultrum?', t => findPay(t, true), 'Say an amount or range, for example “30 to 45 thousand”.', ['20–30k', '30–45k', '45–60k', 'Negotiable']],
    ['description', 'Describe the work in a sentence or two.', t => t.trim().length < 8 ? null : cap(t.trim()), 'A little more detail, please. What will they do each week?'],
    ['requirements', 'Any requirements? List them, or say skip.', t => SKIP.test(norm(t)) ? [] : t.split(/,|;|\n| and /).map(x => cap(x.trim())).filter(x => x.length > 1), '', ['Skip']],
    ['applyBy', 'What is the last date to apply?', (t, c) => { const x = findDate(t); return x && x >= iso(new Date()) ? x : null }, 'Give me a date from today onwards, like “20 December” or “in two weeks”.', ['In 2 weeks', 'In 1 month', 'End of month']],
  ],
  apply: [
    ['job', 'Which job would you like to apply for?', (t, c) => { const l = findJobs(t, c.open); return l.length ? l[0].id : null }, "I couldn't find that role. Say its title, or pick one below."],
    ['headline', 'What do you do? For example “Web developer, 2 years experience”.', t => t.trim().length < 3 ? null : cap(t.trim().replace(/^(i'?m|i am) (an? )?/i, '').replace(/[.!]+$/, '')), 'A short line about your work or studies is enough.'],
    ['skills', 'Which skills should I list? Separate them with commas.', t => { const x = t.replace(/^(my skills are|i know|i can do|i have|i can)\s+/i, '').split(/,|;| and /).map(x => cap(x.trim().replace(/[.!]+$/, ''))).filter(x => x.length > 1 && x.length < 30).slice(0, 8); return x.length ? x : null }, 'Tell me at least one skill.'],
    ['note', "Why are you a good fit? I'll send this as your cover note. Say “write it for me” if you'd like a draft.", (t, c, d) => { const s = norm(t); if (SKIP.test(s)) return ''; if (/write (it|one)|draft|for me|you write/.test(s)) { const j = c.jobs.find(x => x.id === d.job), h = d.headline || c.me.headline, k = d.skills || c.me.skills; return `Hello ${j.company}, I'm ${c.me.name}${h ? ', ' + h : ''}. I'd like to join you as ${j.title}.${k.length ? ` My skills include ${k.slice(0, 4).join(', ')}.` : ''} I'm based in ${c.me.location} and ready to start.` } return t.trim().length < 5 ? null : cap(t.trim()).slice(0, 400) }, 'One or two sentences is enough, or say “write it for me”.', ['Write it for me', 'Skip']],
  ],
  message: [
    ['to', 'Who should I message?', (t, c) => person(t, c)?.id || null, "I can't find that person among your applicants or conversations."],
    ['body', 'What should the message say?', t => t.trim().length < 2 ? null : cap(t.trim()), 'What should I write?'],
  ],
}
const LABEL = { title: 'Role', type: 'Type', category: 'Field', location: 'Location', salary: 'Pay', description: 'Description', requirements: 'Requirements', applyBy: 'Apply by', job: 'Job', headline: 'Headline', skills: 'Skills', note: 'Cover note', to: 'To', body: 'Message' }
const FIELDW = { title: /title|role|job name/, type: /\btype\b|full|part/, category: /categor|field/, location: /location|place|dzongkhag|where/, salary: /salary|pay|wage|amount/, description: /descri/, requirements: /require/, applyBy: /date|deadline|apply by|last day/, headline: /headline/, skills: /skill/, note: /note|letter|message/, job: /\bjob\b/, to: /\bto\b|person|who/, body: /message|text|body/ }
function people(c) { const m = new Map(); c.msgs.forEach(x => { if (x.from === c.me.id) m.set(x.to, x.toName); if (x.to === c.me.id) m.set(x.from, x.fromName) }); if (c.me.role === 'provider') c.mineApps.forEach(a => m.set(a.seekerId, a.name)); return [...m].map(([id, name]) => ({ id, name })) }
function person(t, c) { const q = norm(t).split(/[^a-z]+/); return people(c).find(p => q.some(w => w.length > 2 && norm(p.name).split(' ').some(n => n === w || (w.length > 3 && lev(n, w) <= 1)))) }
const show = (k, v, c) => k === 'job' ? (j => j ? `${j.title}, ${j.company}` : '')(c.jobs.find(x => x.id === v)) : k === 'to' ? people(c).find(p => p.id === v)?.name : k === 'applyBy' ? pretty(v) : Array.isArray(v) ? v.join(', ') || 'None' : v || 'None'
export const formOf = (task, c) => task && SLOTS[task.kind] ? { title: { post: 'New job post', apply: 'Application', message: 'Message' }[task.kind], rows: SLOTS[task.kind].filter(([k]) => !task.hide?.includes(k)).map(([k]) => ({ k, label: LABEL[k], value: k in task.data ? show(k, task.data[k], c) : '', now: task.ask === k })) } : null

function ask(task, c, lead = '') {
  const next = SLOTS[task.kind].find(([k]) => !(k in task.data) && !task.hide?.includes(k))
  if (next) { task.ask = next[0]; task.confirm = false; return { say: (lead ? lead + ' ' : '') + next[1], chips: next[0] === 'job' ? c.open.filter(j => !c.applied.has(j.id)).slice(0, 4).map(j => j.title) : next[0] === 'to' ? people(c).slice(0, 4).map(p => p.name) : next[4] || [] } }
  task.ask = null; task.confirm = true
  const d = task.data, j = c.jobs.find(x => x.id === d.job)
  const sum = task.kind === 'post' ? `Here it is: ${d.title}, ${d.type.toLowerCase()}, in ${d.location}, ${d.salary === 'Negotiable' ? 'pay negotiable' : d.salary.replace('–', ' to ') + ' a month'}, apply by ${pretty(d.applyBy)}. Shall I post it?` : task.kind === 'apply' ? `I'm ready to apply to ${j?.company} for ${j?.title}${c.me.resumeName ? ' with your résumé' : ''}. Shall I send it?` : `Send to ${show('to', d.to, c)}: “${d.body}”. Shall I send it?`
  return { say: (lead ? lead + ' ' : '') + sum, chips: [task.kind === 'post' ? 'Post it' : 'Send it', 'Change something', 'Cancel'] }
}
function startPost(st, c, s, raw) {
  const d = {}, m = raw.match(/(?:post|publish|create|add|hire|hiring|need|looking for|recruit)\s+(?:a |an |the |new |some )*(?:job|role|position|vacancy|post)?\s*(?:post)?\s*(?:for |as |called |of )?(?:a |an |the )*(.*)/i)
  let x = m ? m[1] : ''
  x = x.replace(/\b(in|at|based in|paying|with pay|salary|for nu|nu\b|from|apply by|deadline|by the|before|full[ -]?time|part[ -]?time|freelance|contract|remote|per month)\b[\s\S]*/i, '').replace(/\b(please|job|role|position|vacancy|now|someone|somebody|people|staff|for me|me)\b/gi, '').replace(/[^\w&/ +-]/g, '').trim()
  if (x.length > 2 && x.length < 45) d.title = title(x)
  const p = [['type', findType(s)], ['location', findLocation(s)], ['salary', findPay(s)], ['category', d.title ? findCategory(d.title) : null]]
  p.forEach(([k, v]) => { if (v) d[k] = v })
  const dt = /by |before |deadline|until/.test(s) ? findDate(s) : null; if (dt && dt >= iso(new Date())) d.applyBy = dt
  st.task = { kind: 'post', data: d, hide: [] }
  const blocked = gate(st, c, 'provider', 'post a job'); if (blocked) return blocked
  return ask(st.task, c, d.title ? `Great, a ${d.title}.` : "Let's post a job.")
}
function startApply(st, c, s) {
  const q = s.replace(/\b(apply|applying|application)\b/g, ''), hits = findJobs(q, c.open), j = hits[0]
  st.task = { kind: 'apply', data: {}, hide: [] }
  if (j) st.task.data.job = j.id
  else if (/(this|that|it|first)/.test(s) && st.last?.length) st.task.data.job = st.last[0]
  else if (/second/.test(s) && st.last?.[1]) st.task.data.job = st.last[1]
  const blocked = gate(st, c, 'seeker', 'apply for jobs'); if (blocked) return blocked
  return readyApply(st, c)
}
function readyApply(st, c) {
  const t = st.task, id = t.data.job
  if (id && c.applied.has(id)) { const j = c.jobs.find(x => x.id === id); st.task = null; return { say: `You've already applied for ${j.title}. I can show its status.`, chips: ['My applications', 'Show me jobs'] } }
  t.hide = [...(c.me.headline ? ['headline'] : []), ...(c.me.skills.length ? ['skills'] : [])]
  const j = c.jobs.find(x => x.id === id)
  return ask(t, c, j ? `${j.title} at ${j.company}, good choice.` : '')
}
function gate(st, c, role, what) {
  if (!c.me) { st.waiting = role; return { say: `To ${what} you need ${role === 'provider' ? 'a hiring' : 'a job seeker'} account. Log in or sign up, and I'll carry on right where we stopped.`, chips: role === 'provider' ? ['Log in to hire', 'Sign up to hire'] : ['Log in as job seeker', 'Sign up as job seeker'] } }
  if (c.me.role !== role) { st.waiting = role; return { say: `You're logged in with a ${c.me.role === 'seeker' ? 'job seeker' : 'hiring'} account, and only ${role === 'provider' ? 'hiring' : 'job seeker'} accounts can ${what}. Shall I log you out so you can switch?`, chips: ['Log out and switch', 'Cancel'] } }
  return null
}
export function resume(st, c) {
  if (!st.task || !st.waiting || !c.me || c.me.role !== st.waiting) return null
  st.waiting = null
  const r = st.task.kind === 'apply' ? readyApply(st, c) : ask(st.task, c)
  return { ...r, say: `You're in, ${c.me.role === 'seeker' ? c.me.name.split(' ')[0] : c.me.name}. Let's continue. ` + r.say }
}

function finish(st, c) {
  const { kind, data: d } = st.task; st.task = null
  if (kind === 'post') return { say: `Done. ${d.title} is live, and job seekers across Bhutan can see it now.`, chips: ['Show my jobs', 'Post another job'], fx: [{ do: 'post', job: { ...d, company: c.me.name, providerId: c.me.id } }, { do: 'go', path: '/app/manage' }, { do: 'party' }] }
  if (kind === 'apply') { const j = c.jobs.find(x => x.id === d.job), patch = {}; if (d.headline) patch.headline = d.headline; if (d.skills) patch.skills = d.skills; return { say: `Sent. Your application for ${j.title} is with ${j.company}. I'll show you where to track it.`, chips: ['Show me jobs', 'My applications'], fx: [...(Object.keys(patch).length ? [{ do: 'update', patch }] : []), { do: 'apply', job: j, me: { ...c.me, ...patch }, note: d.note || '' }, { do: 'go', path: '/app/applications' }, { do: 'party' }] } }
  const to = people(c).find(p => p.id === d.to); return { say: `Message sent to ${to.name}.`, chips: ['Open inbox'], fx: [{ do: 'message', m: { from: c.me.id, to: d.to, fromName: c.me.name, toName: to.name, subject: '', body: d.body } }] }
}

// ---------- one turn of conversation ----------
export const context = s => { const live = s.jobs.filter(j => j.status === 'Live'), mine = s.me?.role === 'provider' ? s.jobs.filter(j => j.providerId === s.me.id) : [], ids = new Set(mine.map(j => j.id)); return { ...s, live, open: live, mine, mineApps: s.apps.filter(a => ids.has(a.jobId)), myApps: s.me ? s.apps.filter(a => a.seekerId === s.me.id) : [], applied: new Set(s.me ? s.apps.filter(a => a.seekerId === s.me.id).map(a => a.jobId) : []) } }
export const starters = c => !c.me ? ['What is DrukLink?', 'Find jobs in Thimphu', 'Apply for a job', 'Post a job'] : c.me.role === 'seeker' ? ['Find jobs for me', 'Apply for a job', 'My applications', 'Add a skill'] : ['Post a job', 'Who applied?', 'Show my jobs', 'Message an applicant']
export const hello = c => c.me ? `Hi ${c.me.role === 'seeker' ? c.me.name.split(' ')[0] : c.me.name}, I'm Charo. ${c.me.role === 'seeker' ? 'I can find jobs, apply for you and update your profile.' : 'I can post jobs, sort applicants and send messages for you.'} What would you like to do?` : "Hi, I'm Charo, the DrukLink assistant. Ask me anything about DrukLink, or tell me what to do: find a job, apply, or post one."

export function turn(st, raw, c) {
  const text = raw.trim(), s = norm(text).replace(/[.!]+$/, ''), out = r => ({ chips: [], fx: [], ...r, form: formOf(st.task, c) })
  if (!s) return out({ say: "I didn't catch that. Could you say it again?" })
  if (/^(cancel|stop|never ?mind|forget it|quit|start over|exit)\b/.test(s)) { const had = st.task || st.ask; st.task = st.ask = st.waiting = null; return out({ say: had ? "Okay, I've cancelled that. What next?" : 'Okay. What would you like to do?', chips: starters(c) }) }

  // yes/no questions waiting for an answer
  if (st.ask) {
    const a = st.ask; st.ask = null
    if (a.kind === 'skill') { if (!SKIP.test(s)) return out(addSkills(text, c)); return out({ say: 'Okay, left as it is.', chips: starters(c) }) }
    if (YES.test(s)) return out(a.yes)
    if (NO.test(s)) return out({ say: 'Okay, I left it as it was.', chips: starters(c) })
  }
  if (/log ?out and switch/.test(s)) { const r = st.waiting || 'seeker'; return out({ say: `You're logged out. Log in with your ${r === 'provider' ? 'hiring' : 'job seeker'} account and I'll continue.`, chips: [], fx: [{ do: 'logout' }, { do: 'go', path: '/login/' + r }] }) }
  const acct = s.match(/^(?:please )?(log ?in|sign ?in|sign ?up|register|create (?:an |my )?account)\b(.*)/)
  if (acct && !/^how/.test(s)) { const up = !/log|sign ?in/.test(acct[1]), r = /hir|employ|provider|company/.test(acct[2]) ? 'provider' : st.waiting || 'seeker'; if (c.me) return out({ say: `You're already logged in as ${c.me.name}.`, chips: ['Log out'] }); return out({ say: `Here's the ${up ? 'sign up' : 'log in'} page. Fill it in and I'll be right here.`, fx: [{ do: 'go', path: `/${up ? 'signup' : 'login'}/${r}` }] }) }

  // inside a task
  const t = st.task, held = t && st.waiting && (!c.me || c.me.role !== st.waiting)
  if (held && (YES.test(s) || NO.test(s))) return out(gate(st, c, st.waiting, t.kind === 'post' ? 'post a job' : 'apply for jobs'))
  if (t && !held) {
    st.waiting = null
    const ch = s.match(/^(?:change|edit|update|fix|correct|make)\s+(?:the |my )?(.*)/)
    if (/^(change something|edit|change)$/.test(s)) return out({ say: 'What should I change?', chips: SLOTS[t.kind].filter(([k]) => k in t.data).map(([k]) => 'Change ' + LABEL[k].toLowerCase()) })
    if (ch && (t.confirm || /^(change|edit|update)/.test(s))) {
      const sl = SLOTS[t.kind].find(([k]) => k in t.data && FIELDW[k].test(ch[1]))
      if (sl) { const v = ch[1].match(/\b(?:to|as)\s+(.+)$/), val = v && sl[2](text.slice(-v[1].length), c, t.data); delete t.data[sl[0]]; if (val != null && val !== '') { t.data[sl[0]] = val; return out(ask(t, c, 'Updated.')) } return out(ask(t, c)) }
    }
    if (/^(go )?back$/.test(s)) { const done = SLOTS[t.kind].filter(([k]) => k in t.data); if (done.length) delete t.data[done.at(-1)[0]]; return out(ask(t, c)) }
    if (/^(repeat|say (that|it) again|what did you say|pardon|sorry)\b/.test(s)) return out(ask(t, c))
    if (t.confirm) { if (YES.test(s)) return out(finish(st, c)); if (NO.test(s)) return out({ say: 'No problem. Should I change something, or cancel?', chips: ['Change something', 'Cancel'] }); const f = isQ(s) && faq(s, c); if (f) return out({ say: f.say + ' Now, shall I go ahead?', chips: ['Yes', 'Change something', 'Cancel'] }); return out({ say: 'Say yes to go ahead, “change” to edit something, or “cancel”.', chips: ['Yes', 'Change something', 'Cancel'] }) }
    const slot = SLOTS[t.kind].find(([k]) => k === t.ask)
    if (isQ(s)) { const f = faq(s, c); if (f) { const r = ask(t, c); return out({ ...r, say: f.say + ' Back to your ' + (t.kind === 'post' ? 'job post. ' : 'application. ') + r.say }) } }
    if (slot) {
      const v = slot[2](text, c, t.data)
      if (v == null) { const r = ask(t, c); return out({ ...r, say: slot[3] }) }
      t.data[slot[0]] = v
      if (slot[0] === 'job') return out(readyApply(st, c))
      if (t.kind === 'post' && slot[0] === 'title') return out(ask(t, c, t.data.category && !t.saidCat ? (t.saidCat = `I've put it under ${t.data.category}.`) : ''))
      return out(ask(t, c, ['Got it.', 'Thanks.', 'Okay.', 'Great.'][Object.keys(t.data).length % 4]))
    }
  }

  // fresh commands
  if (/^(hi|hello|hey|kuzu ?zangpo|kuzuzangpo|good (morning|afternoon|evening))\b/.test(s) && s.split(' ').length < 6) return out({ say: (/kuzu/.test(s) ? 'Kuzuzangpo la! ' : '') + hello(c), chips: starters(c) })
  if (/^(thanks|thank you|kadrin ?che|great|nice|cool|awesome)/.test(s)) return out({ say: "You're welcome. Anything else?", chips: starters(c) })
  if (/^(bye|goodbye|that's all|see you)/.test(s)) return out({ say: 'Tashi delek! I\'m here whenever you need me.', fx: [{ do: 'hangup' }] })
  if (/^(help|what can you do|what can i (say|ask)|commands|menu|options)/.test(s)) return out({ say: 'I can explain DrukLink, find jobs, apply for you, post and manage jobs, sort applicants, send messages, update your profile and open any page. Just tell me in your own words.', chips: starters(c) })
  if (isQ(s)) { const f = faq(s, c); if (f && !/^(can|do) you (post|apply)/.test(s)) return out(f) }
  if (/\blog ?out\b|sign ?out/.test(s)) return out(c.me ? (st.ask = { yes: { say: "You're logged out. See you soon.", fx: [{ do: 'logout' }] } }, { say: 'Do you want to log out now?', chips: ['Yes', 'No'] }) : { say: "You aren't logged in." })

  const seeker = c.me?.role === 'seeker', prov = c.me?.role === 'provider'
  // employer commands
  const stage = s.match(/^(?:please )?(shortlist|accept|hire|reject|decline|interview|move)\s+(.+)/)
  if (prov && stage) {
    const p = c.mineApps.filter(a => norm(a.name).split(' ').some(n => stage[2].split(/[^a-z]+/).some(w => w === n || (w.length > 3 && lev(w, n) <= 1))))
    const to = { shortlist: 'Shortlisted', accept: 'Accepted', hire: 'Accepted', reject: 'Rejected', decline: 'Rejected', interview: 'Interview' }[stage[1]] || STAGES.find(x => stage[2].includes(x.toLowerCase().slice(0, 6)))
    if (p.length && to) { const job = c.jobs.find(j => j.id === p[0].jobId); const a = p.length > 1 ? p.find(x => findJobs(stage[2], [c.jobs.find(j => j.id === x.jobId)]).length) || p[0] : p[0]; const jj = c.jobs.find(j => j.id === a.jobId) || job; st.ask = { yes: { say: `${a.name} is now ${to.toLowerCase()} for ${jj.title}, and they've been notified.`, fx: [{ do: 'stage', id: a.id, to }, ...(to === 'Accepted' ? [{ do: 'party' }] : [])], chips: ['Who applied?', 'Message ' + a.name.split(' ')[0]] } }; return out({ say: `Move ${a.name} to ${to} for ${jj.title}?`, chips: ['Yes', 'No'] }) }
    if (stage[1] !== 'hire') return out({ say: "I couldn't find that applicant. Here's who has applied.", ...listApps(c) })
  }
  const cl = s.match(/^(?:please )?(close|reopen|delete|remove|edit)\s+(?:my |the )?(.*)/)
  if (prov && cl && !/skill/.test(s)) {
    const j = findJobs(cl[2], c.mine)[0]
    if (!j) return out({ say: c.mine.length ? `Which job should I ${cl[1]}?` : "You haven't posted any jobs yet.", chips: c.mine.slice(0, 4).map(j => `${cap(cl[1])} ${j.title}`) })
    if (cl[1] === 'edit') return out({ say: `Opening your jobs. Choose Edit on ${j.title}.`, fx: [{ do: 'go', path: '/app/manage' }] })
    if (/delete|remove/.test(cl[1])) { st.ask = { yes: { say: `${j.title} is deleted.`, fx: [{ do: 'removeJob', id: j.id }] } }; return out({ say: `Delete ${j.title} and its applicants? This can't be undone.`, chips: ['Yes', 'No'] }) }
    const to = cl[1] === 'close' ? 'Closed' : 'Live'; st.ask = { yes: { say: `${j.title} is ${to === 'Live' ? 'open again' : 'closed'}.`, fx: [{ do: 'editJob', id: j.id, patch: { status: to } }] } }; return out({ say: `${cap(cl[1])} ${j.title}?`, chips: ['Yes', 'No'] })
  }
  if (prov && /(who|show|list|any|see|open|my|view).*(applied|applicant|candidate)|^applicants?$/.test(s)) return out(listApps(c))
  if (prov && /^(show|see|list|open|view|go to)?\s*(me )?my (jobs?|posts?)|posted jobs/.test(s)) return out({ say: c.mine.length ? `You have ${c.mine.length} ${c.mine.length > 1 ? 'jobs' : 'job'}: ${c.mine.slice(0, 5).map(j => j.title).join(', ')}.` : "You haven't posted any jobs yet.", chips: ['Post a job'], fx: [{ do: 'go', path: '/app/manage' }] })
  if (c.me && /^(send (a )?message|message|text|write to)\b/.test(s)) {
    const ps = people(c); if (!ps.length) return out({ say: seeker ? 'Employers can message you once you apply. There are no conversations yet.' : 'No applicants to message yet.' })
    st.task = { kind: 'message', data: {}, hide: [] }; const p = person(s, c); if (p) st.task.data.to = p.id
    const b = text.match(/\b(?:saying|that says|telling (?:him|her|them))\s+(.+)/i); if (b) st.task.data.body = cap(b[1])
    return out(ask(st.task, c))
  }
  // seeker commands
  if (/^(with ?draw|cancel my application)/.test(s) && seeker) { const a = c.myApps.find(a => findJobs(s, [c.jobs.find(j => j.id === a.jobId)].filter(Boolean)).length); if (!a) return out({ say: 'Which application should I withdraw?', chips: c.myApps.slice(0, 4).map(a => 'Withdraw ' + (c.jobs.find(j => j.id === a.jobId)?.title || '')) }); const j = c.jobs.find(x => x.id === a.jobId); st.ask = { yes: { say: `Your application for ${j.title} is withdrawn.`, fx: [{ do: 'withdraw', id: a.id }] } }; return out({ say: `Withdraw your application for ${j.title}?`, chips: ['Yes', 'No'] }) }
  if (/(my application|application status|status of my|did (they|i) (reply|get)|track)/.test(s)) { if (!seeker) return out(gate(st, c, 'seeker', 'track applications')); return out({ say: c.myApps.length ? 'Here are your applications: ' + c.myApps.slice(0, 4).map(a => `${c.jobs.find(j => j.id === a.jobId)?.title || 'a removed role'} is ${a.status === 'New' ? 'sent' : a.status.toLowerCase()}`).join(', ') + '.' : "You haven't applied for anything yet.", chips: c.myApps.length ? ['Show me jobs'] : ['Find jobs for me'], fx: [{ do: 'go', path: '/app/applications' }] }) }
  if (c.me && /\bskills?\b/.test(s) && /^(add|put|include|i have)/.test(s)) { const r = text.replace(/^(add|put|include|i have)\s*/i, '').replace(/\b(a |an |the |my |new )*skills?\b( of| called| in)?/i, '').replace(/\b(to my profile|please)\b/gi, '').trim(); if (r.length < 2) { st.ask = { kind: 'skill' }; return out({ say: 'Which skill should I add?' }) } return out(addSkills(r, c)) }
  if (c.me && /^(remove|delete).*skill/.test(s)) { const k = c.me.skills.find(x => s.includes(norm(x))); return out(k ? { say: `Removed ${k} from your skills.`, fx: [{ do: 'update', patch: { skills: c.me.skills.filter(x => x !== k) } }] } : { say: 'Which skill? You have ' + (c.me.skills.join(', ') || 'none yet') + '.' }) }
  const pr = text.match(/^(?:please )?(?:change|set|update|make)\s+(?:my )?(name|headline|location|about|introduction)\s+(?:to|as)\s+(.+)/i)
  if (c.me && pr) { const k = /about|intro/i.test(pr[1]) ? 'about' : pr[1].toLowerCase(), v = k === 'location' ? findLocation(pr[2]) : cap(pr[2].replace(/[.!]+$/, '').trim()); return out(v ? { say: `Done. Your ${k} is now “${v}”.`, fx: [{ do: 'update', patch: { [k]: v } }], chips: ['Open profile'] } : { say: "I don't recognise that place. Try a dzongkhag name." }) }
  const sv = s.match(/^(save|bookmark|unsave)\s+(.*)/)
  if (sv) { if (!seeker) return out({ say: 'Log in as a job seeker to save jobs.', chips: ['Log in as job seeker'] }); const j = findJobs(sv[2], c.live)[0] || (/(this|that|it|first)/.test(sv[2]) && c.jobs.find(x => x.id === st.last?.[0])); if (!j) return out({ say: 'Which job should I save?' }); const has = c.me.saved.includes(j.id); return out(has === (sv[1] === 'unsave') ? { say: has ? `Removed ${j.title} from saved.` : `Saved ${j.title}.`, fx: [{ do: 'save', id: j.id }] } : { say: `${j.title} is ${has ? 'already' : 'not'} saved.` }) }

  if (/\bapply\b|\bapplying\b/.test(s)) return out(startApply(st, c, s))
  if (/\b(post|publish|create|add)\b.*\b(job|role|position|vacancy|opening)\b|\b(hire|hiring|recruit)\b|\b(i|we) need (a|an|some)\b|looking for (a|an) (?!job|work)/.test(s) && !/find|search/.test(s) && !(seeker && /looking for/.test(s))) return out(startPost(st, c, s, text))

  // open pages
  const nav = [[/discover|swip/, '/app/discover', 'seeker'], [/saved/, '/app/jobs', 'seeker'], [/profile/, '/app/profile'], [/inbox|messages?/, '/app/inbox'], [/applicants?/, '/app/applicants', 'provider'], [/help|support/, '/app/help'], [/notification/, 'n'], [/dashboard|home/, c.me ? '/app' : '/']]
  if (/^(open|go to|goto|take me|show|navigate|view|see)\b/.test(s) && !/jobs? (in|for|near)|roles? in/.test(s)) {
    const n = nav.find(([r]) => r.test(s))
    if (n && n[1] === 'n') { const l = c.me ? c.notes.filter(x => x.to === c.me.id && !x.read) : []; return out({ say: !c.me ? 'Log in to see notifications.' : l.length ? `You have ${l.length} new: ${l.slice(0, 3).map(x => x.text).join('. ')}.` : "You're all caught up." }) }
    if (n) return out(n[1] !== '/' && !c.me ? { say: 'Please log in first.', chips: ['Log in as job seeker', 'Log in to hire'] } : n[2] && c.me.role !== n[2] ? { say: `That page is for ${n[2] === 'seeker' ? 'job seekers' : 'employers'}.` } : { say: 'Opening it now.', fx: [{ do: 'go', path: n[1] }] })
  }
  if (/notification|what'?s new/.test(s) && c.me) { const l = c.notes.filter(x => x.to === c.me.id && !x.read); return out({ say: l.length ? `You have ${l.length} new: ${l.slice(0, 3).map(x => x.text).join('. ')}.` : "You're all caught up." }) }

  // job search
  const loc = findLocation(s), type = findType(s), cat = findCategory(s.replace(/\b(web|app|website)\b(?= (site|for))/g, ''))
  const direct = findJobs(s, c.live)
  if (/\b(job|jobs|work|role|roles|vacanc|opening|openings|internship|find|search|show|looking for|recommend|match)\b/.test(s) || loc || type || cat || direct.length) {
    let l = c.live
    if (/for me|recommend|match|best/.test(s) && seeker) { const k = [...c.me.skills, ...c.me.headline.split(/\W+/)].map(norm).filter(x => x.length > 2); l = [...l].map(j => [j, k.filter(x => norm(j.title + j.description + j.category + j.requirements).includes(x)).length * 2 + (j.location === c.me.location ? 1 : 0)]).sort((a, b) => b[1] - a[1]).map(x => x[0]) }
    else { if (loc) l = l.filter(j => loc === 'Remote' ? j.location === 'Remote' || j.type === 'Remote' : dzOf(j.location) === dzOf(loc)); if (type && !(type === 'Remote' && loc === 'Remote')) l = l.filter(j => j.type === type); if (direct.length && !/^(show|find|list)( me)?( all)? jobs$/.test(s)) { const d = l.filter(j => direct.includes(j)); if (d.length) l = direct.filter(j => l.includes(j)); else if (cat) l = l.filter(j => j.category === cat) } else if (cat) l = l.filter(j => j.category === cat) }
    const min = s.match(/(?:over|above|more than|at least)\s+(?:nu\.?\s*)?([\d,]+)\s*(k|thousand)?/); if (min) { const n = num(min[1], min[2]); l = l.filter(j => { const x = j.salary.match(/(\d[\d,]*)\s*(k)?\s*$/); return x && num(x[1], x[2]) >= n }) }
    if (!l.length) return out({ say: `I found nothing open${cat ? ' in ' + cat.toLowerCase() : ''}${type ? ' that is ' + type.toLowerCase() : ''}${loc ? (loc === 'Remote' ? ' for remote work' : ' in ' + loc) : ''} right now.`, chips: ['Show me jobs', 'Remote jobs'] })
    st.last = l.map(j => j.id)
    return out({ say: l.length === 1 ? `I found one: ${l[0].title} at ${l[0].company}${l[0].location === 'Remote' ? ', remote' : ' in ' + l[0].location}, paying ${l[0].salary.replace('–', ' to ')}.` : `I found ${l.length} ${l.length > 4 ? 'roles. Here are the first few' : 'roles'}: ${l.slice(0, 3).map(j => `${j.title}${j.location === 'Remote' ? ', remote' : ' in ' + j.location}`).join(', ')}.`, jobs: l.slice(0, 4).map(j => j.id), chips: prov ? [] : ['Apply for ' + l[0].title] })
  }
  const f = faq(s, c); if (f) return out(f)
  return out({ say: "I'm not sure about that one. I know DrukLink well, so try asking about jobs, applying, posting or your profile.", chips: starters(c) })
}
function addSkills(t, c) { const n = t.split(/,|;| and /).map(x => cap(x.trim().replace(/[.!]+$/, ''))).filter(x => x.length > 1 && x.length < 30 && !c.me.skills.some(k => norm(k) === norm(x))); const all = [...c.me.skills, ...n].slice(0, 8); return n.length ? { say: `Added ${n.join(', ')} to your profile.`, fx: [{ do: 'update', patch: { skills: all } }], chips: ['Find jobs for me', 'Open profile'] } : { say: 'You already have that skill.' } }
function listApps(c) { const l = c.mineApps; return { say: l.length ? `${l.length} ${l.length > 1 ? 'people have' : 'person has'} applied: ${l.slice(0, 5).map(a => `${a.name} for ${c.jobs.find(j => j.id === a.jobId)?.title}, ${a.status.toLowerCase()}`).join('; ')}.` : 'No applicants yet.', chips: l.slice(0, 2).map(a => 'Shortlist ' + a.name), fx: l.length ? [{ do: 'go', path: '/app/applicants' }] : [] } }
