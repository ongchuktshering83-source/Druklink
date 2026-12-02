// FILE: server/src/mail.js
// PURPOSE: sends emails (the "forgot password" codes).
// Sends email from your Gmail through a small Google Apps Script web app (the "relay", code in server/gmail-relay.gs).
// The server sends the email details over the internet (HTTPS). This works on Render's free plan, which blocks normal email sending. Gmail allows about 100 emails a day.
// If GMAIL_RELAY_URL and GMAIL_RELAY_SECRET aren't set, the email is printed in the terminal instead of being sent.

// mailReady(): true only when both relay settings exist. `!!` turns any value into true or false.
export const mailReady = () => !!(process.env.GMAIL_RELAY_URL && process.env.GMAIL_RELAY_SECRET)

// sendMail(): sends one email. `async` means it has to wait (for the internet) before it finishes.
// { to, subject, text, html } picks those four parts out of the object it is given
export async function sendMail({ to, subject, text, html }) {
  // relay not set up: print the email in the terminal instead, so developers can still test
  if (!mailReady()) {
    // the text in backticks can include ${...} values and new lines (\n); each email line is indented so it's easy to read
    console.log(`\n[mail] GMAIL_RELAY_URL / GMAIL_RELAY_SECRET not set, so this email was not sent. It would have gone to ${to}:\n  ${subject}\n  ${text.replace(/\n/g, '\n  ')}\n`)
    // stop here
    return
  }
  // Google's script receives our data and then points us to another page with its answer; fetch follows it automatically
  // fetch() sends our data to the relay's web address and waits for the answer (r)
  const r = await fetch(process.env.GMAIL_RELAY_URL, {
    // POST = we are sending data
    method: 'POST',
    // tell the relay the data is in JSON format (a standard way of writing data as text)
    headers: { 'Content-Type': 'application/json' },
    // what we send: the shared secret (proves it's really our server), who it's to, the subject, a plain and a formatted version, and the sender name
    body: JSON.stringify({ secret: process.env.GMAIL_RELAY_SECRET, to, subject, text, html, fromName: process.env.MAIL_FROM_NAME || 'DrukLink' }),
    // give up if there's no answer within 20 seconds
    signal: AbortSignal.timeout(20000),
  })
  // read the answer as text
  const body = await r.text()
  // try to turn the answer text into an object (d); if that fails, the relay is set up wrongly
  let d; try { d = JSON.parse(body) } catch {
    // we got a web page instead of data: usually the script wasn't deployed with 'Who has access: Anyone', or the link is wrong
    throw new Error(`The Gmail relay did not answer with JSON (HTTP ${r.status}). Check GMAIL_RELAY_URL ends in /exec and the deployment allows "Anyone".`)
  }
  // the relay answers { ok: false, error: '...' } when something went wrong (e.g. wrong secret): treat it as an error
  if (!d.ok) throw new Error('The Gmail relay said: ' + (d.error || 'unknown error'))
  // success: note it in the log, with the 6-digit code hidden as ******
  console.log(`[mail] sent "${subject.replace(/\d{6}/, '******')}" to ${to}`)
}

// esc(s): makes text safe to put inside the email's HTML by swapping the characters & < > " for safe codes,
// so a name like '<script>' is shown as plain text instead of being run as code
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

// resetEmail(): builds the "your code is ..." email. Returns { subject, text, html } for sendMail().
export function resetEmail(name, code, minutes) {
  // first name only ("Tenzin Wangmo" -> "Tenzin"); "there" if there's no name ("Hi there")
  const first = String(name || '').split(' ')[0] || 'there'
  return {
    // the code is in the subject so people can see it straight from the inbox list
    subject: `${code} is your DrukLink code`,
    // plain-text version, for email apps that don't show HTML
    text: `Hi ${first},\n\nYour DrukLink password reset code is:\n\n${code}\n\nEnter it on the DrukLink page to choose a new password. It expires in ${minutes} minutes. Never share this code with anyone.\n\nIf you didn't ask for this, ignore this email and your password stays the same.\n\nDrukLink`,
    // formatted (HTML) version. The styling is written on each part directly, because many email apps ignore separate style blocks
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#1a2238;line-height:1.5">
<h2 style="color:#10255a">Your password reset code</h2>
<p>Hi ${esc(first)},</p>
<p>Enter this code on the DrukLink page to choose a new password:</p>
<p style="margin:24px 0;font-size:34px;font-weight:bold;letter-spacing:10px;color:#10255a;background:#f2f5fb;border-radius:12px;padding:16px;text-align:center">${esc(code)}</p>
<p style="font-size:14px;color:#5a6378">It expires in ${minutes} minutes. Never share this code with anyone; DrukLink will never ask you for it.</p>
<p style="font-size:14px;color:#5a6378">If you didn't ask for this, ignore this email and your password stays the same.</p>
</div>`,
  }
}
