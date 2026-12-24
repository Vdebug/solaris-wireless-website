// Lead form handler. Emails go out through Resend (solariswireless.com is a
// verified sending domain). The Google Sheet log is a best-effort extra: it
// only runs when the Google OAuth vars are set, and its failure never blocks
// the emails.

// Where lead alerts go, and where any reply from a lead lands.
const LEADS_INBOX = process.env.LEADS_INBOX || 'enquiry@solariswireless.com';
const FROM = process.env.RESEND_FROM || 'Solaris Wireless <enquiry@solariswireless.com>';

async function sendEmail({ to, subject, html, text, replyTo }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error('RESEND_API_KEY not set');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: FROM,
        to: to.split(',').map((s) => s.trim()).filter(Boolean),
        subject,
        html,
        text,
        reply_to: replyTo,
      }),
      signal: controller.signal,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Resend ${res.status}: ${body.message || 'send failed'}`);
    return body.id;
  } finally {
    clearTimeout(timer);
  }
}

async function logToSheet(d) {
  const { GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, SHEET_ID } = process.env;
  if (!GMAIL_CLIENT_ID || !GMAIL_CLIENT_SECRET || !GMAIL_REFRESH_TOKEN || !SHEET_ID) {
    throw new Error('sheet log skipped: Google vars not set');
  }
  const google = require('@googleapis/sheets');
  const auth = new google.auth.OAuth2(GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: GMAIL_REFRESH_TOKEN });
  const sheets = google.sheets({ version: 'v4', auth });
  // Prefix phone with apostrophe so Sheets treats "+1 305..." as text, not a formula.
  const phoneCell = d.phone ? `'${d.phone}` : '';
  await sheets.spreadsheets.values.append({
    spreadsheetId: process.env.SHEET_ID,
    range: 'Sheet1!A:I',
    valueInputOption: 'USER_ENTERED',
    requestBody: {
      values: [[
        new Date().toISOString(),
        d.firstName,
        d.lastName,
        d.organisation,
        d.email,
        phoneCell,
        d.interest,
        d.message,
        'New',
      ]],
    },
  });
}

function isValidEmail(e) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
}

function clean(s) {
  return typeof s === 'string' ? s.replace(/[<>]/g, '').trim() : '';
}

// ── Auto-reply to the lead ────────────────────────────────────────────────
function leadReplyHtml(d) {
  return `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#F7F9FC;font-family:Arial,Helvetica,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#F7F9FC;padding:40px 0">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:8px;overflow:hidden;box-shadow:0 2px 16px rgba(0,0,0,0.08)">

        <!-- Header -->
        <tr>
          <td style="background:#0F1C2E;padding:32px 40px">
            <table cellpadding="0" cellspacing="0">
              <tr>
                <td style="padding-right:12px;vertical-align:middle">
                  <svg width="32" height="32" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
                    <circle cx="16" cy="16" r="7" fill="#F5C200"/>
                    <g stroke="#F5C200" stroke-width="2" stroke-linecap="round">
                      <line x1="16" y1="2" x2="16" y2="6"/><line x1="16" y1="26" x2="16" y2="30"/>
                      <line x1="2" y1="16" x2="6" y2="16"/><line x1="26" y1="16" x2="30" y2="16"/>
                      <line x1="5.5" y1="5.5" x2="8.3" y2="8.3"/><line x1="23.7" y1="23.7" x2="26.5" y2="26.5"/>
                      <line x1="26.5" y1="5.5" x2="23.7" y2="8.3"/><line x1="8.3" y1="23.7" x2="5.5" y2="26.5"/>
                    </g>
                  </svg>
                </td>
                <td style="vertical-align:middle">
                  <span style="color:#ffffff;font-size:20px;font-weight:700;letter-spacing:0.08em">SOLARIS</span>
                  <span style="color:rgba(255,255,255,0.5);font-size:20px;font-weight:400;letter-spacing:0.08em"> WIRELESS</span>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- Gold bar -->
        <tr><td style="height:3px;background:linear-gradient(90deg,#C49A1A,#F5C200)"></td></tr>

        <!-- Body -->
        <tr>
          <td style="padding:40px 40px 32px">
            <h1 style="margin:0 0 16px;font-size:26px;font-weight:400;color:#0F1C2E;font-family:Georgia,'Times New Roman',serif;line-height:1.3">
              Thank you, ${d.firstName}.
            </h1>
            <p style="margin:0 0 20px;font-size:15px;color:#4A5568;line-height:1.75">
              We have received your enquiry and a member of the Solaris Wireless team will be in touch within <strong>one business day</strong>.
            </p>

            <!-- Summary card -->
            <table width="100%" cellpadding="0" cellspacing="0" style="background:#F7F9FC;border:1px solid #E2E8F0;border-radius:6px;margin:24px 0">
              <tr><td style="padding:20px 24px">
                <p style="margin:0 0 12px;font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#A0AEC0">Your Enquiry</p>
                <table cellpadding="0" cellspacing="0" width="100%">
                  <tr>
                    <td style="font-size:13px;color:#718096;padding:5px 0;width:130px;vertical-align:top">Area of Interest</td>
                    <td style="font-size:13px;color:#2D3748;padding:5px 0;font-weight:500">${d.interest}</td>
                  </tr>
                  <tr>
                    <td style="font-size:13px;color:#718096;padding:5px 0;vertical-align:top">Organisation</td>
                    <td style="font-size:13px;color:#2D3748;padding:5px 0">${d.organisation}</td>
                  </tr>
                </table>
              </td></tr>
            </table>

            <p style="margin:0 0 16px;font-size:15px;color:#4A5568;line-height:1.75">
              In the meantime, here is what Solaris Wireless offers:
            </p>

            <table width="100%" cellpadding="0" cellspacing="0">
              <tr>
                <td width="33%" style="padding:0 8px 0 0;vertical-align:top">
                  <table width="100%" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid #E2E8F0;border-radius:6px;border-top:3px solid #C49A1A">
                    <tr><td style="padding:16px">
                      <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#0F1C2E">Supply</p>
                      <p style="margin:0;font-size:12px;color:#718096;line-height:1.6">Global sourcing across 4 continents - mobile, laptops, IoT, Starlink and more.</p>
                    </td></tr>
                  </table>
                </td>
                <td width="33%" style="padding:0 4px;vertical-align:top">
                  <table width="100%" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid #E2E8F0;border-radius:6px;border-top:3px solid #C49A1A">
                    <tr><td style="padding:16px">
                      <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#0F1C2E">Provisioning</p>
                      <p style="margin:0;font-size:12px;color:#718096;line-height:1.6">OS flashing, SIM lock, carrier branding - every unit ready to activate.</p>
                    </td></tr>
                  </table>
                </td>
                <td width="33%" style="padding:0 0 0 8px;vertical-align:top">
                  <table width="100%" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid #E2E8F0;border-radius:6px;border-top:3px solid #C49A1A">
                    <tr><td style="padding:16px">
                      <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#0F1C2E">Fulfilment</p>
                      <p style="margin:0;font-size:12px;color:#718096;line-height:1.6">Direct-to-customer delivery, kitting and retail packaging worldwide.</p>
                    </td></tr>
                  </table>
                </td>
              </tr>
            </table>

            <p style="margin:28px 0 0;font-size:15px;color:#0F1C2E;font-weight:500">The Solaris Wireless Team</p>
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="background:#0F1C2E;padding:24px 40px">
            <p style="margin:0;font-size:12px;color:rgba(255,255,255,0.35);line-height:1.8">
              Solaris Wireless - Institutional Technology Supply<br>
              Miami, Florida &nbsp;&middot;&nbsp; Netherlands &nbsp;&middot;&nbsp; Dubai &nbsp;&middot;&nbsp; Hong Kong &nbsp;&middot;&nbsp; Singapore
            </p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

// ── Lead alert to the Solaris inbox ───────────────────────────────────────────────────
function notifyHtml(d) {
  const sheetUrl = `https://docs.google.com/spreadsheets/d/${process.env.SHEET_ID}`;
  return `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#F7F9FC;font-family:Arial,Helvetica,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#F7F9FC;padding:40px 0">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#fff;border-radius:8px;overflow:hidden;box-shadow:0 2px 16px rgba(0,0,0,0.08)">
        <tr><td style="background:#0F1C2E;padding:24px 32px">
          <span style="color:#F5C200;font-size:13px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase">New Lead - Solaris Wireless</span>
        </td></tr>
        <tr><td style="height:3px;background:linear-gradient(90deg,#C49A1A,#F5C200)"></td></tr>
        <tr><td style="padding:32px">
          <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #E2E8F0;border-radius:6px">
            <tr style="background:#F7F9FC"><td style="padding:12px 16px;font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#A0AEC0" colspan="2">Lead Details</td></tr>
            <tr><td style="padding:10px 16px;font-size:13px;color:#718096;border-top:1px solid #E2E8F0;width:140px">Name</td><td style="padding:10px 16px;font-size:13px;color:#2D3748;font-weight:600;border-top:1px solid #E2E8F0">${d.firstName} ${d.lastName}</td></tr>
            <tr><td style="padding:10px 16px;font-size:13px;color:#718096;border-top:1px solid #E2E8F0">Email</td><td style="padding:10px 16px;font-size:13px;color:#2D3748;border-top:1px solid #E2E8F0"><a href="mailto:${d.email}" style="color:#C49A1A">${d.email}</a></td></tr>
            <tr><td style="padding:10px 16px;font-size:13px;color:#718096;border-top:1px solid #E2E8F0">Phone</td><td style="padding:10px 16px;font-size:13px;color:#2D3748;border-top:1px solid #E2E8F0"><a href="tel:${d.phone.replace(/[^+\d]/g, '')}" style="color:#C49A1A">${d.phone}</a></td></tr>
            <tr><td style="padding:10px 16px;font-size:13px;color:#718096;border-top:1px solid #E2E8F0">Organisation</td><td style="padding:10px 16px;font-size:13px;color:#2D3748;border-top:1px solid #E2E8F0">${d.organisation}</td></tr>
            <tr><td style="padding:10px 16px;font-size:13px;color:#718096;border-top:1px solid #E2E8F0">Interest</td><td style="padding:10px 16px;font-size:13px;color:#2D3748;border-top:1px solid #E2E8F0">${d.interest}</td></tr>
            <tr><td style="padding:10px 16px;font-size:13px;color:#718096;border-top:1px solid #E2E8F0;vertical-align:top">Message</td><td style="padding:10px 16px;font-size:13px;color:#2D3748;border-top:1px solid #E2E8F0;line-height:1.6">${d.message}</td></tr>
          </table>
          <p style="margin:24px 0 0;text-align:center">
            <a href="${sheetUrl}" style="display:inline-block;background:#C49A1A;color:#fff;text-decoration:none;padding:12px 28px;border-radius:6px;font-size:13px;font-weight:700;letter-spacing:0.05em">View in Google Sheet</a>
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

// Plain-text versions (better inbox placement than HTML-only mail).
function notifyText(d) {
  return [
    'New lead - Solaris Wireless',
    '',
    `Name: ${d.firstName} ${d.lastName}`,
    `Email: ${d.email}`,
    `Phone: ${d.phone}`,
    `Organisation: ${d.organisation}`,
    `Interest: ${d.interest}`,
    '',
    d.message,
    '',
    'Reply to this email to answer the lead directly.',
  ].join('\n');
}

function leadReplyText(d) {
  return [
    `Thank you, ${d.firstName}.`,
    '',
    'We have received your enquiry and a member of the Solaris Wireless team will be in touch within one business day.',
    '',
    `Area of interest: ${d.interest}`,
    `Organisation: ${d.organisation}`,
    '',
    'You can reply to this email at any time.',
    '',
    'The Solaris Wireless Team',
  ].join('\n');
}

// ── Vercel serverless handler ─────────────────────────────────────────────
module.exports = async function handler(req, res) {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { firstName, lastName, organisation, email, phone, interest, message } = req.body || {};

    if (!firstName || !lastName || !email || !phone || !message) {
      return res.status(400).json({ success: false, error: 'Please fill in all required fields.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, error: 'Please provide a valid email address.' });
    }
    if (typeof phone !== 'string' || phone.replace(/\D/g, '').length < 7) {
      return res.status(400).json({ success: false, error: 'Please provide a valid phone number.' });
    }

    const d = {
      firstName:    clean(firstName),
      lastName:     clean(lastName),
      organisation: clean(organisation) || 'Not provided',
      email:        clean(email),
      phone:        clean(phone),
      interest:     clean(interest) || 'Not specified',
      message:      clean(message),
    };

    // Run all three in parallel. The lead alert to the Solaris inbox is the one
    // that matters: if it fails, the enquiry is lost, so we return 500 and the
    // form tells the visitor to email us directly. The sheet log and the
    // visitor's confirmation are best effort.
    const tasks = await Promise.allSettled([
      sendEmail({
        to: LEADS_INBOX,
        subject: `New lead: ${d.firstName} ${d.lastName} - ${d.interest}`,
        html: notifyHtml(d),
        text: notifyText(d),
        replyTo: d.email,
      }),
      sendEmail({
        to: d.email,
        subject: `Thank you for contacting Solaris Wireless, ${d.firstName}`,
        html: leadReplyHtml(d),
        text: leadReplyText(d),
        replyTo: LEADS_INBOX,
      }),
      logToSheet(d),
    ]);

    const labels = ['notify-email', 'lead-reply', 'sheets-log'];
    const failures = [];
    tasks.forEach((t, i) => {
      if (t.status === 'rejected') {
        failures.push(`${labels[i]}: ${t.reason && t.reason.message ? t.reason.message : t.reason}`);
      }
    });

    if (tasks[0].status === 'rejected') {
      console.error(`[${new Date().toISOString()}] Contact LEAD ALERT FAILED ${d.email}: ${failures.join(' | ')}`);
      return res.status(500).json({ success: false, error: 'Unable to process your enquiry. Please try again.' });
    }

    if (failures.length > 0) {
      console.warn(`[${new Date().toISOString()}] Contact partial fail ${d.email}: ${failures.join(' | ')}`);
    } else {
      console.log(`[${new Date().toISOString()}] Lead OK: ${d.firstName} ${d.lastName} <${d.email}>`);
    }

    return res.status(200).json({ success: true });

  } catch (err) {
    console.error('Contact handler error:', err && err.message ? err.message : err);
    res.status(500).json({ success: false, error: 'Unable to process your enquiry. Please try again.' });
  }
};
