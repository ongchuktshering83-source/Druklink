// Turns browser speech results into the best sentence for DrukLink.
const words = s => s.toLowerCase().replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean)
const COMMANDS = words('apply application job jobs post find show search save withdraw message profile update change resume cover note write it for me yes no skip cancel send help log in out sign up internship freelance salary location designer developer engineer teacher remote open track edit')

export const vocabulary = jobs => new Set([...COMMANDS, ...jobs.flatMap(j => words([j.title, j.company, j.location].join(' ')).filter(w => w.length > 2))])

// the recogniser offers several guesses: prefer the one using words this site knows
export function best(result, vocab) {
  let top = result[0], score = -1
  for (let i = 0; i < result.length; i++) {
    const w = words(result[i].transcript), known = w.length ? w.filter(x => vocab.has(x)).length / w.length : 0
    const n = known * 2 + (result[i].confidence || 0) * 0.5 - i * 0.08
    if (n > score) { score = n; top = result[i] }
  }
  return top.transcript
}

// common mishearings of commands
export const repair = t => t.replace(/\s+/g, ' ').trim()
  .replace(/^((?:can|could|will) (?:you|i) |please |i want to |i would like to |help me )?(?:a ?ply|ply|play|supply|fly) (?:for|to) /i, (m, lead) => (lead || '') + 'apply for ')
  .replace(/\b(?:tim ?phu|thim ?pu|tim ?poo|thim ?phoo)\b/gi, 'Thimphu')
  .replace(/\b(?:drug|drook|druk|truck) ?link\b/gi, 'DrukLink')
  .replace(/^(?:hey |hi |ok(?:ay)? )(?:charo|charlo|chairo|charro|charu)[, ]+(?=\S)/i, '')
