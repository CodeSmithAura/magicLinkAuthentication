const nodemailer = require("nodemailer");

/**
 * Create a Nodemailer transporter.
 * In DEV_SKIP_EMAIL mode we just log the link — no real email sent.
 */
function createTransporter() {
  if (process.env.DEV_SKIP_EMAIL === "true") return null;

  return nodemailer.createTransport({
    host: process.env.EMAIL_HOST,
    port: Number(process.env.EMAIL_PORT) || 587,
    secure: process.env.EMAIL_SECURE === "true",
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });
}

/**
 * Build a nicely formatted HTML email body for the magic link.
 */
function buildEmailHTML(magicLink, expiryMinutes) {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Your Magic Link</title>
  <style>
    body { font-family: 'Segoe UI', Arial, sans-serif; background: #f5f5f5; margin: 0; padding: 0; }
    .wrapper { max-width: 520px; margin: 40px auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 24px rgba(0,0,0,0.08); }
    .header { background: linear-gradient(135deg, #0f0f0f 0%, #1a1a2e 100%); padding: 40px 40px 32px; text-align: center; }
    .header h1 { color: #ffffff; font-size: 28px; margin: 0; letter-spacing: -0.5px; }
    .header .icon { font-size: 48px; margin-bottom: 12px; display: block; }
    .body { padding: 36px 40px; }
    .body p { color: #444; font-size: 15px; line-height: 1.7; margin: 0 0 16px; }
    .btn-wrap { text-align: center; margin: 28px 0; }
    .btn { display: inline-block; background: #0f0f0f; color: #ffffff !important; text-decoration: none; padding: 14px 36px; border-radius: 8px; font-size: 15px; font-weight: 600; letter-spacing: 0.3px; }
    .expiry { background: #fff8e1; border-left: 3px solid #f59e0b; padding: 10px 14px; border-radius: 4px; font-size: 13px; color: #92400e; margin-top: 8px; }
    .footer { background: #f9f9f9; border-top: 1px solid #eee; padding: 20px 40px; text-align: center; font-size: 12px; color: #999; }
    .link-fallback { word-break: break-all; font-size: 12px; color: #888; margin-top: 12px; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <span class="icon">✨</span>
      <h1>Your Magic Link</h1>
    </div>
    <div class="body">
      <p>Hi there,</p>
      <p>Click the button below to sign in instantly — no password needed. This link is single-use and expires in <strong>${expiryMinutes} minutes</strong>.</p>
      <div class="btn-wrap">
        <a href="${magicLink}" class="btn">Sign In Now →</a>
      </div>
      <div class="expiry">⏱ This link expires in ${expiryMinutes} minutes and can only be used once.</div>
      <p class="link-fallback">If the button doesn't work, copy and paste this URL:<br/>${magicLink}</p>
    </div>
    <div class="footer">
      If you didn't request this, you can safely ignore this email.<br/>
      &copy; ${new Date().getFullYear()} Magic Auth Demo
    </div>
  </div>
</body>
</html>`;
}

/**
 * Send a magic link email.
 * @param {string} to  — recipient email
 * @param {string} magicLink  — full URL with token
 * @param {number} expiryMinutes
 */
async function sendMagicLinkEmail(to, magicLink, expiryMinutes = 15) {
  const devSkip = process.env.DEV_SKIP_EMAIL === "true";

  if (devSkip) {
    console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("📧 [DEV MODE] Magic link (not emailed):");
    console.log(`   To: ${to}`);
    console.log(`   Link: ${magicLink}`);
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
    return { devMode: true, magicLink };
  }

  const transporter = createTransporter();
  const info = await transporter.sendMail({
    from: process.env.EMAIL_FROM || '"Magic Auth" <noreply@example.com>',
    to,
    subject: "✨ Your Magic Sign-In Link",
    html: buildEmailHTML(magicLink, expiryMinutes),
    text: `Sign in here: ${magicLink}\n\nThis link expires in ${expiryMinutes} minutes and is single-use.`,
  });

  console.log(`[Email] Sent to ${to} — MessageId: ${info.messageId}`);
  return { messageId: info.messageId };
}

module.exports = { sendMagicLinkEmail };
