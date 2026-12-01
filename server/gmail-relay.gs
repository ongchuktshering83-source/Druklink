/**
 * DrukLink Gmail relay — paste this into a Google Apps Script project (script.google.com).
 * The DrukLink server POSTs { secret, to, subject, text, html, fromName } here, and this sends the email from your Gmail.
 *
 * Setup (see README → "Forgot password"):
 *  1. Project Settings → Script Properties → add RELAY_SECRET = the same value as GMAIL_RELAY_SECRET in server/.env
 *  2. Run testSend once and allow the permissions (it emails you a test message)
 *  3. Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone → copy the /exec URL
 *
 * Gmail limit: about 100 emails a day on a normal Google account.
 */

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents)
    const secret = PropertiesService.getScriptProperties().getProperty('RELAY_SECRET')
    // without the right secret nobody else can use your Gmail to send email
    if (!secret || d.secret !== secret) return reply({ ok: false, error: 'wrong secret' })
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.to || '')) return reply({ ok: false, error: 'bad email address' })
    MailApp.sendEmail({
      to: d.to,
      subject: String(d.subject || '').slice(0, 200),
      body: String(d.text || ''),
      htmlBody: d.html ? String(d.html) : undefined,
      name: String(d.fromName || 'DrukLink').slice(0, 60),
    })
    return reply({ ok: true, left: MailApp.getRemainingDailyQuota() })
  } catch (err) {
    return reply({ ok: false, error: String(err && err.message || err) })
  }
}

// Opening the /exec URL in a browser shows this, so you can check the deployment works.
function doGet() {
  return reply({ ok: true, relay: 'DrukLink Gmail relay is running', emailsLeftToday: MailApp.getRemainingDailyQuota() })
}

// Run this once from the editor: it asks for permission and emails you a test.
function testSend() {
  const me = Session.getActiveUser().getEmail()
  MailApp.sendEmail(me, 'DrukLink relay test', 'The DrukLink Gmail relay can send email. Emails left today: ' + MailApp.getRemainingDailyQuota())
  Logger.log('Sent a test email to ' + me)
}

function reply(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON)
}
