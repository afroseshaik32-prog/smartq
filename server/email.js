const nodemailer = require("nodemailer");

let transporter;
function isEmailConfigured() {
  return Boolean(process.env.GMAIL_USER?.trim() && process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, ""));
}

function getTransporter() {
  if (!isEmailConfigured()) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000,
      auth: {
        user: process.env.GMAIL_USER.trim(),
        // Google displays app passwords with spaces; SMTP expects the 16 characters only.
        pass: process.env.GMAIL_APP_PASSWORD.replace(/\s/g, ""),
      },
    });
  }
  return transporter;
}

async function sendEmail(to, subject, text) {
  if (!to) return false;
  try {
    const mailer = getTransporter();
    if (!mailer) { console.log("[Email] Skipped: Gmail credentials are not configured"); return false; }
    await mailer.sendMail({ from: `SmartQ <${process.env.GMAIL_USER.trim()}>`, to, subject, text });
    return true;
  } catch (err) {
    console.error(`[Email] Could not send to ${to}: ${err.message}`);
    return false;
  }
}

module.exports = { sendEmail, isEmailConfigured };
