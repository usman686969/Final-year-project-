/**
 * Email sending utility, used by the forgot-password flow.
 *
 * In production, set real SMTP credentials in .env (SMTP_HOST, SMTP_PORT,
 * SMTP_USER, SMTP_PASS) - for Gmail, use an "App Password", not your normal
 * login password (Google Account -> Security -> 2-Step Verification ->
 * App passwords).
 *
 * If no SMTP credentials are configured, this falls back to a free Ethereal
 * (https://ethereal.email) test inbox created on the fly - nothing actually
 * reaches a real inbox, but the console prints a preview URL where the sent
 * email can be viewed. This means the whole reset-password flow works out
 * of the box in development, with zero setup.
 */
const nodemailer = require("nodemailer");

let cachedTransporter = null;
let cachedIsEthereal = false;

const getTransporter = async () => {
  if (cachedTransporter) return { transporter: cachedTransporter, isEthereal: cachedIsEthereal };

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;

  if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
    cachedTransporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT) || 587,
      secure: Number(SMTP_PORT) === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });
    cachedIsEthereal = false;
    return { transporter: cachedTransporter, isEthereal: false };
  }

  // No real SMTP configured - spin up a free Ethereal test account so the
  // feature still works end-to-end during development/demos.
  const testAccount = await nodemailer.createTestAccount();
  cachedTransporter = nodemailer.createTransport({
    host: "smtp.ethereal.email",
    port: 587,
    secure: false,
    auth: { user: testAccount.user, pass: testAccount.pass },
  });
  cachedIsEthereal = true;
  console.log(`\n[sendEmail] No SMTP_* env vars set - using a temporary Ethereal test inbox (${testAccount.user}).`);
  console.log("[sendEmail] Set SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS in backend/.env to send real emails instead.\n");
  return { transporter: cachedTransporter, isEthereal: true };
};

/**
 * Sends an email. Returns { previewUrl } when it went through Ethereal
 * (dev mode), so the caller can hand that preview link back to the client -
 * handy for testing without a real inbox.
 */
const sendEmail = async ({ to, subject, html, text, replyTo }) => {
  const { transporter, isEthereal } = await getTransporter();

  const info = await transporter.sendMail({
    from: process.env.SMTP_FROM || '"Aurelius AI" <no-reply@aurelius-ai.local>',
    to,
    subject,
    text,
    html,
    ...(replyTo ? { replyTo } : {}),
  });

  const previewUrl = isEthereal ? nodemailer.getTestMessageUrl(info) : null;
  if (previewUrl) console.log(`[sendEmail] Preview the sent email here: ${previewUrl}`);

  return { previewUrl };
};

module.exports = sendEmail;
