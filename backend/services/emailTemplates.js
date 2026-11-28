'use strict';
/**
 * NOREN Email Templates — centralised HTML builders
 * All templates share the same brand header/footer.
 */

const YEAR = new Date().getFullYear();
const SITE = process.env.FRONTEND_URL || 'https://www.norenfashion.shop';

const header = () => `
<div style="background:#1a1a18;padding:28px 40px;text-align:center">
  <div style="font-family:Georgia,serif;font-weight:600;font-size:26px;letter-spacing:0.35em;color:#faf9f7;text-transform:uppercase">NOREN</div>
  <div style="font-size:8px;letter-spacing:0.28em;color:#5a5750;margin-top:4px;text-transform:uppercase">Fashion House</div>
</div>`;

const footer = (unsubscribeNote = '') => `
<div style="padding:18px 40px 24px;text-align:center;border-top:1px solid #e6e0d8;margin-top:8px">
  <p style="color:#b8a898;font-size:11px;letter-spacing:0.06em;margin:0">© ${YEAR} NOREN. Timeless By Design.</p>
  <p style="color:#d1cdc8;font-size:10px;margin:6px 0 0">Questions? Contact us at <a href="mailto:supportnoren1@gmail.com" style="color:#c9a96e;text-decoration:none">supportnoren1@gmail.com</a></p>
  ${unsubscribeNote ? `<p style="color:#d1cdc8;font-size:10px;margin:4px 0 0">${unsubscribeNote}</p>` : ''}
</div>`;

const wrap = (bodyHtml, unsubscribeNote = '') => `
<div style="font-family:'Inter',Arial,sans-serif;max-width:560px;margin:auto;background:#faf9f7;padding:0">
  ${header()}
  <div style="padding:36px 40px 28px;border:1px solid #e6e0d8;border-top:none">${bodyHtml}</div>
  ${footer(unsubscribeNote)}
</div>`;

const badge = (label, color = '#c9a96e') =>
  `<p style="font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:${color};margin:0 0 12px">${label}</p>`;

const h2 = (text) =>
  `<h2 style="font-family:Georgia,serif;font-size:24px;font-weight:600;color:#1a1a18;margin:0 0 20px">${text}</h2>`;

const para = (text) =>
  `<p style="color:#5a5750;line-height:1.8;font-size:14px;margin-bottom:20px">${text}</p>`;

const infoBox = (rows) => `
<div style="background:#f5f0e8;padding:20px 24px;margin-bottom:24px;border-radius:2px">
  <table style="width:100%;font-size:13px;border-collapse:collapse">
    ${rows.map(([label, value]) => `
    <tr>
      <td style="color:#9e9a94;padding:5px 0;width:42%;vertical-align:top">${label}</td>
      <td style="color:#1a1a18;font-weight:500;padding:5px 0">${value}</td>
    </tr>`).join('')}
  </table>
</div>`;

const btn = (text, url) =>
  `<a href="${url}" style="display:inline-block;background:#1a1a18;color:#faf9f7;padding:14px 36px;text-decoration:none;font-size:11px;font-weight:600;letter-spacing:0.18em;text-transform:uppercase;margin-bottom:24px">${text}</a>`;

const otpBox = (otp) => `
<div style="background:#1a1a18;padding:24px;text-align:center;margin:24px 0;border-radius:2px">
  <p style="color:#b8a898;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;margin:0 0 10px">Your One-Time Password</p>
  <div style="font-family:Georgia,serif;font-size:40px;font-weight:700;letter-spacing:0.22em;color:#c9a96e">${otp}</div>
  <p style="color:#5a5750;font-size:11px;margin:10px 0 0">Valid for <strong style="color:#faf9f7">10 minutes</strong> · Do not share with anyone</p>
</div>`;

const divider = () => `<div style="height:1px;background:#e6e0d8;margin:24px 0"></div>`;

module.exports = {
  // ─────────────────────────────────────────────────────────────
  // AUTH: OTP for forgot-password / change-password verification
  // ─────────────────────────────────────────────────────────────
  forgotPasswordOTP: (name, otp) => wrap(`
    ${badge('Password Reset')}
    ${h2(`Hi ${name},`)}
    ${para('We received a request to reset your NOREN account password. Use the OTP below to verify your identity and set a new password.')}
    ${otpBox(otp)}
    ${para('If you did not request this, you can safely ignore this email. Your account remains secure.')}
    ${divider()}
    <p style="color:#b8a898;font-size:12px;margin:0">For security, never share your OTP with anyone — including NOREN support.</p>
  `),

  // ─────────────────────────────────────────────────────────────
  // ADMIN RECOVERY: OTP sent on behalf of user by admin
  // ─────────────────────────────────────────────────────────────
  adminRecoveryOTP: (name, otp, adminNote = '') => wrap(`
    ${badge('Account Recovery · Admin Assisted', '#c9a96e')}
    ${h2(`Hi ${name},`)}
    ${para('A NOREN support administrator has initiated a password reset on your behalf. Use the OTP below to regain access to your account.')}
    ${otpBox(otp)}
    ${adminNote ? `<div style="background:#fff7ed;border-left:3px solid #c9a96e;padding:14px 18px;margin-bottom:20px;border-radius:2px"><p style="color:#5a5750;font-size:13px;margin:0"><strong style="color:#1a1a18;">Note from support:</strong> ${adminNote}</p></div>` : ''}
    ${para('Use this OTP on the <a href="${process.env.FRONTEND_URL || \'https://www.norenfashion.shop\'}/forgot-password" style="color:#c9a96e">password reset page</a> to set your new password.')}
    ${divider()}
    <p style="color:#b8a898;font-size:12px;margin:0">If you did not request this, please contact us immediately at <a href="mailto:supportnoren1@gmail.com" style="color:#c9a96e">supportnoren1@gmail.com</a></p>
  `),

  // ─────────────────────────────────────────────────────────────
  // ADMIN RECOVERY: Magic recovery link sent by admin
  // ─────────────────────────────────────────────────────────────
  adminRecoveryLink: (name, recoveryUrl, expiresIn = '24 hours', adminNote = '') => wrap(`
    ${badge('Account Recovery Link', '#c9a96e')}
    ${h2(`Hi ${name},`)}
    ${para('A NOREN support administrator has generated a secure recovery link for your account. Click the button below to set a new password.')}
    ${adminNote ? `<div style="background:#fff7ed;border-left:3px solid #c9a96e;padding:14px 18px;margin-bottom:20px;border-radius:2px"><p style="color:#5a5750;font-size:13px;margin:0"><strong style="color:#1a1a18;">Note from support:</strong> ${adminNote}</p></div>` : ''}
    ${btn('Reset My Password', recoveryUrl)}
    <p style="color:#9e9a94;font-size:12px;margin-bottom:16px">Or copy this link: <span style="color:#1a1a18;word-break:break-all">${recoveryUrl}</span></p>
    ${infoBox([['Link expires in', expiresIn], ['Use only once', 'Yes — this link is single-use']])}
    ${divider()}
    <p style="color:#b8a898;font-size:12px;margin:0">If you did not request this, please contact us immediately at <a href="mailto:supportnoren1@gmail.com" style="color:#c9a96e">supportnoren1@gmail.com</a></p>
  `),

  // ─────────────────────────────────────────────────────────────
  // ADMIN RECOVERY: Recovery key delivered to user
  // ─────────────────────────────────────────────────────────────
  adminRecoveryKey: (name, recoveryKey, expiresAt, adminNote = '') => wrap(`
    ${badge('Account Recovery Key', '#c9a96e')}
    ${h2(`Hi ${name},`)}
    ${para('A NOREN support administrator has generated a one-time recovery key for your account. Use this key on the recovery page to access your account and set a new password.')}
    ${adminNote ? `<div style="background:#fff7ed;border-left:3px solid #c9a96e;padding:14px 18px;margin-bottom:20px;border-radius:2px"><p style="color:#5a5750;font-size:13px;margin:0"><strong style="color:#1a1a18;">Note from support:</strong> ${adminNote}</p></div>` : ''}
    <div style="background:#0f172a;padding:24px;text-align:center;margin:24px 0;border-radius:2px">
      <p style="color:#94a3b8;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;margin:0 0 10px">Your Recovery Key</p>
      <div style="font-family:monospace;font-size:18px;font-weight:700;letter-spacing:0.12em;color:#c9a96e;word-break:break-all;padding:0 10px">${recoveryKey}</div>
      <p style="color:#64748b;font-size:11px;margin:10px 0 0">Valid until <strong style="color:#faf9f7">${expiresAt}</strong> · Single use only</p>
    </div>
    ${btn('Use Recovery Key', `${process.env.FRONTEND_URL || 'https://www.norenfashion.shop'}/recover-account`)}
    ${divider()}
    <p style="color:#b8a898;font-size:12px;margin:0">Keep this key confidential. Never share it with anyone. If you did not request this, contact <a href="mailto:supportnoren1@gmail.com" style="color:#c9a96e">supportnoren1@gmail.com</a> immediately.</p>
  `),

  // ─────────────────────────────────────────────────────────────
  // ADMIN RECOVERY: Admin force-reset password notification
  // ─────────────────────────────────────────────────────────────
  adminForcedPasswordReset: (name, time, tempPassword = null, adminNote = '') => wrap(`
    ${badge('Security Notice · Password Reset by Admin', '#dc2626')}
    ${h2(`Hi ${name},`)}
    ${para(`Your NOREN account password was reset by a support administrator on <strong style="color:#1a1a18">${time} IST</strong>.`)}
    ${adminNote ? `<div style="background:#fff7ed;border-left:3px solid #c9a96e;padding:14px 18px;margin-bottom:20px;border-radius:2px"><p style="color:#5a5750;font-size:13px;margin:0"><strong style="color:#1a1a18;">Note from support:</strong> ${adminNote}</p></div>` : ''}
    ${tempPassword ? `
    <div style="background:#f5f0e8;padding:20px 24px;margin-bottom:24px;border-radius:2px;border-left:3px solid #c9a96e">
      <p style="color:#9e9a94;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;margin:0 0 8px">Temporary Password</p>
      <p style="font-family:monospace;font-size:18px;font-weight:700;color:#1a1a18;margin:0;letter-spacing:0.1em">${tempPassword}</p>
      <p style="color:#9e9a94;font-size:11px;margin:8px 0 0">Please change this immediately after logging in.</p>
    </div>` : ''}
    ${btn('Sign In Now', `${process.env.FRONTEND_URL || 'https://www.norenfashion.shop'}/login`)}
    ${divider()}
    <p style="color:#b8a898;font-size:12px;margin:0">If you did not request this reset or believe your account was accessed without your permission, contact us immediately at <a href="mailto:supportnoren1@gmail.com" style="color:#c9a96e">supportnoren1@gmail.com</a></p>
  `),

  // ─────────────────────────────────────────────────────────────
  // ADMIN RECOVERY: Recovery query submitted confirmation
  // ─────────────────────────────────────────────────────────────
  recoveryQueryConfirm: (name, ticketId, issueType) => wrap(`
    ${badge('Support Ticket Created')}
    ${h2(`Hi ${name},`)}
    ${para(`Your account recovery request has been received. Our support team will review it and reach out to you within 24 hours.`)}
    ${infoBox([
      ['Ticket ID', `#${ticketId}`],
      ['Issue Type', issueType],
      ['Status', 'Open — Under Review'],
      ['Contact', 'supportnoren1@gmail.com'],
    ])}
    ${para('Please keep an eye on your email for updates. You can also mention your Ticket ID when contacting support.')}
    ${divider()}
    <p style="color:#b8a898;font-size:12px;margin:0">Do not share your password or OTPs with anyone claiming to be NOREN support.</p>
  `),

  // ─────────────────────────────────────────────────────────────
  // AUTH: Password changed confirmation
  // ─────────────────────────────────────────────────────────────
  passwordChanged: (name, time) => wrap(`
    ${badge('Security Alert', '#dc2626')}
    ${h2(`Hi ${name},`)}
    ${para(`Your NOREN account password was successfully changed on <strong style="color:#1a1a18">${time} IST</strong>.`)}
    ${para('If you did not make this change, contact us immediately.')}
    ${btn('Contact Support', 'mailto:supportnoren1@gmail.com')}
  `),

  // ─────────────────────────────────────────────────────────────
  // SUBSCRIBE: Newsletter subscription confirmed — luxury brand welcome
  // ─────────────────────────────────────────────────────────────
  subscribeConfirm: (email, name) => {
    const firstName = name ? name.split(' ')[0] : null;
    const greeting  = firstName ? `Hi ${firstName},` : 'Hello,';
    const YEAR      = new Date().getFullYear();
    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Welcome to NOREN</title></head>
<body style="margin:0;padding:0;background:#f5f0e8;font-family:'Helvetica Neue',Arial,sans-serif;">

<!-- Outer wrapper -->
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f5f0e8;padding:40px 16px;">
<tr><td align="center">
<table width="100%" style="max-width:560px;" cellpadding="0" cellspacing="0">

  <!-- ── HEADER ── -->
  <tr><td style="background:#1a1a18;padding:36px 48px;text-align:center;">
    <div style="font-family:Georgia,serif;font-size:28px;font-weight:600;letter-spacing:0.38em;color:#faf9f7;text-transform:uppercase;line-height:1;">NOREN</div>
    <div style="width:40px;height:1px;background:#c9a96e;margin:12px auto 8px;"></div>
    <div style="font-size:9px;letter-spacing:0.32em;color:#5a5750;text-transform:uppercase;">Fashion House</div>
  </td></tr>

  <!-- ── HERO BAND ── -->
  <tr><td style="background:#c9a96e;padding:3px 0;"></td></tr>

  <!-- ── MAIN CONTENT ── -->
  <tr><td style="background:#faf9f7;padding:48px 48px 36px;border:1px solid #e6e0d8;border-top:none;">

    <!-- Badge -->
    <p style="font-size:10px;font-weight:600;letter-spacing:0.22em;text-transform:uppercase;color:#c9a96e;margin:0 0 20px;">
      You are now an Insider
    </p>

    <!-- Greeting -->
    <h1 style="font-family:Georgia,serif;font-size:28px;font-weight:600;color:#1a1a18;margin:0 0 20px;line-height:1.25;letter-spacing:-0.01em;">
      ${greeting}<br />
      <span style="font-style:italic;color:#c9a96e;">Welcome to NOREN.</span>
    </h1>

    <!-- Warm message -->
    <p style="font-size:15px;color:#5a5750;line-height:1.85;margin:0 0 24px;">
      You just joined something quiet, intentional and beautiful. The NOREN inner circle is where our most devoted customers experience the brand first — before anyone else.
    </p>
    <p style="font-size:15px;color:#5a5750;line-height:1.85;margin:0 0 32px;">
      We are so glad you are here.
    </p>

    <!-- What to expect box -->
    <table width="100%" cellpadding="0" cellspacing="0" style="background:#f5f0e8;border-left:3px solid #c9a96e;margin-bottom:32px;">
      <tr><td style="padding:24px 28px;">
        <p style="font-size:10px;font-weight:700;letter-spacing:0.2em;text-transform:uppercase;color:#9e9a94;margin:0 0 16px;">What awaits you</p>
        <table cellpadding="0" cellspacing="0">
          <tr>
            <td style="padding:6px 0;vertical-align:top;">
              <span style="display:inline-block;width:20px;color:#c9a96e;font-size:15px;">&#10022;</span>
            </td>
            <td style="padding:6px 0;font-size:14px;color:#2c2c29;line-height:1.6;">
              <strong style="color:#1a1a18;">Early Access</strong> — New drops reach you before they go live
            </td>
          </tr>
          <tr>
            <td style="padding:6px 0;vertical-align:top;">
              <span style="display:inline-block;width:20px;color:#c9a96e;font-size:15px;">&#10022;</span>
            </td>
            <td style="padding:6px 0;font-size:14px;color:#2c2c29;line-height:1.6;">
              <strong style="color:#1a1a18;">Exclusive Offers</strong> — Private sale access and subscriber-only codes
            </td>
          </tr>
          <tr>
            <td style="padding:6px 0;vertical-align:top;">
              <span style="display:inline-block;width:20px;color:#c9a96e;font-size:15px;">&#10022;</span>
            </td>
            <td style="padding:6px 0;font-size:14px;color:#2c2c29;line-height:1.6;">
              <strong style="color:#1a1a18;">Style Stories</strong> — Editorial content crafted for people who appreciate fashion
            </td>
          </tr>
          <tr>
            <td style="padding:6px 0;vertical-align:top;">
              <span style="display:inline-block;width:20px;color:#c9a96e;font-size:15px;">&#10022;</span>
            </td>
            <td style="padding:6px 0;font-size:14px;color:#2c2c29;line-height:1.6;">
              <strong style="color:#1a1a18;">No Noise</strong> — We email only when something is worth your time
            </td>
          </tr>
        </table>
      </td></tr>
    </table>

    <!-- Personal note -->
    <p style="font-size:14px;color:#5a5750;line-height:1.85;margin:0 0 36px;font-style:italic;border-top:1px solid #e6e0d8;padding-top:28px;">
      &ldquo;Every piece at NOREN is designed to make you feel something — confidence, grace, presence. Thank you for letting us into your inbox. We will treat it with the same care we put into every stitch.&rdquo;
    </p>
    <p style="font-size:13px;color:#9e9a94;margin:0 0 36px;">
      &mdash; The NOREN Team
    </p>

    <!-- CTA Button -->
    <table cellpadding="0" cellspacing="0" style="margin-bottom:32px;">
      <tr>
        <td style="background:#1a1a18;padding:15px 40px;">
          <a href="${SITE}" style="font-size:11px;font-weight:700;letter-spacing:0.2em;text-transform:uppercase;color:#faf9f7;text-decoration:none;white-space:nowrap;">
            Explore the Collection &rarr;
          </a>
        </td>
      </tr>
    </table>

    <!-- Subscribed email note -->
    <table width="100%" cellpadding="0" cellspacing="0" style="background:#f5f0e8;border-radius:2px;margin-bottom:8px;">
      <tr><td style="padding:14px 18px;">
        <p style="font-size:11px;color:#9e9a94;letter-spacing:0.1em;text-transform:uppercase;margin:0 0 4px;">Subscribed as</p>
        <p style="font-size:13px;color:#1a1a18;font-weight:500;margin:0;">${email}</p>
      </td></tr>
    </table>

  </td></tr>

  <!-- ── DIVIDER ── -->
  <tr><td style="background:#c9a96e;padding:1px 0;"></td></tr>

  <!-- ── FOOTER ── -->
  <tr><td style="background:#1a1a18;padding:28px 48px;text-align:center;">
    <p style="font-family:Georgia,serif;font-size:13px;color:#c9a96e;letter-spacing:0.18em;margin:0 0 12px;font-style:italic;">Timeless By Design.</p>
    <p style="font-size:11px;color:#3d3d39;letter-spacing:0.06em;margin:0 0 8px;">&copy; ${YEAR} NOREN. All Rights Reserved.</p>
    <p style="font-size:11px;color:#3d3d39;margin:0 0 16px;">
      Platform by <span style="color:#5a5750;">Dinesh Global Enterprise Private Limited</span>
    </p>
    <p style="font-size:10px;color:#2c2c29;margin:0;line-height:1.7;">
      You received this because you subscribed at norenfastion.shop<br />
      To unsubscribe, reply with &ldquo;UNSUBSCRIBE&rdquo; or email
      <a href="mailto:supportnoren1@gmail.com" style="color:#5a5750;text-decoration:none;">supportnoren1@gmail.com</a>
    </p>
  </td></tr>

</table>
</td></tr>
</table>

</body>
</html>`;
  },

  // ─────────────────────────────────────────────────────────────
  // EMPLOYEE: Welcome email with credentials
  // ─────────────────────────────────────────────────────────────
  employeeWelcome: (name, email, password, role, businessName) => wrap(`
    ${badge('Welcome to the Team', '#c9a96e')}
    ${h2(`Hi ${name},`)}
    ${para(`Your employee account at <strong style="color:#1a1a18">NOREN${businessName ? ' — ' + businessName : ''}</strong> has been created. Below are your login credentials. Please change your password after your first login.`)}
    ${infoBox([
      ['Full Name', name],
      ['Email', email],
      ['Temporary Password', `<code style="background:#e6e0d8;padding:2px 8px;font-size:13px;letter-spacing:0.08em;border-radius:2px">${password}</code>`],
      ['Role', role.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())],
    ])}
    ${btn('Sign In to Dashboard', SITE + '/login')}
    ${divider()}
    <p style="color:#b8a898;font-size:12px;margin:0">⚠️ For your security, change your password immediately after your first login. Never share your credentials.</p>
  `),

  // ─────────────────────────────────────────────────────────────
  // EMPLOYEE: Offer letter / Welcome letter
  // ─────────────────────────────────────────────────────────────
  employeeOfferLetter: (name, role, businessName, startDate) => {
    const today = new Date().toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' });
    return wrap(`
      ${badge('Offer Letter', '#c9a96e')}
      <p style="font-size:13px;color:#9e9a94;margin:0 0 20px">Date: ${today}</p>
      ${h2(`Dear ${name},`)}
      ${para(`We are delighted to extend this offer of employment to you for the position of <strong style="color:#1a1a18">${role.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}</strong> at <strong style="color:#1a1a18">NOREN Fashion${businessName ? ' — ' + businessName : ''}</strong>.`)}
      ${para(`Your joining date is confirmed as <strong style="color:#1a1a18">${startDate || today}</strong>. We believe your skills and experience will be a great asset to our team.`)}
      ${para('At NOREN, we are committed to building a culture of excellence, creativity, and inclusivity. We look forward to your contributions and to supporting your professional growth.')}
      ${infoBox([
        ['Position', role.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())],
        ['Organization', `NOREN Fashion${businessName ? ' — ' + businessName : ''}`],
        ['Joining Date', startDate || today],
      ])}
      ${para('Please confirm your acceptance by signing in to your dashboard and completing your onboarding steps.')}
      ${btn('Accept & Sign In', SITE + '/login')}
      ${divider()}
      <p style="color:#5a5750;font-size:13px;margin:0">Warmly,<br><strong>The NOREN Team</strong><br>Human Resources</p>
    `);
  },

  // ─────────────────────────────────────────────────────────────
  // INFLUENCER: Welcome / account created
  // ─────────────────────────────────────────────────────────────
  influencerWelcome: (name, email, password, commissionType, commissionRate) => wrap(`
    ${badge('Welcome, Influencer', '#c9a96e')}
    ${h2(`Hi ${name},`)}
    ${para('Congratulations! You have been onboarded as a NOREN Brand Ambassador. Your influencer account is now active.')}
    ${infoBox([
      ['Email', email],
      ['Temporary Password', `<code style="background:#e6e0d8;padding:2px 8px;font-size:13px;letter-spacing:0.08em;border-radius:2px">${password}</code>`],
      ['Commission Type', commissionType === 'percentage' ? 'Percentage' : 'Fixed'],
      ['Commission Rate', commissionType === 'percentage' ? `${commissionRate}%` : `₹${commissionRate} per order`],
    ])}
    ${btn('Go to Influencer Dashboard', SITE + '/influencer/dashboard')}
    ${divider()}
    <p style="color:#b8a898;font-size:12px;margin:0">Change your password after first login. Your unique tracking links will be available in your dashboard.</p>
  `),

  // ─────────────────────────────────────────────────────────────
  // INFLUENCER: Payout created / processed
  // ─────────────────────────────────────────────────────────────
  influencerPayout: (name, amount, status, conversionCount, payoutRef, txnRef) => {
    const statusMessages = {
      pending: { badge: 'Payout Initiated', color: '#9e9a94', msg: 'Your payout request has been initiated and is pending approval from the NOREN finance team.' },
      approved: { badge: 'Payout Approved', color: '#2563eb', msg: 'Great news! Your payout has been approved and is being processed.' },
      processing: { badge: 'Payout Processing', color: '#d97706', msg: 'Your payout is currently being processed. Funds will be credited shortly.' },
      paid: { badge: 'Payout Completed ✓', color: '#16a34a', msg: 'Your payout has been successfully processed. The funds have been transferred to your registered payment account.' },
      failed: { badge: 'Payout Failed', color: '#dc2626', msg: 'Unfortunately, your payout could not be processed. Please contact support or verify your payment details.' },
    };
    const s = statusMessages[status] || statusMessages.pending;
    const rows = [
      ['Amount', `<strong style="color:#1a1a18;font-size:16px">₹${Number(amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>`],
      ['Conversions Included', String(conversionCount)],
      ['Payout Reference', payoutRef || '—'],
    ];
    if (txnRef) rows.push(['Transaction Reference', txnRef]);
    return wrap(`
      ${badge(s.badge, s.color)}
      ${h2(`Hi ${name},`)}
      ${para(s.msg)}
      ${infoBox(rows)}
      ${btn('View Payout Details', SITE + '/influencer/payouts')}
      ${divider()}
      <p style="color:#b8a898;font-size:12px;margin:0">Questions about your payout? Reply to this email or contact supportnoren1@gmail.com</p>
    `);
  },

  // ─────────────────────────────────────────────────────────────
  // INFLUENCER: New commission earned
  // ─────────────────────────────────────────────────────────────
  influencerCommission: (name, commission, orderTotal, orderId, commissionStatus) => wrap(`
    ${badge('Commission Earned 🎉', '#16a34a')}
    ${h2(`Hi ${name},`)}
    ${para('A new order placed via your referral link has been attributed to you.')}
    ${infoBox([
      ['Order Reference', `#${orderId}`],
      ['Order Total', `₹${Number(orderTotal).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`],
      ['Your Commission', `<strong style="color:#16a34a;font-size:15px">₹${Number(commission).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>`],
      ['Status', commissionStatus.charAt(0).toUpperCase() + commissionStatus.slice(1)],
    ])}
    ${btn('View Conversions', SITE + '/influencer/conversions')}
  `),

  // ─────────────────────────────────────────────────────────────
  // INFLUENCER: Commission status updated
  // ─────────────────────────────────────────────────────────────
  influencerCommissionUpdate: (name, commission, orderId, oldStatus, newStatus) => wrap(`
    ${badge('Commission Update', newStatus === 'approved' ? '#16a34a' : newStatus === 'rejected' ? '#dc2626' : '#2563eb')}
    ${h2(`Hi ${name},`)}
    ${para(`Your commission for order <strong style="color:#1a1a18">#${orderId}</strong> has been updated.`)}
    ${infoBox([
      ['Commission Amount', `₹${Number(commission).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`],
      ['Previous Status', oldStatus.charAt(0).toUpperCase() + oldStatus.slice(1)],
      ['New Status', `<strong style="color:${newStatus === 'approved' ? '#16a34a' : newStatus === 'rejected' ? '#dc2626' : '#2563eb'}">${newStatus.charAt(0).toUpperCase() + newStatus.slice(1)}</strong>`],
    ])}
    ${btn('View in Dashboard', SITE + '/influencer/conversions')}
  `),

  // ─────────────────────────────────────────────────────────────
  // ORDER: Confirmation email (rich with item table)
  // ─────────────────────────────────────────────────────────────
  orderConfirm: (name, orderId, total, items, address) => {
    const rows = items.map(i => `
    <tr>
      <td style="padding:10px 14px;border-bottom:1px solid #e6e0d8;font-size:13px;color:#2c2c29">
        ${i.image_url ? `<img src="${i.image_url}" style="width:44px;height:44px;object-fit:cover;border-radius:2px;float:left;margin-right:10px;vertical-align:middle" />` : ''}
        ${i.title} ${i.size ? `<span style="color:#9e9a94;font-size:11px">(${i.size})</span>` : ''}
      </td>
      <td style="padding:10px 14px;border-bottom:1px solid #e6e0d8;text-align:center;color:#5a5750;font-size:13px">×${i.quantity}</td>
      <td style="padding:10px 14px;border-bottom:1px solid #e6e0d8;text-align:right;font-size:13px;color:#1a1a18;font-weight:500">₹${(i.price * i.quantity).toLocaleString('en-IN')}</td>
    </tr>`).join('');
    const addrStr = address ? `${address.address}, ${address.city}, ${address.state} – ${address.pincode}` : '';
    return wrap(`
      ${badge('Order Confirmed ✓', '#16a34a')}
      ${h2(`Hi ${name},`)}
      ${para('Your order has been confirmed. We are preparing your pieces with care.')}
      ${infoBox([['Order Reference', `<strong style="font-family:Georgia,serif;font-size:15px;letter-spacing:0.06em">#${orderId}</strong>`]])}
      <table style="width:100%;border-collapse:collapse;margin-bottom:20px">
        <thead>
          <tr style="background:#f5f0e8">
            <th style="padding:10px 14px;text-align:left;font-size:10px;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;color:#5a5750">Item</th>
            <th style="padding:10px 14px;text-align:center;font-size:10px;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;color:#5a5750">Qty</th>
            <th style="padding:10px 14px;text-align:right;font-size:10px;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;color:#5a5750">Price</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <div style="background:#f5f0e8;padding:14px 18px;margin-bottom:20px;display:flex;justify-content:space-between;align-items:center">
        <span style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#5a5750">Total Amount</span>
        <span style="font-size:20px;font-weight:700;color:#1a1a18;font-family:Georgia,serif">₹${Number(total).toLocaleString('en-IN')}</span>
      </div>
      ${addrStr ? infoBox([['Delivery To', addrStr]]) : ''}
      ${btn('Track Your Order', SITE + '/orders')}
    `);
  },

  // ─────────────────────────────────────────────────────────────
  // ORDER: Status update (shipped / delivered / cancelled)
  // ─────────────────────────────────────────────────────────────
  orderStatusUpdate: (name, orderId, status, trackingId, awb, trackingUrl) => {
    const statusConfig = {
      shipped:   { badge: 'Shipped 📦',   color: '#2563eb', msg: 'Great news! Your order has been dispatched and is on its way to you.' },
      delivered: { badge: 'Delivered ✓',  color: '#16a34a', msg: 'Your order has been delivered. We hope you love your new pieces from NOREN.' },
      cancelled: { badge: 'Order Cancelled', color: '#dc2626', msg: 'Your order has been cancelled. If you didn\'t request this or have questions, please contact our support team.' },
      confirmed: { badge: 'Order Confirmed ✓', color: '#16a34a', msg: 'Your order has been confirmed and is being prepared.' },
      processing:{ badge: 'Processing',   color: '#d97706', msg: 'Your order is currently being processed by our team.' },
    };
    const s = statusConfig[status] || statusConfig.processing;
    const rows = [['Order Reference', `#${orderId}`], ['Status', s.badge]];
    if (trackingId) rows.push(['Tracking ID', trackingId]);
    if (awb) rows.push(['AWB Number', awb]);
    const ctaUrl = trackingUrl || (SITE + '/orders');
    return wrap(`
      ${badge(s.badge, s.color)}
      ${h2(`Hi ${name},`)}
      ${para(s.msg)}
      ${infoBox(rows)}
      ${btn(trackingUrl ? 'Track Your Order' : 'View Order Details', ctaUrl)}
    `);
  },

  // ─────────────────────────────────────────────────────────────
  // PRODUCT: Email a product to customer(s)
  // ─────────────────────────────────────────────────────────────
  productEmail: (recipientName, product, message) => {
    const discountedPrice = product.discount_percent > 0
      ? Math.round(product.price * (1 - product.discount_percent / 100))
      : null;
    return wrap(`
      ${badge('Curated For You', '#c9a96e')}
      ${h2(product.title)}
      ${message ? para(message) : para('We thought you\'d love this piece from our latest NOREN collection.')}
      ${product.primary_image ? `
      <div style="text-align:center;margin-bottom:20px">
        <img src="${product.primary_image}" alt="${product.title}" style="max-width:280px;width:100%;height:auto;border-radius:2px;object-fit:cover" />
      </div>` : ''}
      ${infoBox([
        ['Category', product.category_name || '\u2014'],
        ['Price', discountedPrice
          ? `<span style="text-decoration:line-through;color:#9e9a94;margin-right:8px">\u20b9${Number(product.price).toLocaleString('en-IN')}</span><strong style="color:#16a34a">\u20b9${Number(discountedPrice).toLocaleString('en-IN')}</strong> <span style="background:#e6f4ea;color:#16a34a;font-size:10px;padding:2px 6px;border-radius:2px">${product.discount_percent}% OFF</span>`
          : `\u20b9${Number(product.price).toLocaleString('en-IN')}`
        ],
        ...(product.description ? [['Description', product.description.slice(0, 200) + (product.description.length > 200 ? '\u2026' : '')]] : []),
      ])}
      ${btn('View & Shop Now', SITE + '/product/' + product.id)}
      ${divider()}
      <p style="color:#b8a898;font-size:12px;margin:0">You received this because you are a valued NOREN customer. <a href="mailto:supportnoren1@gmail.com" style="color:#c9a96e;text-decoration:none">Unsubscribe</a></p>
    `, 'You received this because you are a NOREN customer');
  },

  // ─────────────────────────────────────────────────────────────
  // OFFER: General promotional email
  // ─────────────────────────────────────────────────────────────
  offerEmail: (name, subject, message, ctaText, ctaUrl, type) => {
    const typeConfig = {
      new_launch:  { badge: 'New Collection', color: '#c9a96e' },
      deal:        { badge: 'Special Deal',   color: '#16a34a' },
      offer:       { badge: 'Exclusive Offer',color: '#dc2626' },
      update:      { badge: 'Update',         color: '#2563eb' },
      custom:      { badge: 'From NOREN',     color: '#5a5750' },
    };
    const t = typeConfig[type] || typeConfig.custom;
    return wrap(`
      ${badge(t.badge, t.color)}
      ${h2(subject)}
      ${name ? para(`Hi ${name},`) : ''}
      <div style="color:#5a5750;line-height:1.9;font-size:14px;white-space:pre-wrap;margin-bottom:24px">${message}</div>
      ${btn(ctaText || 'Explore Now', ctaUrl || SITE)}
      ${divider()}
      <p style="color:#b8a898;font-size:12px;margin:0">You received this because you are subscribed to NOREN updates. <a href="mailto:supportnoren1@gmail.com" style="color:#c9a96e;text-decoration:none">Unsubscribe</a></p>
    `, 'You received this because you are subscribed to NOREN newsletters');
  },

  // ─────────────────────────────────────────────────────────────
  // POS INTEGRATION: Digital Invoice Receipt
  // ─────────────────────────────────────────────────────────────
  posInvoiceReceipt: (customerName, invoiceNumber, invoiceDate, total, items, qrUrl, invoiceUrl) => {
    const itemsHtml = items.map(item => `
      <tr>
        <td style="color:#5a5750;padding:8px 0;border-bottom:1px solid #f5f0e8">${item.name || item.productName || 'Item'}</td>
        <td style="color:#5a5750;padding:8px 12px;text-align:center;border-bottom:1px solid #f5f0e8">${item.qty || item.quantity || 1}</td>
        <td style="color:#1a1a18;font-weight:500;padding:8px 0;text-align:right;border-bottom:1px solid #f5f0e8">₹${(item.price || item.unitPrice || 0).toFixed(2)}</td>
      </tr>
    `).join('');

    return wrap(`
      ${badge('Digital Invoice Receipt')}
      ${h2(`Thank You, ${customerName}!`)}
      ${para('Your invoice has been generated successfully. View and download your digital invoice anytime using the link below.')}
      ${btn('View Digital Invoice', invoiceUrl)}
      <p style="color:#9e9a94;font-size:12px;margin-bottom:24px">Or scan the QR code on your printed receipt</p>
      ${infoBox([
        ['Invoice Number', `<strong>${invoiceNumber}</strong>`],
        ['Date', invoiceDate],
        ['Total Amount', `<strong style="color:#c9a96e;font-size:16px">₹${parseFloat(total || 0).toFixed(2)}</strong>`]
      ])}
      <div style="margin-bottom:24px">
        <p style="font-size:13px;font-weight:600;color:#1a1a18;margin:0 0 12px">Items Purchased:</p>
        <table style="width:100%;font-size:13px;border-collapse:collapse">
          <thead>
            <tr>
              <th style="color:#9e9a94;padding:8px 0;text-align:left;border-bottom:2px solid #e6e0d8">Item</th>
              <th style="color:#9e9a94;padding:8px 12px;text-align:center;border-bottom:2px solid #e6e0d8">Qty</th>
              <th style="color:#9e9a94;padding:8px 0;text-align:right;border-bottom:2px solid #e6e0d8">Price</th>
            </tr>
          </thead>
          <tbody>
            ${itemsHtml}
          </tbody>
        </table>
      </div>
      ${divider()}
      <p style="color:#b8a898;font-size:12px;margin:0">Your digital invoice is accessible 24/7. No login required — just click the link above or scan the QR code.</p>
    `);
  },

  // ─────────────────────────────────────────────────────────────
  // POS INTEGRATION: Payment Confirmation with Invoice Link
  // ─────────────────────────────────────────────────────────────
  posPaymentConfirmation: (customerName, invoiceNumber, paymentMode, amount, invoiceUrl) => wrap(`
    ${badge('Payment Confirmed')}
    ${h2(`Payment Received!`)}
    ${para(`Hi ${customerName}, we've received your payment successfully. Your invoice is ready to view.`)}
    ${infoBox([
      ['Invoice Number', `<strong>${invoiceNumber}</strong>`],
      ['Payment Method', paymentMode],
      ['Amount Paid', `<strong style="color:#28a745;font-size:16px">₹${parseFloat(amount || 0).toFixed(2)}</strong>`]
    ])}
    ${btn('View Invoice & Receipt', invoiceUrl)}
    ${divider()}
    <p style="color:#b8a898;font-size:12px;margin:0">Need help? Contact us at <a href="mailto:supportnoren1@gmail.com" style="color:#c9a96e">supportnoren1@gmail.com</a></p>
  `),

  // ─────────────────────────────────────────────────────────────
  // POS INTEGRATION: Invoice Summary for Admin/Manager
  // ─────────────────────────────────────────────────────────────
  posDailySalesSummary: (date, totalInvoices, totalRevenue, topItems, invoiceListUrl) => {
    const topItemsHtml = topItems.slice(0, 5).map((item, idx) => `
      <tr>
        <td style="color:#5a5750;padding:8px 0">${idx + 1}. ${item.name}</td>
        <td style="color:#1a1a18;font-weight:500;padding:8px 0;text-align:right">${item.quantity} units</td>
      </tr>
    `).join('');

    return wrap(`
      ${badge('Daily Sales Summary')}
      ${h2(`Sales Report: ${date}`)}
      ${para('Here\'s your daily sales summary from all POS devices:')}
      ${infoBox([
        ['Total Invoices', `<strong>${totalInvoices}</strong>`],
        ['Total Revenue', `<strong style="color:#28a745;font-size:18px">₹${parseFloat(totalRevenue || 0).toFixed(2)}</strong>`],
        ['Average Bill Value', `₹${(totalRevenue / totalInvoices).toFixed(2)}`]
      ])}
      <div style="margin-bottom:24px">
        <p style="font-size:13px;font-weight:600;color:#1a1a18;margin:0 0 12px">Top Selling Items:</p>
        <table style="width:100%;font-size:13px;border-collapse:collapse">
          ${topItemsHtml}
        </table>
      </div>
      ${btn('View All Invoices', invoiceListUrl)}
      ${divider()}
      <p style="color:#b8a898;font-size:12px;margin:0">This is an automated summary. View detailed analytics in your admin dashboard.</p>
    `);
  },
};
