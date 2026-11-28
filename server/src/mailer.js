// Optional email for security alerts. Works only when SMTP_* values are set in .env.
import nodemailer from 'nodemailer';

let transport = null;

function getTransport() {
  if (!process.env.SMTP_HOST || !process.env.ALERT_EMAIL_TO) return null;
  if (!transport) {
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  }
  return transport;
}

export async function sendMail(subject, text) {
  const t = getTransport();
  if (!t) return;
  try {
    await t.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to: process.env.ALERT_EMAIL_TO, subject, text });
  } catch (e) {
    console.error('alert email failed', e.message);
  }
}
