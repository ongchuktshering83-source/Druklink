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
 *
 * This file runs on Google's servers (Apps Script), NOT in our Node server. Google gives it ready-made
 * services: MailApp (send email), PropertiesService (stored settings), ContentService (build a web answer).
 */

// doPost runs by itself whenever our server sends data to this script's web address (the /exec link)
// e = the incoming message; e.postData.contents = the text our server sent
function doPost(e) {
  // try/catch: try the steps below; if any of them goes wrong, jump to 'catch' instead of crashing
  try {
    // turn the received text back into an object d with the parts: secret, to, subject, text, html, fromName
    const d = JSON.parse(e.postData.contents)
    // read the password (RELAY_SECRET) we saved in Project Settings > Script Properties
    const secret = PropertiesService.getScriptProperties().getProperty('RELAY_SECRET')
    // without the right secret nobody else can use your Gmail to send email
    if (!secret || d.secret !== secret) return reply({ ok: false, error: 'wrong secret' })
    // the receiver must look like an email address (text@text.text with no spaces)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.to || '')) return reply({ ok: false, error: 'bad email address' })
    // send the email from the Google account that set up this script
    MailApp.sendEmail({
      // receiver
      to: d.to,
      // subject, at most 200 characters
      subject: String(d.subject || '').slice(0, 200),
      // plain-text version
      body: String(d.text || ''),
      // the nicely formatted (HTML) version, if one was sent
      htmlBody: d.html ? String(d.html) : undefined,
      // the sender name people see (e.g. "DrukLink"), at most 60 characters
      name: String(d.fromName || 'DrukLink').slice(0, 60),
    })
    // success: also say how many emails are left today
    return reply({ ok: true, left: MailApp.getRemainingDailyQuota() })
  } catch (err) {
    // something went wrong (e.g. daily limit reached): send the error message back to our server
    return reply({ ok: false, error: String(err && err.message || err) })
  }
}

// Opening the /exec URL in a browser shows this, so you can check the deployment works.
// doGet runs when someone simply opens the link in a browser
function doGet() {
  return reply({ ok: true, relay: 'DrukLink Gmail relay is running', emailsLeftToday: MailApp.getRemainingDailyQuota() })
}

// Run this once from the editor: it asks for permission and emails you a test.
function testSend() {
  // the email address of the Google account running the script
  const me = Session.getActiveUser().getEmail()
  // send a test email to yourself
  MailApp.sendEmail(me, 'DrukLink relay test', 'The DrukLink Gmail relay can send email. Emails left today: ' + MailApp.getRemainingDailyQuota())
  // write a line in the Execution log at the bottom of the editor
  Logger.log('Sent a test email to ' + me)
}

// reply(o): send object o back as text in JSON format (our server reads this in mail.js)
function reply(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON)
}
