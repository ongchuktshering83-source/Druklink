// Sends email from your Gmail through a small Google Apps Script web app (the "relay", code in server/gmail-relay.gs).
// The server POSTs over HTTPS, which works on Render's free plan (it blocks SMTP). Gmail allows about 100 emails a day.
// Without GMAIL_RELAY_URL and GMAIL_RELAY_SECRET (e.g. before you set it up) the email is printed in the server console instead.

export const mailReady = () => !!(process.env.GMAIL_RELAY_URL && process.env.GMAIL_RELAY_SECRET)

export async function sendMail({ to, subject, text, html }) {
  if (!mailReady()) {
    console.log(`\n[mail] GMAIL_RELAY_URL / GMAIL_RELAY_SECRET not set, so this email was not sent. It would have gone to ${to}:\n  ${subject}\n  ${text.replace(/\n/g, '\n  ')}\n`)
    return
  }
  // Apps Script runs the POST, then redirects to a page holding the answer; fetch follows it.
  const r = await fetch(process.env.GMAIL_RELAY_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret: process.env.GMAIL_RELAY_SECRET, to, subject, text, html, fromName: process.env.MAIL_FROM_NAME || 'DrukLink' }),
    signal: AbortSignal.timeout(20000),
  })
  const body = await r.text()
  let d; try { d = JSON.parse(body) } catch {
    // an HTML page instead of JSON: usually the web app isn't deployed with "Who has access: Anyone", or the URL is wrong
    throw new Error(`The Gmail relay did not answer with JSON (HTTP ${r.status}). Check GMAIL_RELAY_URL ends in /exec and the deployment allows "Anyone".`)
  }
  if (!d.ok) throw new Error('The Gmail relay said: ' + (d.error || 'unknown error'))
  console.log(`[mail] sent "${subject.replace(/\d{6}/, '******')}" to ${to}`)
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

export function resetEmail(name, code, minutes) {
  const first = String(name || '').split(' ')[0] || 'there'
  return {
    subject: `${code} is your DrukLink code`,
    text: `Hi ${first},\n\nYour DrukLink password reset code is:\n\n${code}\n\nEnter it on the DrukLink page to choose a new password. It expires in ${minutes} minutes. Never share this code with anyone.\n\nIf you didn't ask for this, ignore this email and your password stays the same.\n\nDrukLink`,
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
