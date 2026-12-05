// ═══════════════════════════════════════════════════════════════════════════════
// NOREN SHIPMENT EMAIL SERVICE
// Professional, branded transactional emails for every shipment stage.
// Uses the existing Resend-based sendMail() utility.
// ═══════════════════════════════════════════════════════════════════════════════

const { sendMail } = require('./mailService');

// ─── Brand tokens ──────────────────────────────────────────────────────────────
const BRAND = {
  name:    'NOREN',
  tagline: 'Premium Fashion Delivered',
  color:   '#0ea5e9',          // primary-500
  dark:    '#0369a1',          // primary-700
  accent:  '#f59e0b',          // amber
  site:    process.env.SITE_URL || 'https://www.norenfastion.shop',
  support: process.env.EMAIL_USER || 'support@norenfastion.shop',
  logo:    `${process.env.SITE_URL || 'https://www.norenfastion.shop'}/logo.png`,
  instagram: 'https://www.instagram.com/norenfashion',
};

// ─── Base HTML wrapper ─────────────────────────────────────────────────────────
const wrap = (title, body) => `
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${title}</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #f1f5f9; font-family: 'Inter', Arial, sans-serif; color: #1e293b; }
  .outer  { max-width: 600px; margin: 32px auto; background: #fff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 24px rgba(0,0,0,.08); }
  .header { background: linear-gradient(135deg, ${BRAND.color} 0%, ${BRAND.dark} 100%); padding: 36px 40px; text-align: center; }
  .header h1 { color: #fff; font-size: 28px; font-weight: 700; letter-spacing: -0.5px; }
  .header p  { color: rgba(255,255,255,.8); font-size: 13px; margin-top: 4px; }
  .badge  { display: inline-block; background: rgba(255,255,255,.18); color: #fff; border-radius: 20px; padding: 6px 18px; font-size: 13px; font-weight: 600; margin-top: 14px; letter-spacing: .5px; }
  .body   { padding: 36px 40px; }
  .greeting { font-size: 18px; font-weight: 600; margin-bottom: 8px; }
  .lead   { color: #64748b; font-size: 14px; line-height: 1.6; margin-bottom: 28px; }
  .info-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px 24px; margin-bottom: 24px; }
  .info-row { display: flex; justify-content: space-between; align-items: center; padding: 7px 0; border-bottom: 1px solid #e2e8f0; font-size: 14px; }
  .info-row:last-child { border-bottom: none; }
  .info-label { color: #64748b; font-weight: 500; }
  .info-value { font-weight: 600; color: #0f172a; text-align: right; max-width: 60%; }
  .status-pill { display: inline-block; padding: 4px 14px; border-radius: 20px; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .5px; }
  .cta-btn { display: block; width: fit-content; margin: 24px auto 0; background: linear-gradient(135deg, ${BRAND.color}, ${BRAND.dark}); color: #fff; padding: 14px 36px; border-radius: 50px; font-size: 15px; font-weight: 600; text-decoration: none; text-align: center; }
  .timeline { margin: 24px 0; }
  .tl-step { display: flex; align-items: flex-start; gap: 14px; margin-bottom: 16px; }
  .tl-dot-done  { width: 28px; height: 28px; border-radius: 50%; background: #22c55e; color: #fff; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; flex-shrink: 0; }
  .tl-dot-active{ width: 28px; height: 28px; border-radius: 50%; background: ${BRAND.color}; color: #fff; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; flex-shrink: 0; }
  .tl-dot-todo  { width: 28px; height: 28px; border-radius: 50%; background: #e2e8f0; color: #94a3b8; display: flex; align-items: center; justify-content: center; font-size: 13px; flex-shrink: 0; }
  .tl-label { font-size: 14px; }
  .tl-label strong { display: block; font-weight: 600; }
  .tl-label span   { color: #64748b; font-size: 12px; }
  .divider { border: none; border-top: 1px solid #e2e8f0; margin: 28px 0; }
  .footer  { background: #f8fafc; padding: 24px 40px; text-align: center; border-top: 1px solid #e2e8f0; }
  .footer p { color: #94a3b8; font-size: 12px; line-height: 1.8; }
  .footer a { color: ${BRAND.color}; text-decoration: none; }
  .social-row { margin: 12px 0 8px; }
  .social-row a { display: inline-block; margin: 0 6px; color: #64748b; font-size: 12px; text-decoration: none; }
  @media(max-width:600px){
    .outer{ margin: 0; border-radius: 0; }
    .header, .body, .footer { padding: 24px 20px; }
    .info-row { flex-direction: column; align-items: flex-start; gap: 2px; }
    .info-value { text-align: left; max-width: 100%; }
  }
</style>
</head>
<body>
<div class="outer">
  <div class="header">
    <h1>✦ NOREN</h1>
    <p>${BRAND.tagline}</p>
  </div>
  ${body}
  <div class="footer">
    <div class="social-row">
      <a href="${BRAND.site}">🌐 Website</a>
      <a href="${BRAND.instagram}">📸 Instagram</a>
      <a href="mailto:${BRAND.support}">✉ Support</a>
    </div>
    <p>
      NOREN Fashion · Premium Clothing Brand<br/>
      Questions? Email us at <a href="mailto:${BRAND.support}">${BRAND.support}</a><br/>
      © ${new Date().getFullYear()} NOREN. All rights reserved.
    </p>
  </div>
</div>
</body>
</html>`;

// ─── Helpers ───────────────────────────────────────────────────────────────────
const currency = (v) => `₹${parseFloat(v || 0).toLocaleString('en-IN')}`;
const fmtDate  = (d) => d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '—';
const statusPill = (label, bg = BRAND.color) =>
  `<span class="status-pill" style="background:${bg}20;color:${bg}">${label}</span>`;

const infoRow = (label, value) =>
  `<div class="info-row"><span class="info-label">${label}</span><span class="info-value">${value}</span></div>`;

const shipmentCard = (s) => `
<div class="info-card">
  ${infoRow('Shipment ID',    `<span style="font-family:monospace">${s.shipment_id || '—'}</span>`)}
  ${infoRow('Order ID',       `<span style="font-family:monospace">${s.order_id || '—'}</span>`)}
  ${infoRow('Tracking / AWB', `<span style="font-family:monospace">${s.tracking_number || 'Pending'}</span>`)}
  ${infoRow('Courier',        s.courier_name || 'Assigned on dispatch')}
  ${infoRow('Payment',        s.payment_method?.toUpperCase() === 'COD' ? `COD — ${currency(s.cod_amount)}` : 'Prepaid ✓')}
  ${infoRow('Est. Delivery',  fmtDate(s.estimated_delivery_date))}
</div>`;

const ctaBtn = (label, url) =>
  `<a class="cta-btn" href="${url}">${label}</a>`;

const trackUrl = (shipmentId) =>
  `${BRAND.site}/track?id=${shipmentId}`;

// ─── 1. Order Confirmed → Shipment Created ─────────────────────────────────────
const sendShipmentCreated = async (email, name, shipment) => {
  const subject = `Your order is being prepared — ${shipment.order_id}`;
  const html = wrap(subject, `
    <div class="body">
      <p class="greeting">Hi ${name},</p>
      <p class="lead">Great news! We've received your order and it's now being prepared for shipment.
        Our team is picking and packing your items with care. 🎁</p>
      ${shipmentCard(shipment)}
      <div class="timeline">
        <div class="tl-step">
          <div class="tl-dot-done">✓</div>
          <div class="tl-label"><strong>Order Confirmed</strong><span>Payment received</span></div>
        </div>
        <div class="tl-step">
          <div class="tl-dot-active">●</div>
          <div class="tl-label"><strong>Preparing Shipment</strong><span>Picking &amp; packing your items</span></div>
        </div>
        <div class="tl-step">
          <div class="tl-dot-todo">○</div>
          <div class="tl-label"><strong>Dispatched</strong><span>Handed over to courier</span></div>
        </div>
        <div class="tl-step">
          <div class="tl-dot-todo">○</div>
          <div class="tl-label"><strong>Delivered</strong><span>At your doorstep</span></div>
        </div>
      </div>
      ${ctaBtn('Track Your Order', trackUrl(shipment.shipment_id))}
    </div>`);
  return sendMail(email, subject, html);
};

// ─── 2. Packed & Ready ─────────────────────────────────────────────────────────
const sendShipmentPacked = async (email, name, shipment) => {
  const subject = `Your order is packed & ready to ship — ${shipment.order_id}`;
  const html = wrap(subject, `
    <div class="body">
      <p class="greeting">Hi ${name},</p>
      <p class="lead">Your order has been packed and is ready for courier pickup.
        It will be handed over to <strong>${shipment.courier_name || 'our courier partner'}</strong> very soon.</p>
      ${shipmentCard(shipment)}
      <div class="timeline">
        <div class="tl-step"><div class="tl-dot-done">✓</div><div class="tl-label"><strong>Order Confirmed</strong><span>Payment received</span></div></div>
        <div class="tl-step"><div class="tl-dot-done">✓</div><div class="tl-label"><strong>Packed</strong><span>Your items are securely packed</span></div></div>
        <div class="tl-step"><div class="tl-dot-active">●</div><div class="tl-label"><strong>Awaiting Pickup</strong><span>Courier pickup scheduled</span></div></div>
        <div class="tl-step"><div class="tl-dot-todo">○</div><div class="tl-label"><strong>Delivered</strong><span>At your doorstep</span></div></div>
      </div>
      ${ctaBtn('Track Your Order', trackUrl(shipment.shipment_id))}
    </div>`);
  return sendMail(email, subject, html);
};

// ─── 3. Dispatched / Picked Up ─────────────────────────────────────────────────
const sendShipmentDispatched = async (email, name, shipment) => {
  const subject = `Your order is on its way! 🚚 — ${shipment.order_id}`;
  const html = wrap(subject, `
    <div class="body">
      <p class="greeting">Hi ${name}, your order has been dispatched! 🎉</p>
      <p class="lead"><strong>${shipment.courier_name || 'Our courier'}</strong> has picked up your package.
        You can track it in real time using the tracking number below.</p>
      ${shipmentCard(shipment)}
      ${shipment.payment_method?.toUpperCase() === 'COD' ? `
      <div class="info-card" style="border-color:#fbbf24;background:#fffbeb">
        <p style="font-size:14px;color:#92400e"><strong>💰 Cash on Delivery:</strong>
          Please keep <strong>${currency(shipment.cod_amount)}</strong> ready for the delivery person.
          Exact change is appreciated.</p>
      </div>` : ''}
      <div class="timeline">
        <div class="tl-step"><div class="tl-dot-done">✓</div><div class="tl-label"><strong>Order Confirmed</strong></div></div>
        <div class="tl-step"><div class="tl-dot-done">✓</div><div class="tl-label"><strong>Packed</strong></div></div>
        <div class="tl-step"><div class="tl-dot-done">✓</div><div class="tl-label"><strong>Dispatched</strong><span>Handed to ${shipment.courier_name || 'courier'}</span></div></div>
        <div class="tl-step"><div class="tl-dot-active">●</div><div class="tl-label"><strong>In Transit</strong><span>On the way to you</span></div></div>
        <div class="tl-step"><div class="tl-dot-todo">○</div><div class="tl-label"><strong>Delivered</strong></div></div>
      </div>
      ${ctaBtn('Track Live', trackUrl(shipment.shipment_id))}
    </div>`);
  return sendMail(email, subject, html);
};

// ─── 4. Out for Delivery ───────────────────────────────────────────────────────
const sendOutForDelivery = async (email, name, shipment) => {
  const subject = `Out for delivery today! 📦 — ${shipment.order_id}`;
  const html = wrap(subject, `
    <div class="body">
      <p class="greeting">Hi ${name}, your package is out for delivery! 🛵</p>
      <p class="lead">Your NOREN order will be delivered <strong>today</strong>.
        Please ensure someone is available to receive it.
        The delivery person will contact you before arriving.</p>
      ${shipmentCard(shipment)}
      ${shipment.payment_method?.toUpperCase() === 'COD' ? `
      <div class="info-card" style="border-color:#ef4444;background:#fef2f2">
        <p style="font-size:14px;color:#991b1b"><strong>⚠️ COD Reminder:</strong>
          Please keep exactly <strong>${currency(shipment.cod_amount)}</strong> ready.
          We accept cash only — please do not pay more than the stated amount.</p>
      </div>` : ''}
      <div class="info-card" style="border-color:#22c55e;background:#f0fdf4">
        <p style="font-size:14px;color:#166534">📞 If you miss the delivery, the courier will reattempt.
          You can also contact <strong>${BRAND.support}</strong> for assistance.</p>
      </div>
      ${ctaBtn('Track Live', trackUrl(shipment.shipment_id))}
    </div>`);
  return sendMail(email, subject, html);
};

// ─── 5. Delivered ──────────────────────────────────────────────────────────────
const sendShipmentDelivered = async (email, name, shipment) => {
  const subject = `Your NOREN order has been delivered! ✅ — ${shipment.order_id}`;
  const html = wrap(subject, `
    <div class="body">
      <p class="greeting">Hi ${name}, your order has been delivered! 🎊</p>
      <p class="lead">We hope you love your new NOREN fashion pieces.
        Your package was successfully delivered on <strong>${fmtDate(shipment.delivered_at || new Date())}</strong>.</p>
      ${shipmentCard({ ...shipment, tracking_number: shipment.tracking_number || '—' })}
      <div class="info-card" style="border-color:${BRAND.color};background:#f0f9ff">
        <p style="font-size:14px;color:#075985">
          💬 <strong>Love your purchase?</strong> Leave a review — your feedback helps us serve you better!<br/><br/>
          🔄 <strong>Need a return?</strong> We accept returns within 7 days of delivery.
          Visit <a href="${BRAND.site}/returns" style="color:${BRAND.color}">${BRAND.site}/returns</a>
          or reply to this email.
        </p>
      </div>
      ${ctaBtn('Shop More at NOREN', BRAND.site)}
    </div>`);
  return sendMail(email, subject, html);
};

// ─── 6. Delivery Failed / Reattempt ───────────────────────────────────────────
const sendDeliveryFailed = async (email, name, shipment, attempt = 1) => {
  const subject = `Delivery attempt ${attempt} failed — ${shipment.order_id}`;
  const html = wrap(subject, `
    <div class="body">
      <p class="greeting">Hi ${name},</p>
      <p class="lead">We were unable to deliver your package on attempt ${attempt}.
        Our courier partner <strong>${shipment.courier_name || 'courier'}</strong> will reattempt delivery soon.
        Please ensure someone is available to receive it.</p>
      ${shipmentCard(shipment)}
      <div class="info-card" style="border-color:#ef4444;background:#fef2f2">
        <p style="font-size:14px;color:#991b1b">
          ⚠️ If delivery fails 3 times, the package will be returned to us (RTO).
          Please contact us immediately at <a href="mailto:${BRAND.support}" style="color:#dc2626">${BRAND.support}</a>
          to reschedule or update your delivery address.
        </p>
      </div>
      ${ctaBtn('Contact Support', `mailto:${BRAND.support}`)}
    </div>`);
  return sendMail(email, subject, html);
};

// ─── 7. RTO Initiated ──────────────────────────────────────────────────────────
const sendRTOInitiated = async (email, name, shipment) => {
  const subject = `Your order is being returned to us — ${shipment.order_id}`;
  const html = wrap(subject, `
    <div class="body">
      <p class="greeting">Hi ${name},</p>
      <p class="lead">Unfortunately, your package could not be delivered after multiple attempts
        and has been initiated for return to our warehouse (RTO).
        We're sorry for the inconvenience.</p>
      ${shipmentCard(shipment)}
      <div class="info-card">
        <p style="font-size:14px;color:#1e293b">
          <strong>What happens next?</strong><br/>
          Once we receive the package back at our warehouse, we will process a full refund
          to your original payment method within 3–5 business days.<br/><br/>
          If you paid COD, no charge has been deducted.
          If this was prepaid, your refund will be initiated automatically.
        </p>
      </div>
      ${ctaBtn('Contact Support', `mailto:${BRAND.support}`)}
    </div>`);
  return sendMail(email, subject, html);
};

// ─── 8. Return Request Received ────────────────────────────────────────────────
const sendReturnInitiated = async (email, name, shipment, returnId, reason) => {
  const subject = `Return request received — ${shipment.order_id}`;
  const html = wrap(subject, `
    <div class="body">
      <p class="greeting">Hi ${name},</p>
      <p class="lead">We've received your return request and our team is reviewing it.
        You'll hear back from us within 24–48 hours.</p>
      <div class="info-card">
        ${infoRow('Return ID',   `<span style="font-family:monospace">${returnId}</span>`)}
        ${infoRow('Order ID',    `<span style="font-family:monospace">${shipment.order_id}</span>`)}
        ${infoRow('Shipment ID', `<span style="font-family:monospace">${shipment.shipment_id}</span>`)}
        ${infoRow('Reason',      reason || 'Not specified')}
        ${infoRow('Status',      statusPill('Under Review', BRAND.accent))}
      </div>
      <div class="info-card" style="border-color:#22c55e;background:#f0fdf4">
        <p style="font-size:14px;color:#166534">
          📦 Please keep the original packaging if possible. Our team will arrange a pickup
          once your return is approved. Do not send the item back without approval.
        </p>
      </div>
      ${ctaBtn('View Return Status', BRAND.site)}
    </div>`);
  return sendMail(email, subject, html);
};

// ─── 9. Return Approved ────────────────────────────────────────────────────────
const sendReturnApproved = async (email, name, shipment, returnId) => {
  const subject = `Your return has been approved ✅ — ${returnId}`;
  const html = wrap(subject, `
    <div class="body">
      <p class="greeting">Hi ${name},</p>
      <p class="lead">Great news — your return request has been <strong>approved</strong>!
        Our team will arrange a pickup from your delivery address. Please keep the item
        in its original condition and packaging.</p>
      <div class="info-card">
        ${infoRow('Return ID',   returnId)}
        ${infoRow('Order ID',    shipment.order_id)}
        ${infoRow('Shipment ID', shipment.shipment_id)}
        ${infoRow('Status',      statusPill('Approved ✓', '#22c55e'))}
      </div>
      <div class="info-card">
        <p style="font-size:14px;color:#1e293b"><strong>Next steps:</strong><br/>
          1. Keep the product packed &amp; ready for pickup<br/>
          2. Our courier will contact you to schedule pickup<br/>
          3. Refund will be processed once we inspect the item (3–5 business days)
        </p>
      </div>
      ${ctaBtn('Contact Support', `mailto:${BRAND.support}`)}
    </div>`);
  return sendMail(email, subject, html);
};

// ─── 10. Shipment Cancelled ────────────────────────────────────────────────────
const sendShipmentCancelled = async (email, name, shipment, reason) => {
  const subject = `Your order shipment has been cancelled — ${shipment.order_id}`;
  const html = wrap(subject, `
    <div class="body">
      <p class="greeting">Hi ${name},</p>
      <p class="lead">Your shipment has been cancelled. We apologise for any inconvenience.
        If you paid online, your refund will be processed within 5–7 business days.</p>
      <div class="info-card">
        ${infoRow('Shipment ID',          shipment.shipment_id)}
        ${infoRow('Order ID',             shipment.order_id)}
        ${infoRow('Cancellation Reason',  reason || 'As requested')}
        ${infoRow('Status',               statusPill('Cancelled', '#ef4444'))}
      </div>
      ${ctaBtn('Shop Again at NOREN', BRAND.site)}
    </div>`);
  return sendMail(email, subject, html);
};

module.exports = {
  sendShipmentCreated,
  sendShipmentPacked,
  sendShipmentDispatched,
  sendOutForDelivery,
  sendShipmentDelivered,
  sendDeliveryFailed,
  sendRTOInitiated,
  sendReturnInitiated,
  sendReturnApproved,
  sendShipmentCancelled,
};
