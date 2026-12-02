// FILE: shared/constants.js
// PURPOSE: fixed lists (dzongkhags, job categories, colleges, plans...) used in many places.
// Shared by the React app (client/) and the Node server (server/).
// Keeping them in one file means the form choices in the browser and the checks on the server always agree.

// Dzongkhag headquarters: [name, longitude, latitude]
// The positions are used to place the glowing job markers on the 3D map of Bhutan.
// .map(...) turns each [name, lon, lat] list into an object { name, lon, lat } (lon/lat = position on the globe)
export const DZONGKHAGS = [
  ['Thimphu', 89.64, 27.47], ['Paro', 89.42, 27.43], ['Haa', 89.26, 27.36], ['Samtse', 89.10, 26.97],
  ['Chhukha', 89.55, 27.06], ['Punakha', 89.86, 27.62], ['Gasa', 89.73, 27.90], ['Wangdue Phodrang', 89.98, 27.46],
  ['Dagana', 89.88, 27.07], ['Tsirang', 90.12, 27.01], ['Sarpang', 90.27, 26.90], ['Trongsa', 90.50, 27.50],
  ['Bumthang', 90.75, 27.57], ['Zhemgang', 90.66, 27.18], ['Lhuentse', 91.14, 27.67], ['Mongar', 91.22, 27.28],
  ['Trashiyangtse', 91.50, 27.61], ['Trashigang', 91.56, 27.32], ['Pemagatshel', 91.36, 27.04], ['Samdrup Jongkhar', 91.52, 26.87],
].map(([name, lon, lat]) => ({ name, lon, lat }))

// two big towns that aren't dzongkhag names, and the dzongkhag each one is in
const TOWN = { Phuentsholing: 'Chhukha', Gelephu: 'Sarpang' }
// dzOf(loc): which dzongkhag a location belongs to ("Gelephu" -> "Sarpang"; others stay the same)
export const dzOf = loc => TOWN[loc] || loc
// every location people can pick: all 20 dzongkhags + the two towns + "Remote", in A-Z order
export const LOCATIONS = [...DZONGKHAGS.map(d => d.name), 'Phuentsholing', 'Gelephu', 'Remote'].sort()
// job categories, job types, and the stages an application moves through
export const CATEGORIES = ['Design', 'Engineering', 'Tourism', 'Finance', 'Agriculture', 'Education', 'Health', 'Media']
export const TYPES = ['Full-time', 'Part-time', 'Remote', 'Freelance', 'Contract']
export const STAGES = ['New', 'Shortlisted', 'Interview', 'Accepted', 'Rejected']

// Sign-up: job seekers are college-based for now
// each entry is [group name, [colleges in that group]]; the sign-up dropdown shows them grouped
export const COLLEGES = [
  ['Royal University of Bhutan', ['College of Science and Technology, Phuentsholing', 'Jigme Namgyel Engineering College, Dewathang', 'Gyalpozhing College of Information Technology, Mongar', 'Gaeddu College of Business Studies, Gedu', 'College of Natural Resources, Lobesa', 'Sherubtse College, Kanglung', 'College of Language and Culture Studies, Taktse', 'Paro College of Education, Paro', 'Samtse College of Education, Samtse', 'Yonphula Centenary College, Trashigang']],
  ['Other public institutes', ['Khesar Gyalpo University of Medical Sciences of Bhutan, Thimphu', 'Jigme Singye Wangchuck School of Law, Paro', 'Royal Institute of Management, Semtokha', 'Royal Institute for Tourism and Hospitality, Thimphu']],
  ['Private colleges', ['Royal Thimphu College, Thimphu', 'Norbuling Rigter College, Paro']],
]
// Hiring accounts: what each kind must register with
// label = button text; name = label of the name field; reg = registration field label; regHint/regEg = help text and example
export const HIRERS = {
  company: { label: 'Company', name: 'Company name', reg: 'Company registration number', regHint: 'From the Office of the Registrar of Companies, MoICE', regEg: 'e.g. C20190123' },
  business: { label: 'Business', name: 'Business name', reg: 'Trade licence number', regHint: 'From your Regional Office of Industry, Commerce and Employment', regEg: 'e.g. 1012345' },
  // guests don't register a business, so they only have a name
  guest: { label: 'Guest', name: 'Full name' },
}
// Guests browse for free; posting, messaging and moving applicants needs a plan
// each plan: id, name, price in Ngultrum (Nu), per month or year, and the list of benefits shown on the plans page
export const PLANS = [
  { id: 'starter', name: 'Starter', price: 1000, per: 'month', perks: ['3 job posts a month', 'Message applicants', 'Move applicants through stages'] },
  { id: 'pro', name: 'Pro', price: 2500, per: 'month', perks: ['Unlimited job posts, featured at the top', 'See applicants from every college', 'Message candidates first'] },
  { id: 'year', name: 'Pro yearly', price: 25000, per: 'year', perks: ['Everything in Pro', 'Two months free'] },
]
// Bhutanese payment apps shown when buying a plan (payment is simulated)
export const PAY_APPS = ['mBoB (Bank of Bhutan)', 'mPAY (Bhutan National Bank)', 'BDBL ePay', 'DK Bank', 'TPay (T Bank)', 'goBoB Wallet']
