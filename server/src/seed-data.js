// FILE: server/src/seed-data.js
// PURPOSE: the sample ("demo") data: users, jobs, applications, notifications and messages.
// Demo data loaded into the database the first time the server starts (and on Reset demo data).
// The passwords here are placeholders; db.js replaces them with real scrambled passwords.
const DEMO_PW = '(demo)'

// j(...): a small helper that makes one job object from values given in order, so each job fits on one line
// status defaults to 'Live' and providerId to null (a sample company without a DrukLink account).
// views: a made-up but stable view count worked out from the id and title length
const j = (id, title, company, location, type, salary, category, applyBy, description, requirements, status = 'Live', providerId = null) =>
  ({ id, title, company, location, type, salary, category, applyBy, description, requirements, status, providerId, views: 40 + id.length * 7 + title.length * 5 })

// ago(d, h): the time 'd days ago at h o'clock' in milliseconds (never later than now). Keeps demo dates recent.
const ago = (d, h = 11) => { const t = new Date(); t.setDate(t.getDate() - d); t.setHours(h, 0, 0, 0); return Math.min(Date.now(), t.getTime()) }
// seedLog(): Tenzin's (u1) recent activity for the charts. Each [days ago, action, job] becomes one activity row.
const seedLog = () => [[6, 'view', 'j1'], [5, 'view', 'j4'], [5, 'apply', 'j1'], [4, 'save', 'j4'], [3, 'view', 'j7'], [3, 'view', 'j9'], [2, 'view', 'j12'], [1, 'view', 'j3'], [1, 'view', 'j15'], [0, 'view', 'j2']].map(([d, k, job]) => ({ u: 'u1', k, job, at: ago(d) }))
// seed(): returns all the demo data as one object; db.js inserts each list into its table
export const seed = () => ({
  // activity rows (views, saves, applies)
  log: seedLog(),
  // ---- users. role 'seeker' = looking for work, 'provider' = hiring ----
  users: [
    // u1, u2: the two main demo job seekers you can log in as
    { id: 'u1', role: 'seeker', pw: DEMO_PW, college: 'College of Science and Technology, Phuentsholing', name: 'Tenzin Wangmo', email: 'tenzin@email.bt', headline: 'UI Designer · 3 yrs experience', location: 'Thimphu', skills: ['Figma', 'Research', 'Prototyping', 'Dzongkha'], about: 'I design calm, accessible interfaces for people across Bhutan.', resumeName: 'Tenzin_CV.pdf', saved: ['j4'], alerts: 'Daily' },
    { id: 'u2', role: 'seeker', pw: DEMO_PW, college: 'Royal Thimphu College, Thimphu', name: 'Ugyen', email: 'ugyen@gmail.com', headline: '', location: 'Thimphu', skills: ['Web design', 'React'], about: '', resumeName: '', saved: [], alerts: 'Daily' },
    // the sample applicants are real accounts too, so employers can chat with them
    { id: 's2', role: 'seeker', pw: DEMO_PW, college: 'Norbuling Rigter College, Paro', name: 'Karma Dorji', email: 'karma@email.bt', headline: 'Designer · 2 yrs experience', location: 'Paro', skills: ['Figma', 'Illustration'], about: '', resumeName: 'Karma_CV.pdf', saved: [], alerts: 'Daily' },
    { id: 's3', role: 'seeker', pw: DEMO_PW, college: 'College of Science and Technology, Phuentsholing', name: 'Pema Lhamo', email: 'pema@email.bt', headline: 'Developer · 1 yr experience', location: 'Thimphu', skills: ['React', 'CSS', 'Node'], about: '', resumeName: 'Pema_CV.pdf', saved: [], alerts: 'Daily' },
    { id: 's4', role: 'seeker', pw: DEMO_PW, college: 'Sherubtse College, Kanglung', name: 'Sonam Choden', email: 'sonam@email.bt', headline: 'Developer · 4 yrs experience', location: 'Bumthang', skills: ['React', 'TypeScript'], about: '', resumeName: 'Sonam_CV.pdf', saved: [], alerts: 'Daily' },
    { id: 's5', role: 'seeker', pw: DEMO_PW, college: 'Gyalpozhing College of Information Technology, Mongar', name: 'Jigme Norbu', email: 'jigme@email.bt', headline: 'Final-year student', location: 'Mongar', skills: ['Figma', 'Photography'], about: '', resumeName: 'Jigme_CV.pdf', saved: [], alerts: 'Daily' },
    // p1: a registered company (registration number + TPN)
    { id: 'p1', role: 'provider', pw: DEMO_PW, kind: 'company', regNo: 'C20190123', tpn: 'TTH10234', name: 'Thimphu Tech Hub', email: 'hr@thimphutech.bt', industry: 'Technology', location: 'Thimphu', teamSize: '24 employees', skills: ['Product', 'Design', 'Engineering'], about: 'We build digital products used across Bhutan.', saved: [] },
    // p2: a small business (trade licence)
    { id: 'p2', role: 'provider', pw: DEMO_PW, kind: 'business', regNo: '1012345', name: 'Paro Valley Cafe', email: 'owner@parovalleycafe.bt', industry: 'Tourism', location: 'Paro', teamSize: '6 employees', skills: ['Hospitality', 'Barista'], about: 'A family cafe on Paro main street.', saved: [] },
    // p4: a guest hirer with no plan (can only browse)
    { id: 'p4', role: 'provider', pw: DEMO_PW, kind: 'guest', name: 'Dechen Pelden', email: 'dechen.guest@gmail.com', industry: 'Technology', location: 'Thimphu', teamSize: '', skills: [], about: '', saved: [] },
    // subscribed guest: logs in with email, password and passkey DL-7KQ4-M2XP-9RTA
    { id: 'p3', role: 'provider', pw: DEMO_PW, kind: 'guest', passkey: '(demo-passkey)', plan: { id: 'pro', name: 'Pro', price: 2500, per: 'month', paidWith: 'mBoB (Bank of Bhutan)', ref: 'DL-PAY-DEMO1', at: '2026-11-01' }, name: 'Kinley Wangchuk', email: 'kinley.pro@gmail.com', industry: 'Media', location: 'Thimphu', teamSize: '', skills: ['Film', 'Events'], about: 'Independent producer hiring crews for shoots across Bhutan.', saved: [] },
  ],
  // ---- jobs. Values in order: id, title, company, location, type, salary, category, apply-by date,
  //      description, requirements, and optionally status and the hiring account that posted it ----
  jobs: [
    // j1, j9, j10 belong to Thimphu Tech Hub (p1), so that demo company has jobs and applicants to manage
    j('j1', 'UI Designer', 'Thimphu Tech Hub', 'Thimphu', 'Full-time', 'Nu 45–60k', 'Design', '2026-12-15', "Design clean, accessible interfaces for apps used across Bhutan. You'll work with engineers and researchers to ship weekly.", ['2+ years designing web and mobile interfaces in Figma', 'Strong grasp of typography and component systems', 'Able to collaborate with engineers in Thimphu'], 'Live', 'p1'),
    // j2 to j21 (except j9, j10): sample jobs from companies across all 20 dzongkhags
    j('j2', 'Site Engineer', 'Himalaya Builders', 'Phuentsholing', 'Full-time', 'Nu 55–75k', 'Engineering', '2026-12-28', 'Lead daily site supervision, structural quality checks and progress reporting for commercial builds.', ['Degree or diploma in Civil Engineering', '2+ years of active site management', 'AutoCAD, BOQ verification and safety standards']),
    j('j3', 'Tour Coordinator', 'Dragon Treks', 'Paro', 'Contract', 'Nu 28–38k', 'Tourism', '2026-12-20', 'Coordinate cultural and trekking itineraries, guide schedules, route permits and hotel bookings for seasonal guests.', ['Strong English and Dzongkha', 'Experience in tourism or hospitality', 'Calm when travel plans shift']),
    j('j4', 'Content Writer', 'Druk Media', 'Paro', 'Part-time', 'Nu 25–35k', 'Media', '2026-12-10', 'Write clear articles, employer spotlights and youth career features covering stories from every dzongkhag.', ['Strong English writing and editing', '2+ published samples', '3–4 pieces each week']),
    j('j5', 'Data Entry Freelancer', 'DrukPay', 'Remote', 'Freelance', 'Nu 15–20k', 'Finance', '2026-12-08', 'Digitise merchant forms, validate QR payment records and keep clean spreadsheets from anywhere in Bhutan.', ['High typing accuracy', 'Laptop and stable internet', '15–20 flexible hours per week']),
    j('j6', 'Agricultural Field Coordinator', 'Punakha Valley Co-op', 'Punakha', 'Full-time', 'Nu 26–34k', 'Agriculture', '2026-12-18', 'Coordinate harvest schedules, cold-chain dispatch and organic certification with smallholder farmers.', ['Diploma or B.Sc. in Agriculture', 'Experience with rural farming groups']),
    j('j7', 'Coding & Math Tutor', 'Pelkhil Youth Learning', 'Thimphu', 'Freelance', 'Nu 18–25k', 'Education', '2026-12-14', 'Mentor high-school and college learners in Python, web basics and problem solving three afternoons a week.', ['Final-year student or graduate in CS, IT or Maths', 'Clear, encouraging communication']),
    j('j8', 'Community Health Data Assistant', 'Bhutan TeleHealth', 'Mongar', 'Remote', 'Nu 24–32k', 'Health', '2026-12-22', 'Support regional clinics with digital patient follow-ups, tele-consultation scheduling and weekly summaries.', ['Background in Public Health, Nursing or IT', 'Fluent Dzongkha and English']),
    j('j9', 'Frontend Developer', 'Thimphu Tech Hub', 'Thimphu', 'Full-time', 'Nu 50–70k', 'Engineering', '2026-12-30', 'Build fast, responsive web apps in React with a small product team.', ['Solid JavaScript and React', 'An eye for detail', 'One shipped project to show'], 'Live', 'p1'),
    j('j10', 'Product Design Intern', 'Thimphu Tech Hub', 'Thimphu', 'Part-time', 'Nu 12–15k', 'Design', '2026-12-19', 'Learn by shipping. Join design reviews, run quick tests and own small features.', ['Student or recent graduate', 'A portfolio of any size'], 'Live', 'p1'),
    j('j11', 'Homestay Photographer', 'East Bhutan Stays', 'Trashigang', 'Freelance', 'Nu 20–30k', 'Media', '2026-12-16', 'Photograph twelve homestays and villages for a new eastern Bhutan travel guide.', ['Own camera', 'Comfortable travelling', 'Photo editing skills']),
    j('j12', 'Dairy Operations Lead', 'Bumthang Farms', 'Bumthang', 'Full-time', 'Nu 32–44k', 'Agriculture', '2027-01-05', 'Run daily production, quality checks and dispatch for an organic dairy cooperative.', ['Food technology or similar', 'Team lead experience']),
    j('j13', 'Trek Guide', 'Snowman Expeditions', 'Gasa', 'Contract', 'Nu 35–50k', 'Tourism', '2027-01-12', 'Lead small groups on high passes through Laya and Lunana.', ['Licensed guide', 'First-aid certificate']),
    j('j14', 'Hydropower Technician', 'Mangde Energy', 'Trongsa', 'Full-time', 'Nu 38–52k', 'Engineering', '2026-12-29', 'Maintain turbines and control systems, and log plant performance.', ['Diploma in Electrical or Mechanical Engineering']),
    j('j15', 'Textile Brand Designer', 'Kishuthara Collective', 'Lhuentse', 'Remote', 'Nu 25–40k', 'Design', '2026-12-24', 'Build a digital brand for traditional weavers and launch their online store.', ['Brand identity work', 'Respect for craft']),
    j('j16', 'Logistics Assistant', 'Southern Gate Cargo', 'Gelephu', 'Full-time', 'Nu 22–30k', 'Finance', '2026-12-26', 'Track shipments, customs papers and driver schedules at the border.', ['Class 12 or above', 'Good with spreadsheets']),
    j('j17', 'Primary Teacher', 'Haa Valley School', 'Haa', 'Contract', 'Nu 28–36k', 'Education', '2027-01-08', 'Teach English and science to classes four to six.', ['B.Ed. or equivalent']),
    j('j18', 'Orange Export Officer', 'Dagana Growers', 'Dagana', 'Full-time', 'Nu 24–33k', 'Agriculture', '2026-12-21', 'Grade, price and ship mandarin harvests with grower groups.', ['Agribusiness or commerce background']),
    j('j19', 'Community Nurse', 'East Care Clinic', 'Samdrup Jongkhar', 'Full-time', 'Nu 30–40k', 'Health', '2027-01-03', 'Provide outreach care to villages and support the weekly clinic.', ['Registered nurse']),
    j('j20', 'Eco-lodge Host', 'Zhemgang Wilds', 'Zhemgang', 'Full-time', 'Nu 22–28k', 'Tourism', '2026-12-27', 'Welcome birders and guests to a riverside lodge, and run local experiences.', ['Friendly and organised', 'English']),
    j('j21', 'Cardamom Supply Analyst', 'Samtse Spice', 'Samtse', 'Part-time', 'Nu 16–22k', 'Finance', '2026-12-23', 'Forecast crop volumes and prices for a growing spice exporter.', ['Excel', 'Comfort with data']),
    // j22: a closed job, to show how closed jobs look
    j('j22', 'Accountant', 'Bumthang Farms', 'Bumthang', 'Full-time', 'Nu 30–42k', 'Finance', '2026-11-24', 'Manage monthly accounts, payroll and tax compliance.', ['B.Com or equivalent'], 'Closed'),
  ],
  // ---- applications: who applied to which job, with a copy of their profile and their stage (status) ----
  apps: [
    { id: 'a1', jobId: 'j1', seekerId: 'u1', name: 'Tenzin Wangmo', email: 'tenzin@email.bt', loc: 'Thimphu', exp: '3 yrs experience', skills: ['Figma', 'Research', 'Prototyping'], note: 'I have shipped two public-service apps and would love to help make more of them.', resume: 'Tenzin_CV.pdf', status: 'Interview', at: ago(5) },
    { id: 'a2', jobId: 'j1', seekerId: 's2', name: 'Karma Dorji', email: 'karma@email.bt', loc: 'Paro', exp: '2 yrs experience', skills: ['Figma', 'Illustration'], note: 'I care about small details and clear type.', resume: 'Karma_CV.pdf', status: 'New', at: ago(3) },
    { id: 'a3', jobId: 'j9', seekerId: 's3', name: 'Pema Lhamo', email: 'pema@email.bt', loc: 'Thimphu', exp: '1 yr experience', skills: ['React', 'CSS', 'Node'], note: 'My final-year project serves 400 students every day.', resume: 'Pema_CV.pdf', status: 'New', at: ago(1, 9) },
    { id: 'a4', jobId: 'j9', seekerId: 's4', name: 'Sonam Choden', email: 'sonam@email.bt', loc: 'Bumthang', exp: '4 yrs experience', skills: ['React', 'TypeScript'], note: 'Looking to move back to Bhutan and build for home.', resume: 'Sonam_CV.pdf', status: 'Shortlisted', at: ago(4) },
    { id: 'a5', jobId: 'j10', seekerId: 's5', name: 'Jigme Norbu', email: 'jigme@email.bt', loc: 'Mongar', exp: 'Final-year student', skills: ['Figma', 'Photography'], note: 'Ready to learn and not shy about feedback.', resume: 'Jigme_CV.pdf', status: 'New', at: ago(0, 8) },
  ],
  // ---- notifications (the bell list): who it's for (to), the text, and the page it opens (href) ----
  notes: [
    { id: 'n1', to: 'u1', text: 'Thimphu Tech Hub invited you to interview for UI Designer', when: '2h ago', read: false, href: '#/app/applications' },
    { id: 'n2', to: 'u1', text: 'New match: Textile Brand Designer, remote', when: 'Yesterday', read: false, href: '#/app/jobs/j15' },
    { id: 'n3', to: 'p1', text: 'Pema Lhamo applied for Frontend Developer', when: '1h ago', read: false, href: '#/app/applicants' },
    { id: 'n4', to: 'p1', text: 'Product Design Intern closes on 19 Dec', when: 'Yesterday', read: true, href: '#/app/manage' },
  ],
  // ---- chat messages: Thimphu Tech Hub (p1) invites Tenzin (u1) to an interview ----
  msgs: [
    { id: 'm1', from: 'p1', to: 'u1', fromName: 'Thimphu Tech Hub', toName: 'Tenzin Wangmo', subject: 'Interview for UI Designer', body: 'Hi Tenzin, could you join us on Friday at 2pm at our Thimphu office?', date: '2026-11-24', ts: new Date('2026-11-24T10:00').getTime() },
  ],
})
