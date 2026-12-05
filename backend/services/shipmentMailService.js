// ═══════════════════════════════════════════════════════════════════════════════
// NOREN SHIPMENT EMAIL SERVICE — Exact brand template
// ═══════════════════════════════════════════════════════════════════════════════

const { sendMail } = require('./mailService');

const SITE   = process.env.SITE_URL   || 'https://www.norenfastion.shop';
const PHONE  = '+91 91049 58505';
const SUPPORT_EMAIL = 'support@norenfastion.shop';
const TRACK_URL = `${SITE}/track`;

const currency = (v) => `₹${parseFloat(v || 0).toLocaleString('en-IN')}`;
const fmtDate  = (d) => d
  ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : '—';
const fmtDateShort = (d) => d
  ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  : '—';

// ─── Status pill ───────────────────────────────────────────────────────────────
const pill = (label, color = '#16a34a') =>
  `<span style="display:inline-block;padding:2px 10px;border-radius:12px;font-size:11px;font-weight:700;background:${color}20;color:${color};border:1px solid ${color}40">${label}</span>`;

// ─── Progress timeline steps ───────────────────────────────────────────────────
// states: done | active | todo
const progressBar = (steps) => {
  const total = steps.length;
  const cols  = steps.map((s, i) => {
    const dot = s.state === 'done'
      ? `<div style="width:32px;height:32px;border-radius:50%;background:#000;color:#fff;display:flex;align-items:center;justify-content:center;margin:0 auto 6px;font-size:14px">✓</div>`
      : s.state === 'active'
      ? `<div style="width:32px;height:32px;border-radius:50%;background:#333;color:#fff;display:flex;align-items:center;justify-content:center;margin:0 auto 6px;font-size:14px">${s.icon || '●'}</div>`
      : `<div style="width:32px;height:32px;border-radius:50%;background:#e5e7eb;color:#9ca3af;display:flex;align-items:center;justify-content:center;margin:0 auto 6px;font-size:14px">${s.icon || '○'}</div>`;
    const lineR = i < total - 1
      ? `<div style="position:absolute;top:16px;left:50%;width:100%;height:2px;background:${s.state === 'done' ? '#000' : '#e5e7eb'};z-index:0"></div>`
      : '';
    return `<td style="text-align:center;vertical-align:top;padding:0 4px;position:relative;width:${100/total}%">
      ${lineR}
      <div style="position:relative;z-index:1">${dot}</div>
      <div style="font-size:11px;font-weight:${s.state !== 'todo' ? '700' : '400'};color:${s.state !== 'todo' ? '#111' : '#9ca3af'}">${s.label}</div>
      ${s.time ? `<div style="font-size:10px;color:#6b7280;margin-top:2px">${s.time}</div>` : ''}
    </td>`;
  }).join('');
  return `<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:0"><tr>${cols}</tr></table>`;
};

// ─── Info row ─────────────────────────────────────────────────────────────────
const iRow = (label, value) =>
  `<tr><td style="padding:4px 0;font-size:13px;color:#6b7280;width:40%;vertical-align:top">${label}</td><td style="padding:4px 0;font-size:13px;color:#111;font-weight:500">: ${value}</td></tr>`;

// ─── Section heading ──────────────────────────────────────────────────────────
const secHead = (icon, title) =>
  `<p style="font-size:14px;font-weight:700;color:#111;margin:0 0 12px;display:flex;align-items:center;gap:8px">${icon} ${title}</p>`;

// ─── Master template wrapper ──────────────────────────────────────────────────
const masterWrap = ({ headerTitle, headerSub, headerText, ctaLabel, ctaUrl, heroImg, body }) => `
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${headerTitle}</title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif">
<table cellpadding="0" cellspacing="0" style="max-width:680px;margin:24px auto;width:100%">
  <tr><td>

  <!-- TOP NAV BAR -->
  <table cellpadding="0" cellspacing="0" style="width:100%;background:#fff;padding:12px 24px;border-bottom:1px solid #e5e7eb">
    <tr>
      <td style="font-size:22px;font-weight:800;letter-spacing:-1px;color:#111">NOREN</td>
      <td style="font-size:11px;color:#6b7280;padding-left:12px;border-left:1px solid #d1d5db">norenfastion.shop</td>
      <td style="text-align:right;font-size:11px;color:#6b7280">
        🎧 Need Help?<br/><strong style="color:#111;font-size:12px">${PHONE}</strong>
      </td>
    </tr>
  </table>

  <!-- HERO SECTION -->
  <table cellpadding="0" cellspacing="0" style="width:100%;background:#111;position:relative;overflow:hidden">
    <tr>
      <td style="padding:40px 36px;vertical-align:middle;width:55%">
        <h1 style="font-size:32px;font-weight:800;color:#fff;margin:0 0 10px;line-height:1.1">${headerTitle}</h1>
        <p style="font-size:14px;font-weight:600;color:#fff;margin:0 0 6px">${headerSub}</p>
        <p style="font-size:13px;color:#9ca3af;margin:0 0 24px;line-height:1.5">${headerText}</p>
        <a href="${ctaUrl}" style="display:inline-block;padding:12px 24px;border:2px solid #fff;color:#fff;font-size:13px;font-weight:600;text-decoration:none;border-radius:4px">${ctaLabel} →</a>
      </td>
      <td style="width:45%;vertical-align:bottom;text-align:right;padding:0">
        ${heroImg ? `<img src="${heroImg}" alt="NOREN" style="width:100%;max-width:280px;display:block;margin-left:auto" />` : `<div style="height:220px;background:linear-gradient(135deg,#1a1a1a,#333)"></div>`}
      </td>
    </tr>
  </table>

  <!-- MAIN CONTENT -->
  <table cellpadding="0" cellspacing="0" style="width:100%;background:#fff;padding:0">
    <tr><td style="padding:28px 32px">
      ${body}
    </td></tr>
  </table>

  <!-- FOOTER -->
  <table cellpadding="0" cellspacing="0" style="width:100%;background:#fff;border-top:1px solid #e5e7eb;margin-top:1px">
    <tr>
      <td style="padding:28px 32px">
        <table cellpadding="0" cellspacing="0" style="width:100%">
          <tr valign="top">
            <td style="width:30%;padding-right:20px">
              <p style="font-size:20px;font-weight:800;color:#111;margin:0 0 4px">NOREN</p>
              <p style="font-size:12px;color:#6b7280;margin:0;font-style:italic">Wear The Better You</p>
            </td>
            <td style="width:30%;padding-right:20px">
              <p style="font-size:12px;font-weight:700;color:#111;margin:0 0 8px">Quick Links</p>
              <p style="margin:0;line-height:1.9;font-size:12px;color:#374151">
                <a href="${SITE}/contact" style="color:#374151;text-decoration:none">Contact Us</a><br/>
                <a href="${SITE}/shipping-policy" style="color:#374151;text-decoration:none">Shipping Policy</a><br/>
                <a href="${SITE}/return-policy" style="color:#374151;text-decoration:none">Return &amp; Refund Policy</a>
              </p>
            </td>
            <td style="width:25%;padding-right:20px">
              <p style="font-size:12px;font-weight:700;color:#111;margin:0 0 8px">Support</p>
              <p style="font-size:12px;color:#374151;margin:0;line-height:1.9">
                ${SUPPORT_EMAIL}<br/>${PHONE}
              </p>
            </td>
            <td style="width:15%;text-align:right">
              <p style="font-size:12px;font-weight:700;color:#111;margin:0 0 8px">Follow Us</p>
              <div style="font-size:18px;line-height:2">
                <a href="https://instagram.com/norenfashion" style="text-decoration:none;color:#111;margin-right:6px">📸</a>
                <a href="https://youtube.com/@norenfashion" style="text-decoration:none;color:#111;margin-right:6px">▶</a>
                <a href="https://x.com/norenfashion" style="text-decoration:none;color:#111;margin-right:6px">𝕏</a>
                <a href="https://pinterest.com/norenfashion" style="text-decoration:none;color:#111">📌</a>
              </div>
            </td>
          </tr>
        </table>
        <div style="border-top:1px solid #e5e7eb;margin-top:20px;padding-top:14px;text-align:center;font-size:11px;color:#9ca3af">
          © ${new Date().getFullYear()} NOREN. All rights reserved. &nbsp;|&nbsp; norenfastion.shop
        </div>
      </td>
    </tr>
  </table>

  </td></tr>
</table>
</body>
</html>`;

// ─── Build order/shipment info block ─────────────────────────────────────────
const buildInfoBlock = (order, shipment) => `
  <!-- INFO CARDS -->
  <table cellpadding="0" cellspacing="0" style="width:100%;margin-bottom:24px;border-collapse:collapse">
    <tr valign="top">
      <!-- Customer Info -->
      <td style="width:48%;border:1px solid #e5e7eb;border-radius:8px;padding:16px;margin-right:16px">
        ${secHead('👤', 'Customer Information')}
        <table cellpadding="0" cellspacing="0" style="width:100%">
          ${iRow('Name',       order.full_name   || '—')}
          ${iRow('Email',      order.email       || '—')}
          ${iRow('Phone',      order.mobile      || '—')}
          ${iRow('Customer ID',order.user_code   || order.user_id ? `NOREN${String(order.user_id).padStart(6,'0')}` : '—')}
        </table>
        <p style="font-size:12px;color:#6b7280;margin:10px 0 4px;font-weight:600">Billing Address</p>
        <p style="font-size:12px;color:#374151;margin:0;line-height:1.6">${order.address || '—'}, ${order.city || ''}, ${order.state || ''} — ${order.pincode || ''}, India</p>
      </td>
      <td style="width:4%"></td>
      <!-- Order Info -->
      <td style="width:48%;border:1px solid #e5e7eb;border-radius:8px;padding:16px">
        ${secHead('📋', 'Order Information')}
        <table cellpadding="0" cellspacing="0" style="width:100%">
          ${iRow('Order ID',       `<strong>#${order.order_id || '—'}</strong>`)}
          ${iRow('Invoice ID',     order.invoice_id || `INV${order.order_id || '—'}`)}
          ${iRow('Shipment ID',    `<strong>${shipment.shipment_id || '—'}</strong>`)}
          ${iRow('Tracking ID',    shipment.tracking_number  || 'Pending')}
          ${iRow('AWB Number',     shipment.awb_number || shipment.tracking_number || 'Pending')}
          <tr><td colspan="2" style="padding:6px 0"><hr style="border:none;border-top:1px solid #f3f4f6;margin:0"/></td></tr>
          ${iRow('Order Date',     fmtDate(order.created_at || order.order_date))}
          ${iRow('Payment ID',     order.razorpay_payment_id || order.payment_id || '—')}
          ${iRow('Transaction ID', order.razorpay_payment_id || order.transaction_id || '—')}
          ${iRow('Courier',        shipment.courier_name || 'Assigned on dispatch')}
          ${iRow('Order Status',   pill(order.status || 'Processing', '#2563eb'))}
          ${iRow('Payment Status', pill(order.payment_status === 'paid' ? 'Paid' : (order.payment_status || 'Pending'), order.payment_status === 'paid' ? '#16a34a' : '#d97706'))}
        </table>
      </td>
    </tr>
  </table>`;

// ─── Products block ───────────────────────────────────────────────────────────
const buildProductsBlock = (items = []) => {
  if (!items.length) return '';
  const rows = items.map(item => `
    <tr style="border-bottom:1px solid #f3f4f6">
      <td style="padding:14px 0">
        <div style="display:flex;align-items:center;gap:12px">
          ${item.image_url ? `<img src="${item.image_url}" width="60" height="60" style="border-radius:6px;object-fit:cover" />` : `<div style="width:60px;height:60px;background:#f3f4f6;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:20px">👕</div>`}
          <div>
            <p style="font-size:14px;font-weight:700;color:#111;margin:0 0 3px">${item.title || item.product_title || '—'}</p>
            <p style="font-size:12px;color:#6b7280;margin:0">SKU: ${item.sku || item.product_sku || '—'} &nbsp;|&nbsp; Size: ${item.size || '—'} &nbsp;|&nbsp; Qty: ${item.quantity}</p>
          </div>
        </div>
      </td>
      <td style="padding:14px 8px;text-align:right;vertical-align:middle">
        ${item.original_price ? `<span style="font-size:13px;color:#9ca3af;text-decoration:line-through">₹${parseFloat(item.original_price).toLocaleString('en-IN')}</span>` : ''}
        ${item.discount_amount ? `<span style="font-size:13px;color:#ef4444;margin-left:6px">-₹${parseFloat(item.discount_amount).toLocaleString('en-IN')}</span>` : ''}
        <p style="font-size:15px;font-weight:700;color:#111;margin:4px 0 0">${currency(item.price || item.unit_price)}</p>
      </td>
    </tr>`).join('');

  return `
  <div style="border:1px solid #e5e7eb;border-radius:8px;padding:16px;margin-bottom:24px">
    ${secHead('📦', 'Products in Your Order')}
    <table cellpadding="0" cellspacing="0" style="width:100%">
      ${rows}
    </table>
  </div>`;
};

// ─── Payment + Price block ────────────────────────────────────────────────────
const buildPaymentBlock = (order) => `
  <table cellpadding="0" cellspacing="0" style="width:100%;margin-bottom:24px;border-collapse:collapse">
    <tr valign="top">
      <td style="width:48%;border:1px solid #e5e7eb;border-radius:8px;padding:16px">
        ${secHead('💳', 'Payment Information')}
        <table cellpadding="0" cellspacing="0" style="width:100%">
          ${iRow('Payment Method',   (order.payment_method || 'COD').toUpperCase())}
          ${iRow('Payment Status',   pill(order.payment_status === 'paid' ? 'Paid' : 'Pending', order.payment_status === 'paid' ? '#16a34a' : '#d97706'))}
          ${iRow('Transaction ID',   order.razorpay_payment_id || order.transaction_id || '—')}
          ${iRow('Payment Date',     fmtDate(order.payment_date || order.updated_at))}
          ${iRow('Amount Paid',      `<strong>${currency(order.total)}</strong>`)}
        </table>
      </td>
      <td style="width:4%"></td>
      <td style="width:48%;border:1px solid #e5e7eb;border-radius:8px;padding:16px">
        ${secHead('🧾', 'Price Breakdown')}
        <table cellpadding="0" cellspacing="0" style="width:100%">
          ${iRow('Subtotal',         currency(order.subtotal || order.total))}
          ${parseFloat(order.discount_amount) > 0 ? iRow('Discount', `<span style="color:#ef4444">-${currency(order.discount_amount)}</span>`) : ''}
          ${iRow('Shipping Charges', order.shipping_charges > 0 ? currency(order.shipping_charges) : '<span style="color:#16a34a">₹0 FREE</span>')}
          ${order.tax_amount > 0 ? iRow('GST (18%)', currency(order.tax_amount)) : ''}
        </table>
        <div style="border-top:2px solid #111;margin-top:10px;padding-top:10px">
          <table cellpadding="0" cellspacing="0" style="width:100%">
            <tr>
              <td style="font-size:15px;font-weight:700;color:#111">Grand Total</td>
              <td style="text-align:right;font-size:15px;font-weight:800;color:#111">: ${currency(order.total)}</td>
            </tr>
          </table>
        </div>
      </td>
    </tr>
  </table>`;

// ─── Shipment tracking block ──────────────────────────────────────────────────
const buildTrackingBlock = (shipment, currentStep, order) => {
  // steps: 0=placed, 1=packed, 2=shipped, 3=in_transit, 4=out_for_delivery, 5=delivered
  const stepMap = [
    { key: 0, label: 'Order Placed',    icon: '✓', time: fmtDate(order.created_at) },
    { key: 1, label: 'Packed',          icon: '✓', time: fmtDate(shipment.packed_at) },
    { key: 2, label: 'Shipped',         icon: '✓', time: fmtDate(shipment.shipped_at || shipment.picked_up_at) },
    { key: 3, label: 'In Transit',      icon: '🚚', time: null },
    { key: 4, label: 'Out for Delivery',icon: '📍', time: null },
    { key: 5, label: 'Delivered',       icon: '✓', time: fmtDate(shipment.delivered_at) },
  ];

  const dots = stepMap.map(step => {
    let state = 'todo';
    if (step.key < currentStep) state = 'done';
    else if (step.key === currentStep) state = 'active';
    return `
      <td style="text-align:center;vertical-align:top;position:relative;padding:0 2px">
        ${step.key < stepMap.length - 1 ? `<div style="position:absolute;top:14px;left:50%;width:100%;height:2px;background:${state === 'done' ? '#111' : '#e5e7eb'};z-index:0"></div>` : ''}
        <div style="position:relative;z-index:1;width:28px;height:28px;border-radius:50%;background:${state === 'done' ? '#111' : state === 'active' ? '#374151' : '#e5e7eb'};color:${state !== 'todo' ? '#fff' : '#9ca3af'};margin:0 auto 4px;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;line-height:28px;text-align:center">${state !== 'todo' ? '✓' : '○'}</div>
        <p style="font-size:10px;font-weight:${state !== 'todo' ? '700' : '400'};color:${state !== 'todo' ? '#111' : '#9ca3af'};margin:0">${step.label}</p>
        ${step.time && step.time !== '—' ? `<p style="font-size:9px;color:#6b7280;margin:2px 0 0">${step.time}</p>` : ''}
      </td>`;
  }).join('');

  const statusLabel = {
    0: 'Order Placed', 1: 'Packed', 2: 'Shipped', 3: 'In Transit',
    4: 'Out for Delivery', 5: 'Delivered',
  }[currentStep] || 'Processing';

  return `
  <div style="border:1px solid #e5e7eb;border-radius:8px;padding:16px;margin-bottom:24px">
    ${secHead('🚚', 'Shipment Tracking')}
    <table cellpadding="0" cellspacing="0" style="width:100%;margin-bottom:16px">
      <tr valign="top">
        <td style="width:50%">
          <table cellpadding="0" cellspacing="0">
            ${iRow('Shipment ID',    shipment.shipment_id || '—')}
            ${iRow('Courier Partner', shipment.courier_name || 'Assigned soon')}
            ${iRow('AWB Number',    shipment.tracking_number || 'Pending')}
          </table>
        </td>
        <td style="width:25%;text-align:center;vertical-align:middle">
          <p style="font-size:11px;color:#6b7280;margin:0 0 4px">Current Status</p>
          ${pill(statusLabel, '#2563eb')}
          ${shipment.estimated_delivery_date ? `<p style="font-size:11px;color:#6b7280;margin:6px 0 2px">Expected Delivery</p><p style="font-size:13px;font-weight:700;color:#111;margin:0">${fmtDateShort(shipment.estimated_delivery_date)}</p>` : ''}
        </td>
        <td style="width:25%;text-align:right;vertical-align:middle">
          <a href="${TRACK_URL}?id=${shipment.shipment_id}" style="display:inline-block;background:#111;color:#fff;padding:10px 18px;border-radius:6px;font-size:12px;font-weight:700;text-decoration:none">Track Your Order →</a>
          <p style="font-size:10px;color:#9ca3af;margin:6px 0 0">or visit: tracking.norenfastion.shop</p>
        </td>
      </tr>
    </table>
    <!-- Progress bar -->
    <div style="background:#f9fafb;border-radius:8px;padding:16px">
      <table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse">
        <tr>${dots}</tr>
      </table>
    </div>
  </div>`;
};

// ═══════════════════════════════════════════════════════════════════════════════
// 1. ORDER CONFIRMED / SHIPMENT CREATED
// ═══════════════════════════════════════════════════════════════════════════════
const sendShipmentCreated = async (email, name, shipment, order = {}) => {
  const subject = `Order Confirmed — #${order.order_id || shipment.order_id}`;

  const progressSteps = [
    { label: 'Order Placed',     state: 'done',   icon: '✓', time: fmtDate(order.created_at) },
    { label: 'Payment Confirmed',state: 'done',   icon: '✓', time: fmtDate(order.created_at) },
    { label: 'Processing',       state: 'active', icon: '📦', time: fmtDate(new Date()) },
    { label: 'Shipped',          state: 'todo',   icon: '🚚', time: null },
    { label: 'Out for Delivery', state: 'todo',   icon: '📍', time: null },
    { label: 'Delivered',        state: 'todo',   icon: '✓', time: null },
  ];

  const mergedShipment = { ...shipment, courier_name: shipment.courier_name || 'Assigned on dispatch' };
  const mergedOrder    = { ...order, full_name: name, email };

  const body = `
    <!-- PROGRESS BAR -->
    <div style="margin-bottom:28px;background:#f9fafb;border-radius:8px;padding:16px">
      ${progressBar(progressSteps)}
    </div>
    ${buildInfoBlock(mergedOrder, mergedShipment)}
    ${order.items ? buildProductsBlock(order.items) : ''}
    ${buildPaymentBlock(mergedOrder)}
    ${buildTrackingBlock(mergedShipment, 0, mergedOrder)}`;

  const html = masterWrap({
    headerTitle: 'Order Confirmed',
    headerSub:   'Thank you for shopping with NOREN.',
    headerText:  'Your order has been successfully placed and is now being processed.',
    ctaLabel:    'Track Your Order',
    ctaUrl:      `${TRACK_URL}?id=${mergedShipment.shipment_id}`,
    heroImg:     null,
    body,
  });

  return sendMail(email, subject, html);
};

// ═══════════════════════════════════════════════════════════════════════════════
// 2. PACKED & READY
// ═══════════════════════════════════════════════════════════════════════════════
const sendShipmentPacked = async (email, name, shipment, order = {}) => {
  const subject = `Your Order is Packed & Ready to Ship — #${order.order_id || shipment.order_id}`;

  const mergedShipment = { ...shipment };
  const mergedOrder    = { ...order, full_name: name, email };

  const progressSteps = [
    { label: 'Order Placed',     state: 'done',   icon: '✓', time: fmtDate(order.created_at) },
    { label: 'Payment Confirmed',state: 'done',   icon: '✓', time: null },
    { label: 'Packed',           state: 'done',   icon: '✓', time: fmtDate(shipment.packed_at) },
    { label: 'Shipped',          state: 'active', icon: '🚚', time: null },
    { label: 'Out for Delivery', state: 'todo',   icon: '📍', time: null },
    { label: 'Delivered',        state: 'todo',   icon: '✓', time: null },
  ];

  const body = `
    <div style="margin-bottom:28px;background:#f9fafb;border-radius:8px;padding:16px">
      ${progressBar(progressSteps)}
    </div>
    ${buildInfoBlock(mergedOrder, mergedShipment)}
    ${buildPaymentBlock(mergedOrder)}
    ${buildTrackingBlock(mergedShipment, 1, mergedOrder)}`;

  const html = masterWrap({
    headerTitle: 'Your Order is Packed!',
    headerSub:   'Get ready — your NOREN order is on its way soon.',
    headerText:  `Your order has been packed and is awaiting courier pickup.`,
    ctaLabel:    'Track Your Order',
    ctaUrl:      `${TRACK_URL}?id=${shipment.shipment_id}`,
    heroImg:     null,
    body,
  });

  return sendMail(email, subject, html);
};

// ═══════════════════════════════════════════════════════════════════════════════
// 3. DISPATCHED / PICKED UP BY COURIER
// ═══════════════════════════════════════════════════════════════════════════════
const sendShipmentDispatched = async (email, name, shipment, order = {}) => {
  const subject = `Your Order is On Its Way! 🚚 — #${order.order_id || shipment.order_id}`;

  const mergedShipment = { ...shipment };
  const mergedOrder    = { ...order, full_name: name, email };

  const progressSteps = [
    { label: 'Order Placed',     state: 'done', icon: '✓', time: fmtDate(order.created_at) },
    { label: 'Payment Confirmed',state: 'done', icon: '✓', time: null },
    { label: 'Packed',           state: 'done', icon: '✓', time: fmtDate(shipment.packed_at) },
    { label: 'Shipped',          state: 'done', icon: '✓', time: fmtDate(shipment.shipped_at || shipment.picked_up_at) },
    { label: 'In Transit',       state: 'active', icon: '🚚', time: null },
    { label: 'Delivered',        state: 'todo', icon: '✓', time: null },
  ];

  const codNote = shipment.payment_method === 'cod' ? `
    <div style="border:1px solid #fbbf24;background:#fffbeb;border-radius:8px;padding:14px;margin-bottom:20px">
      <p style="font-size:13px;color:#92400e;margin:0"><strong>💰 Cash on Delivery Reminder</strong><br/>
      Please keep <strong>${currency(shipment.cod_amount)}</strong> ready for the delivery person. Exact change is appreciated.</p>
    </div>` : '';

  const body = `
    <div style="margin-bottom:28px;background:#f9fafb;border-radius:8px;padding:16px">
      ${progressBar(progressSteps)}
    </div>
    ${codNote}
    ${buildInfoBlock(mergedOrder, mergedShipment)}
    ${buildPaymentBlock(mergedOrder)}
    ${buildTrackingBlock(mergedShipment, 3, mergedOrder)}`;

  const html = masterWrap({
    headerTitle: 'Your Order is On Its Way!',
    headerSub:   'Your NOREN order has been dispatched.',
    headerText:  `${shipment.courier_name || 'Our courier'} has picked up your package and it's heading to you.`,
    ctaLabel:    'Track Your Order',
    ctaUrl:      `${TRACK_URL}?id=${shipment.shipment_id}`,
    heroImg:     null,
    body,
  });

  return sendMail(email, subject, html);
};

// ═══════════════════════════════════════════════════════════════════════════════
// 4. OUT FOR DELIVERY
// ═══════════════════════════════════════════════════════════════════════════════
const sendOutForDelivery = async (email, name, shipment, order = {}) => {
  const subject = `Out for Delivery Today! 📦 — #${order.order_id || shipment.order_id}`;

  const mergedShipment = { ...shipment };
  const mergedOrder    = { ...order, full_name: name, email };

  const progressSteps = [
    { label: 'Order Placed',     state: 'done',   icon: '✓', time: fmtDate(order.created_at) },
    { label: 'Payment Confirmed',state: 'done',   icon: '✓' },
    { label: 'Packed',           state: 'done',   icon: '✓' },
    { label: 'Shipped',          state: 'done',   icon: '✓' },
    { label: 'Out for Delivery', state: 'active', icon: '📍', time: fmtDate(new Date()) },
    { label: 'Delivered',        state: 'todo',   icon: '✓' },
  ];

  const codNote = shipment.payment_method === 'cod' ? `
    <div style="border:1px solid #ef4444;background:#fef2f2;border-radius:8px;padding:14px;margin-bottom:20px">
      <p style="font-size:13px;color:#991b1b;margin:0"><strong>⚠️ COD Reminder</strong><br/>
      Please keep exactly <strong>${currency(shipment.cod_amount)}</strong> ready. We accept cash only.</p>
    </div>` : '';

  const body = `
    <div style="margin-bottom:28px;background:#f9fafb;border-radius:8px;padding:16px">
      ${progressBar(progressSteps)}
    </div>
    ${codNote}
    ${buildInfoBlock(mergedOrder, mergedShipment)}
    ${buildTrackingBlock(mergedShipment, 4, mergedOrder)}`;

  const html = masterWrap({
    headerTitle: 'Out for Delivery Today!',
    headerSub:   'Your NOREN order will arrive today.',
    headerText:  'Please ensure someone is available to receive your package. The delivery person will contact you.',
    ctaLabel:    'Track Live',
    ctaUrl:      `${TRACK_URL}?id=${shipment.shipment_id}`,
    heroImg:     null,
    body,
  });

  return sendMail(email, subject, html);
};

// ═══════════════════════════════════════════════════════════════════════════════
// 5. DELIVERED
// ═══════════════════════════════════════════════════════════════════════════════
const sendShipmentDelivered = async (email, name, shipment, order = {}) => {
  const subject = `Your NOREN Order Has Been Delivered! ✅ — #${order.order_id || shipment.order_id}`;

  const mergedShipment = { ...shipment };
  const mergedOrder    = { ...order, full_name: name, email };

  const progressSteps = [
    { label: 'Order Placed',     state: 'done', icon: '✓', time: fmtDate(order.created_at) },
    { label: 'Payment Confirmed',state: 'done', icon: '✓' },
    { label: 'Packed',           state: 'done', icon: '✓' },
    { label: 'Shipped',          state: 'done', icon: '✓' },
    { label: 'Out for Delivery', state: 'done', icon: '✓' },
    { label: 'Delivered',        state: 'done', icon: '✓', time: fmtDate(shipment.delivered_at) },
  ];

  const body = `
    <div style="margin-bottom:28px;background:#f9fafb;border-radius:8px;padding:16px">
      ${progressBar(progressSteps)}
    </div>
    ${buildInfoBlock(mergedOrder, mergedShipment)}
    ${order.items ? buildProductsBlock(order.items) : ''}
    ${buildPaymentBlock(mergedOrder)}
    ${buildTrackingBlock(mergedShipment, 5, mergedOrder)}
    <div style="border:1px solid #e5e7eb;border-radius:8px;padding:16px;text-align:center;background:#f9fafb;margin-bottom:16px">
      <p style="font-size:14px;font-weight:700;color:#111;margin:0 0 6px">Love your purchase? 💬</p>
      <p style="font-size:13px;color:#6b7280;margin:0 0 12px">Leave a review — your feedback helps us serve you better!</p>
      <a href="${SITE}/reviews" style="display:inline-block;background:#111;color:#fff;padding:10px 24px;border-radius:6px;font-size:13px;font-weight:600;text-decoration:none">Leave a Review</a>
    </div>`;

  const html = masterWrap({
    headerTitle: 'Order Delivered!',
    headerSub:   'Thank you for shopping with NOREN.',
    headerText:  `Your order was successfully delivered on ${fmtDateShort(shipment.delivered_at || new Date())}.`,
    ctaLabel:    'Shop More at NOREN',
    ctaUrl:      SITE,
    heroImg:     null,
    body,
  });

  return sendMail(email, subject, html);
};

// ═══════════════════════════════════════════════════════════════════════════════
// 6. DELIVERY FAILED
// ═══════════════════════════════════════════════════════════════════════════════
const sendDeliveryFailed = async (email, name, shipment, order = {}, attempt = 1) => {
  const subject = `Delivery Attempt ${attempt} Failed — #${order.order_id || shipment.order_id}`;
  const mergedShipment = { ...shipment };
  const mergedOrder    = { ...order, full_name: name, email };

  const body = `
    ${buildInfoBlock(mergedOrder, mergedShipment)}
    <div style="border:1px solid #fbbf24;background:#fffbeb;border-radius:8px;padding:16px;margin-bottom:20px">
      <p style="font-size:14px;font-weight:700;color:#92400e;margin:0 0 6px">Delivery Attempt ${attempt} Unsuccessful</p>
      <p style="font-size:13px;color:#92400e;margin:0">
        Our courier attempted delivery but was unable to complete it.
        ${attempt >= 3 ? 'This was the final attempt. The package will now be returned to our warehouse (RTO).' : `A reattempt will be made. If delivery fails 3 times, the package will be returned.`}<br/><br/>
        Please contact us immediately at <a href="mailto:${SUPPORT_EMAIL}" style="color:#d97706">${SUPPORT_EMAIL}</a>
        or call <strong>${PHONE}</strong> to reschedule.
      </p>
    </div>
    ${buildTrackingBlock(mergedShipment, 4, mergedOrder)}`;

  const html = masterWrap({
    headerTitle: `Delivery Attempt ${attempt} Failed`,
    headerSub:   'We were unable to deliver your package.',
    headerText:  'Please ensure someone is available for the reattempt or contact us to reschedule.',
    ctaLabel:    'Contact Support',
    ctaUrl:      `mailto:${SUPPORT_EMAIL}`,
    heroImg:     null,
    body,
  });

  return sendMail(email, subject, html);
};

// ═══════════════════════════════════════════════════════════════════════════════
// 7. RTO INITIATED
// ═══════════════════════════════════════════════════════════════════════════════
const sendRTOInitiated = async (email, name, shipment, order = {}) => {
  const subject = `Your Order is Being Returned — #${order.order_id || shipment.order_id}`;
  const mergedShipment = { ...shipment };
  const mergedOrder    = { ...order, full_name: name, email };

  const body = `
    ${buildInfoBlock(mergedOrder, mergedShipment)}
    <div style="border:1px solid #e5e7eb;border-radius:8px;padding:16px;margin-bottom:20px">
      <p style="font-size:14px;font-weight:700;color:#111;margin:0 0 8px">What happens next?</p>
      <p style="font-size:13px;color:#374151;margin:0;line-height:1.8">
        • Package is being returned to our warehouse<br/>
        • Once received, we will inspect and process your refund<br/>
        • Refund will be credited within <strong>3–5 business days</strong><br/>
        • If you paid COD, no charge has been deducted
      </p>
    </div>
    ${buildTrackingBlock(mergedShipment, 2, mergedOrder)}`;

  const html = masterWrap({
    headerTitle: 'Order Returned (RTO)',
    headerSub:   'Your package is being returned to our warehouse.',
    headerText:  'We apologise for the inconvenience. A full refund will be processed shortly.',
    ctaLabel:    'Contact Support',
    ctaUrl:      `mailto:${SUPPORT_EMAIL}`,
    heroImg:     null,
    body,
  });

  return sendMail(email, subject, html);
};

// ═══════════════════════════════════════════════════════════════════════════════
// 8. RETURN INITIATED BY CUSTOMER
// ═══════════════════════════════════════════════════════════════════════════════
const sendReturnInitiated = async (email, name, shipment, returnId, reason, order = {}) => {
  const subject = `Return Request Received — ${returnId}`;
  const mergedShipment = { ...shipment };
  const mergedOrder    = { ...order, full_name: name, email };

  const body = `
    <div style="border:1px solid #e5e7eb;border-radius:8px;padding:16px;margin-bottom:24px">
      ${secHead('🔄', 'Return Request Details')}
      <table cellpadding="0" cellspacing="0" style="width:100%">
        ${iRow('Return ID',   `<strong>${returnId}</strong>`)}
        ${iRow('Order ID',    shipment.order_id || '—')}
        ${iRow('Shipment ID', shipment.shipment_id || '—')}
        ${iRow('Reason',      reason || 'Not specified')}
        ${iRow('Status',      `<span style="display:inline-block;padding:2px 10px;border-radius:12px;font-size:11px;font-weight:700;background:#fef9c320;color:#a16207;border:1px solid #fbbf2440">Under Review</span>`)}
      </table>
    </div>
    <div style="border:1px solid #22c55e30;background:#f0fdf4;border-radius:8px;padding:16px;margin-bottom:20px">
      <p style="font-size:13px;color:#166534;margin:0"><strong>📦 Important:</strong><br/>
      Keep the product in its original packaging. Our team will arrange pickup once your return is approved.
      <strong>Do not send the item without approval.</strong></p>
    </div>`;

  const html = masterWrap({
    headerTitle: 'Return Request Received',
    headerSub:   'We have received your return request.',
    headerText:  'Our team is reviewing your request. You will hear back within 24–48 hours.',
    ctaLabel:    'View Return Status',
    ctaUrl:      SITE,
    heroImg:     null,
    body,
  });

  return sendMail(email, subject, html);
};

// ═══════════════════════════════════════════════════════════════════════════════
// 9. RETURN APPROVED
// ═══════════════════════════════════════════════════════════════════════════════
const sendReturnApproved = async (email, name, shipment, returnId, order = {}) => {
  const subject = `Your Return Has Been Approved ✅ — ${returnId}`;
  const mergedShipment = { ...shipment };
  const mergedOrder    = { ...order, full_name: name, email };

  const body = `
    <div style="border:1px solid #22c55e;border-radius:8px;padding:16px;margin-bottom:24px;background:#f0fdf4">
      ${secHead('✅', 'Return Approved')}
      <table cellpadding="0" cellspacing="0" style="width:100%">
        ${iRow('Return ID',   returnId)}
        ${iRow('Order ID',    shipment.order_id || '—')}
        ${iRow('Shipment ID', shipment.shipment_id || '—')}
        ${iRow('Status', `<span style="display:inline-block;padding:2px 10px;border-radius:12px;font-size:11px;font-weight:700;background:#22c55e20;color:#16a34a;border:1px solid #22c55e40">Approved ✓</span>`)}
      </table>
    </div>
    <div style="border:1px solid #e5e7eb;border-radius:8px;padding:16px;margin-bottom:20px">
      <p style="font-size:14px;font-weight:700;color:#111;margin:0 0 8px">Next Steps</p>
      <p style="font-size:13px;color:#374151;margin:0;line-height:1.8">
        1. Keep the product packed &amp; ready for pickup<br/>
        2. Our courier will contact you to schedule pickup<br/>
        3. Refund will be processed once we inspect the item (3–5 business days)
      </p>
    </div>`;

  const html = masterWrap({
    headerTitle: 'Return Approved!',
    headerSub:   'Your return request has been approved.',
    headerText:  'Our courier will arrange a pickup from your address. Please have the item ready.',
    ctaLabel:    'Contact Support',
    ctaUrl:      `mailto:${SUPPORT_EMAIL}`,
    heroImg:     null,
    body,
  });

  return sendMail(email, subject, html);
};

// ═══════════════════════════════════════════════════════════════════════════════
// 10. SHIPMENT CANCELLED
// ═══════════════════════════════════════════════════════════════════════════════
const sendShipmentCancelled = async (email, name, shipment, reason, order = {}) => {
  const subject = `Your Shipment Has Been Cancelled — #${order.order_id || shipment.order_id}`;
  const mergedShipment = { ...shipment };
  const mergedOrder    = { ...order, full_name: name, email };

  const body = `
    ${buildInfoBlock(mergedOrder, mergedShipment)}
    <div style="border:1px solid #fca5a5;background:#fef2f2;border-radius:8px;padding:16px;margin-bottom:20px">
      <p style="font-size:14px;font-weight:700;color:#991b1b;margin:0 0 6px">Cancellation Reason</p>
      <p style="font-size:13px;color:#991b1b;margin:0">${reason || 'As requested'}</p>
    </div>
    <div style="border:1px solid #e5e7eb;border-radius:8px;padding:16px;margin-bottom:20px">
      <p style="font-size:13px;color:#374151;margin:0">
        If you paid online, your refund will be processed to your original payment method within <strong>5–7 business days</strong>.
        For queries, contact us at <a href="mailto:${SUPPORT_EMAIL}" style="color:#111">${SUPPORT_EMAIL}</a>
      </p>
    </div>`;

  const html = masterWrap({
    headerTitle: 'Shipment Cancelled',
    headerSub:   'Your shipment has been cancelled.',
    headerText:  'We apologise for the inconvenience. Any paid amount will be refunded shortly.',
    ctaLabel:    'Shop Again at NOREN',
    ctaUrl:      SITE,
    heroImg:     null,
    body,
  });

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
