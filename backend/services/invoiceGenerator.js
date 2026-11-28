/**
 * NOREN Invoice Generator  –  v3  (no-overlap, correct ₹ symbol)
 *
 * Layout rules:
 *  - Every section starts at a fixed/calculated `y` and returns the new `y`
 *  - ALL doc.text() calls use `{ lineBreak: false }` or explicit `width`
 *    so PDFKit never auto-advances the internal cursor unexpectedly
 *  - ₹ rendered as "Rs." because Helvetica (built-in) lacks the glyph;
 *    this avoids the tofu-box symbol that looks broken in many PDF viewers
 */

const PDFDocument = require('pdfkit');
const QRCode      = require('qrcode');
const bwipjs      = require('bwip-js');
const crypto      = require('crypto');
const https       = require('https');
const http        = require('http');
const { pool }    = require('../config/db');

// ─── constants ────────────────────────────────────────────────────────────────
const W    = 595;   // A4 width  (pt)
const H    = 842;   // A4 height (pt)
const PAD  = 36;    // left / right margin
const INN  = W - PAD * 2;  // 523 usable width

// ─── small helpers ────────────────────────────────────────────────────────────

/** Format currency – uses "Rs." so built-in Helvetica renders correctly */
const Rs = (n) => {
  const v = Number(n || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return 'Rs. ' + v;
};

const fmtDate = (d) =>
  new Date(d).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
  });

const genToken = () => crypto.randomBytes(32).toString('base64url');

/** Fetch remote image → Buffer, or null on any failure */
function fetchImage(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    try {
      const lib = url.startsWith('https') ? https : http;
      const req = lib.get(url, { timeout: 5000 }, (res) => {
        const chunks = [];
        res.on('data',  (c) => chunks.push(c));
        res.on('end',   ()  => resolve(Buffer.concat(chunks)));
        res.on('error', ()  => resolve(null));
      });
      req.on('error', () => resolve(null));
    } catch { resolve(null); }
  });
}

// ─── company settings ─────────────────────────────────────────────────────────
const getCompanySettings = async () => {
  try {
    const r = await pool.query('SELECT * FROM src_company_settings LIMIT 1');
    if (r.rows.length) return r.rows[0];
  } catch { /* table may not exist yet */ }
  return {
    company_name:    'NOREN Fashion',
    company_tagline: 'FASHION BEYOND TRENDS',
    address:         'Silver Square Link, Sravan Choukdi, Bharuch, Gujarat - 392001',
    phone:           '+91 9104958505',
    email:           'support@norenfastion.shop',
    website:         'www.norenfastion.shop',
    invoice_footer:  'Thank you for shopping with us!',
    gstin: null, pan: null,
  };
};

// ─── QR + barcode ─────────────────────────────────────────────────────────────
async function makeQR(text) {
  return QRCode.toBuffer(text, {
    errorCorrectionLevel: 'M', type: 'png', width: 100, margin: 1,
  });
}

async function makeBarcode(text) {
  // keep only alphanumeric for code128
  const safe = text.replace(/[^A-Z0-9]/gi, '').toUpperCase() || 'NOREN';
  return bwipjs.toBuffer({
    bcid: 'code128', text: safe,
    scale: 2, height: 12,
    includetext: false, backgroundcolor: 'ffffff',
  });
}

// ─── drawing primitives ───────────────────────────────────────────────────────

/** Horizontal rule */
function hline(doc, y, x1 = PAD, x2 = W - PAD, lw = 0.5, color = '#CCCCCC') {
  doc.save().strokeColor(color).lineWidth(lw)
     .moveTo(x1, y).lineTo(x2, y).stroke().restore();
}

/** Filled rectangle */
function fillRect(doc, x, y, w, h, color) {
  doc.save().rect(x, y, w, h).fill(color).restore();
}

/**
 * Draw a single line of text at absolute (x, y).
 * Always sets lineBreak:false so PDFKit cursor never auto-advances.
 */
function put(doc, str, x, y, opts = {}) {
  doc.text(String(str ?? ''), x, y, { lineBreak: false, ...opts });
}

/**
 * Draw wrapped text at (x, y) with a fixed width.
 * Returns the y after the text block.
 */
function putWrapped(doc, str, x, y, width, extraOpts = {}) {
  doc.text(String(str ?? ''), x, y, { width, lineBreak: true, ...extraOpts });
  return doc.y;
}

// ─── MAIN PDF ──────────────────────────────────────────────────────────────────
const generateInvoicePDF = async (orderId) => {

  // ── 1. load order ────────────────────────────────────────────────────────
  const oRes = await pool.query(`
    SELECT o.*,
      (SELECT json_agg(json_build_object(
        'title',     oi.title,
        'size',      oi.size,
        'quantity',  oi.quantity,
        'price',     oi.price,
        'image_url', oi.image_url
      ) ORDER BY oi.id)
       FROM src_order_items oi WHERE oi.order_id = o.id) AS items,
      u.name  AS user_name,
      u.email AS user_email,
      u.phone AS user_phone
    FROM src_orders o
    LEFT JOIN src_users u ON u.id = o.user_id
    WHERE o.id = $1
  `, [orderId]);

  if (!oRes.rows.length) throw new Error('Order not found');
  const order = oRes.rows[0];
  const items = order.items || [];
  if (!order.invoice_number) throw new Error('Invoice number not generated');

  // ── 2. ensure token ──────────────────────────────────────────────────────
  let token = order.invoice_token;
  if (!token) {
    token = genToken();
    const bu = process.env.SITE_URL || 'https://www.norenfastion.shop';
    await pool.query(
      'UPDATE src_orders SET invoice_token=$1, invoice_qr_data=$2 WHERE id=$3',
      [token, `${bu}/invoice/${token}`, orderId]
    );
  }

  // ── 3. company + assets ──────────────────────────────────────────────────
  const co      = await getCompanySettings();
  const baseUrl  = process.env.SITE_URL || 'https://www.norenfastion.shop';
  const trackUrl = `${baseUrl}/order-track/${token}`;

  const [qrBuf, barBuf] = await Promise.all([
    makeQR(trackUrl).catch(() => null),
    makeBarcode(order.invoice_number).catch(() => null),
  ]);

  // ── 4. computed values ───────────────────────────────────────────────────
  const isPaid     = order.payment_status === 'paid';
  const isCOD      = (order.payment_method || '').toLowerCase() === 'cod';
  const statusText = isPaid ? 'Paid'
                   : isCOD  ? 'Cash On Delivery'
                   :           'Pending';
  const payMethod  = isCOD ? 'COD'
                   : (order.payment_method || 'Online').toUpperCase();

  const subtotal = Number(order.subtotal        || 0);
  const discount = Number(order.discount_amount  || 0);
  const shipping = Number(order.delivery_charge  || 0);
  const total    = Number(order.total            || 0);
  const taxable  = total - shipping;
  const gst      = +(taxable * 0.18 / 1.18).toFixed(2);

  const customerName  = order.full_name   || order.user_name  || 'Customer';
  const customerPhone = order.mobile      || order.user_phone  || '';
  const customerAddr  = [
    order.address,
    order.landmark || null,
    order.city,
    order.state
      ? `${order.state} - ${order.pincode}`
      : order.pincode,
  ].filter(Boolean).join(', ');

  // ── 5. create document ───────────────────────────────────────────────────
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    info: {
      Title:   `Invoice ${order.invoice_number}`,
      Author:  co.company_name || 'NOREN Fashion',
      Subject: `Order ${order.order_id}`,
    },
  });

  // ══════════════════════════════════════════════════════════════════════════
  // SECTION 1 – HEADER
  // Fixed height: 100 pt
  // ══════════════════════════════════════════════════════════════════════════
  let y = 28;

  // Brand name
  doc.font('Helvetica-Bold').fontSize(30).fillColor('#000000');
  put(doc, 'NOREN', PAD, y);

  // Tagline – letter-spaced manually to avoid cursor drift
  doc.font('Helvetica').fontSize(7).fillColor('#555555');
  const tagline = ((co.company_tagline || 'FASHION BEYOND TRENDS')).toUpperCase();
  let tx = PAD + 2;
  const tagY = y + 38;
  for (const ch of tagline) {
    put(doc, ch, tx, tagY);
    tx += (ch === ' ' ? 5 : doc.widthOfString(ch) + 1.8);
  }

  // Vertical separator
  const sepX = PAD + 175;
  doc.save().strokeColor('#BBBBBB').lineWidth(0.8)
     .moveTo(sepX, y - 2).lineTo(sepX, y + 68).stroke().restore();

  // Company info
  const inX = sepX + 16;
  let   iy  = y;

  doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#000000');
  put(doc, 'Dinesh Global Enterprises Pvt Ltd', inX, iy);

  iy += 14;
  doc.font('Helvetica').fontSize(7.5).fillColor('#444444');
  // address (may wrap – but we contain it in a width so it won't overflow right)
  const addrStr = co.address || 'Silver Square Link, Sravan Choukdi, Bharuch, Gujarat - 392001';
  putWrapped(doc, '@ ' + addrStr, inX, iy, W - PAD - inX - 4);

  iy += 24;
  put(doc, '= ' + (co.email   || 'support@norenfastion.shop'), inX, iy);
  iy += 13;
  put(doc, 'O ' + (co.website || 'www.norenfastion.shop'),    inX, iy);

  // Header bottom rule
  y = 102;
  hline(doc, y, PAD, W - PAD, 1, '#000000');

  // ══════════════════════════════════════════════════════════════════════════
  // SECTION 2 – INVOICE TITLE + META
  // Fixed height: 76 pt
  // ══════════════════════════════════════════════════════════════════════════
  y += 10;

  doc.font('Helvetica-Bold').fontSize(24).fillColor('#000000');
  put(doc, 'INVOICE', PAD, y);

  doc.font('Helvetica').fontSize(8).fillColor('#777777');
  put(doc, 'Thank you for shopping with NOREN', PAD, y + 32);

  // Meta table (right column)
  const mLX  = PAD + 290;   // label column x
  const mCX  = mLX + 108;   // colon x
  const mVX  = mCX + 10;    // value x
  let   my   = y;

  const metaRow = (label, value, pill = false) => {
    doc.font('Helvetica').fontSize(7.8).fillColor('#666666');
    put(doc, label, mLX, my, { width: 106 });
    put(doc, ':', mCX, my);

    if (pill) {
      const pillColor  = isPaid ? '#E8F5E9' : '#FFF3E0';
      const pillTxtCol = isPaid ? '#2E7D32' : '#E65100';
      const pillW      = doc.widthOfString(value) + 16;
      fillRect(doc, mVX, my - 1, pillW, 12, pillColor);
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor(pillTxtCol);
      put(doc, value, mVX + 6, my + 1);
    } else {
      doc.font('Helvetica').fontSize(7.8).fillColor('#000000');
      put(doc, value, mVX, my);
    }
    my += 14;
  };

  metaRow('Invoice No.',     '#' + order.invoice_number);
  metaRow('Order ID',        '#' + order.order_id);
  metaRow('Invoice Date',    fmtDate(order.created_at));
  metaRow('Payment Method',  payMethod);
  metaRow('Status',          statusText, true);

  y = 185;
  hline(doc, y, PAD, W - PAD, 1, '#000000');

  // ══════════════════════════════════════════════════════════════════════════
  // SECTION 3 – BILL TO / SHIP TO
  // ══════════════════════════════════════════════════════════════════════════
  y += 10;
  const colMid = PAD + INN / 2;
  const halfW  = INN / 2 - 20;

  /**
   * Draw an address block. Returns the bottom y of this block.
   * No side-effects on the shared `y` variable.
   */
  const drawAddr = (label, name, phone, addr, bx, startY) => {
    let ay = startY;

    doc.font('Helvetica-Bold').fontSize(6.5).fillColor('#888888');
    put(doc, label, bx, ay);
    ay += 12;

    doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#000000');
    put(doc, name, bx, ay, { width: halfW });
    ay += 14;

    doc.font('Helvetica').fontSize(7.8).fillColor('#333333');
    put(doc, '( ' + phone + ' )', bx, ay, { width: halfW });
    ay += 13;

    // address wraps
    const addrEndY = putWrapped(doc, addr, bx, ay, halfW, { lineGap: 1.5 });
    return addrEndY + 6;
  };

  const leftEnd  = drawAddr('BILL TO', customerName, customerPhone, customerAddr, PAD,          y);
  const rightEnd = drawAddr('SHIP TO', customerName, customerPhone, customerAddr, colMid + 14,  y);

  // vertical divider
  const addrBottom = Math.max(leftEnd, rightEnd);
  doc.save().strokeColor('#CCCCCC').lineWidth(0.7)
     .moveTo(colMid, y - 4).lineTo(colMid, addrBottom).stroke().restore();

  y = addrBottom + 6;
  hline(doc, y, PAD, W - PAD, 1, '#000000');

  // ══════════════════════════════════════════════════════════════════════════
  // SECTION 4 – ITEMS TABLE
  // ══════════════════════════════════════════════════════════════════════════
  y += 2;

  // Column x positions & widths
  const C = {
    num:   { x: PAD,          w: 24  },
    img:   { x: PAD + 24,     w: 50  },
    desc:  { x: PAD + 74,     w: 215 },
    qty:   { x: PAD + 289,    w: 55  },
    price: { x: PAD + 344,    w: 90  },
    total: { x: PAD + 434,    w: INN - 434 + PAD },
  };
  // C.total.w = W - PAD - C.total.x  = 595 - 36 - 470 = 89 — fits fine

  // Header row
  const TH_H = 24;
  fillRect(doc, PAD, y, INN, TH_H, '#000000');
  const thY = y + 8;

  doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#FFFFFF');
  put(doc, '#',               C.num.x   + 6,  thY);
  put(doc, 'Product Details', C.desc.x,        thY);
  put(doc, 'Qty',             C.qty.x   + 16,  thY);
  put(doc, 'Unit Price',      C.price.x + 4,   thY);
  put(doc, 'Total',           C.total.x + 4,   thY);

  y += TH_H;

  // Item rows
  for (let i = 0; i < items.length; i++) {
    const item  = items[i];
    const ROW_H = 58;
    const bg    = i % 2 === 0 ? '#FFFFFF' : '#F8F8F8';

    fillRect(doc, PAD, y, INN, ROW_H, bg);
    hline(doc, y + ROW_H, PAD, W - PAD, 0.4, '#E0E0E0');

    const midY   = y + ROW_H / 2 - 5;
    const textY  = y + 11;
    const imgY   = y + 5;

    // # column
    doc.font('Helvetica').fontSize(8).fillColor('#555555');
    put(doc, String(i + 1), C.num.x + 7, midY);

    // product image
    const imgBuf = await fetchImage(item.image_url);
    if (imgBuf) {
      try {
        doc.image(imgBuf, C.img.x + 2, imgY, { width: 46, height: 48, fit: [46, 48] });
      } catch { /* skip bad image */ }
    }

    // product name (may be long – wrap inside desc column)
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#000000');
    putWrapped(doc, item.title || 'Product', C.desc.x, textY, C.desc.w - 4);

    // size / colour detail
    const detail = [
      item.size  ? 'Size: ' + item.size   : null,
      item.color ? 'Colour: ' + item.color : null,
    ].filter(Boolean).join('  |  ');
    if (detail) {
      doc.font('Helvetica').fontSize(7).fillColor('#888888');
      put(doc, detail, C.desc.x, textY + 16, { width: C.desc.w - 4 });
    }

    // qty
    doc.font('Helvetica').fontSize(8.5).fillColor('#000000');
    put(doc, String(item.quantity), C.qty.x + 20, midY);

    // unit price
    put(doc, Rs(item.price), C.price.x + 4, midY);

    // row total
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#000000');
    put(doc, Rs(item.price * item.quantity), C.total.x + 4, midY);

    y += ROW_H;
  }

  hline(doc, y, PAD, W - PAD, 1, '#000000');

  // ══════════════════════════════════════════════════════════════════════════
  // SECTION 5 – PAYMENT INFO (left)  +  TOTALS (right)
  // ══════════════════════════════════════════════════════════════════════════
  y += 14;

  // Left: payment info
  const piX  = PAD;
  const piLW = 100;   // label width
  let   py   = y;

  doc.font('Helvetica-Bold').fontSize(9).fillColor('#000000');
  put(doc, 'Payment Information', piX, py);
  py += 16;

  const piRow = (label, value) => {
    doc.font('Helvetica').fontSize(7.8).fillColor('#666666');
    put(doc, label,  piX,          py, { width: piLW });
    put(doc, ':',    piX + piLW,   py);
    doc.fillColor('#000000');
    put(doc, value || '-', piX + piLW + 10, py, { width: 150 });
    py += 13;
  };

  piRow('Payment Method',  payMethod);
  if (order.paytm_txn_id) piRow('Transaction ID', order.paytm_txn_id);
  piRow('Payment Status',  statusText);

  // Right: totals table
  const totX  = PAD + 288;
  const totW  = INN - 288;
  const tLW   = totW * 0.55;   // label portion width
  let   ty    = y;

  const totRow = (label, value, grand = false) => {
    if (grand) {
      fillRect(doc, totX, ty, totW, 24, '#000000');
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#FFFFFF');
      put(doc, label, totX + 10,       ty + 7, { width: tLW - 10 });
      put(doc, value, totX + tLW,      ty + 7, { width: totW - tLW - 8, align: 'right' });
      ty += 24;
    } else {
      hline(doc, ty, totX, totX + totW, 0.4, '#E0E0E0');
      doc.font('Helvetica').fontSize(8).fillColor('#444444');
      put(doc, label, totX + 10,  ty + 6, { width: tLW - 10 });
      put(doc, value, totX + tLW, ty + 6, { width: totW - tLW - 8, align: 'right' });
      ty += 20;
    }
  };

  totRow('Subtotal',         Rs(subtotal));
  if (discount > 0)
    totRow('Discount',       '- ' + Rs(discount));
  totRow('Shipping Charges', shipping === 0 ? 'FREE' : Rs(shipping));
  totRow('GST (18%)',        Rs(gst));
  totRow('Grand Total',      Rs(total), true);

  // advance y past both columns
  y = Math.max(py, ty) + 16;
  hline(doc, y, PAD, W - PAD, 1, '#000000');

  // ══════════════════════════════════════════════════════════════════════════
  // SECTION 6 – BARCODE  |  QR + caption  |  Assistance
  // Three equal-ish zones; nothing overlaps
  // ══════════════════════════════════════════════════════════════════════════
  y += 14;

  const zoneW  = INN / 3;        // ~174 pt each
  const zone1X = PAD;            // barcode zone
  const zone2X = PAD + zoneW;    // QR zone
  const zone3X = PAD + zoneW * 2;// assistance zone

  const footerH = 70;            // height reserved for this section

  // --- Zone 1: Barcode ---
  if (barBuf) {
    try {
      const bW = 150, bH = 44;
      doc.image(barBuf, zone1X, y, { width: bW, height: bH });
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#000000');
      put(doc, order.invoice_number, zone1X + (bW - doc.widthOfString(order.invoice_number)) / 2, y + bH + 4);
    } catch { /* skip */ }
  }

  // --- Zone 2: QR + text ---
  const qrSz = 60;
  if (qrBuf) {
    try {
      doc.image(qrBuf, zone2X, y, { width: qrSz, height: qrSz });
    } catch { /* skip */ }
  }
  const qrTxtX = zone2X + qrSz + 8;
  doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#000000');
  put(doc, 'Scan QR Code to',   qrTxtX, y + 8);
  put(doc, 'Track Your Order',  qrTxtX, y + 19);
  doc.font('Helvetica').fontSize(7).fillColor('#555555');
  put(doc, (co.website || 'www.norenfastion.shop') + '/track', qrTxtX, y + 32, { width: 80 });

  // --- Zone 3: Assistance ---
  doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#000000');
  put(doc, 'For Any Assistance', zone3X, y + 8, { width: zoneW - 10 });
  doc.font('Helvetica').fontSize(7.5).fillColor('#333333');
  put(doc, co.phone || '+91 9104958505',            zone3X, y + 21, { width: zoneW - 10 });
  put(doc, co.email || 'support@norenfastion.shop', zone3X, y + 33, { width: zoneW - 10 });

  y += footerH;
  hline(doc, y, PAD, W - PAD, 1, '#000000');

  // ══════════════════════════════════════════════════════════════════════════
  // SECTION 7 – FEATURE STRIP
  // ══════════════════════════════════════════════════════════════════════════
  y += 10;

  const features = [
    ['[S]', 'Secure Payments'],
    ['[D]', 'Fast Delivery'],
    ['[R]', 'Easy Returns'],
    ['[H]', 'Dedicated Support'],
  ];
  const fW = INN / features.length;
  features.forEach(([icon, label], idx) => {
    const fx = PAD + idx * fW + fW / 2;
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#333333');
    put(doc, icon + '  ' + label, fx - 40, y, { width: 80, align: 'center' });
  });

  y += 18;
  hline(doc, y, PAD, W - PAD, 0.5, '#CCCCCC');

  // ══════════════════════════════════════════════════════════════════════════
  // SECTION 8 – NOTES  +  CLOSING TAGLINE
  // ══════════════════════════════════════════════════════════════════════════
  y += 10;

  const noteLines = [
    'This invoice is computer generated and does not require a signature.',
    'For queries, contact us at ' + (co.email || 'support@norenfastion.shop'),
    'Returns & Exchanges are not applicable on customised products.',
  ];

  doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#000000');
  put(doc, 'Note:', PAD, y);
  y += 12;

  doc.font('Helvetica').fontSize(7.2).fillColor('#444444');
  noteLines.forEach((n) => {
    put(doc, '•  ' + n, PAD + 8, y, { width: INN * 0.58 });
    y += 11;
  });

  // Closing tagline – drawn to the right, vertically centred in the notes area
  const closeBlockY = y - noteLines.length * 11 - 5;
  const closeX      = PAD + INN * 0.60;
  const closeW      = INN * 0.40;

  doc.font('Helvetica-Bold').fontSize(10).fillColor('#000000');
  put(doc, 'STAY STYLISH. STAY UNIQUE.', closeX, closeBlockY + 4, { width: closeW, align: 'right' });
  doc.font('Helvetica').fontSize(8).fillColor('#666666');
  put(doc, '- TEAM NOREN -', closeX, closeBlockY + 18, { width: closeW, align: 'right' });

  // Final rule
  hline(doc, y + 6, PAD, W - PAD, 1, '#000000');

  return { doc, invoiceNumber: order.invoice_number };
};

// ─── Fetch by token / number (unchanged) ──────────────────────────────────────
const getInvoiceByToken = async (token) => {
  const r = await pool.query(
    `SELECT o.*,
       (SELECT json_agg(json_build_object(
         'title', oi.title, 'size', oi.size,
         'quantity', oi.quantity, 'price', oi.price, 'image_url', oi.image_url
       )) FROM src_order_items oi WHERE oi.order_id = o.id) AS items,
       u.name AS user_name, u.email AS user_email
     FROM src_orders o
     LEFT JOIN src_users u ON u.id = o.user_id
     WHERE o.invoice_token = $1`,
    [token]
  );
  return r.rows[0] || null;
};

const searchInvoiceByNumber = async (invoiceNumber) => {
  const r = await pool.query(
    `SELECT o.*,
       (SELECT json_agg(json_build_object(
         'title', oi.title, 'size', oi.size,
         'quantity', oi.quantity, 'price', oi.price
       )) FROM src_order_items oi WHERE oi.order_id = o.id) AS items,
       u.name AS user_name
     FROM src_orders o
     LEFT JOIN src_users u ON u.id = o.user_id
     WHERE o.invoice_number = $1`,
    [invoiceNumber]
  );
  return r.rows[0] || null;
};

module.exports = {
  generateInvoicePDF,
  getInvoiceByToken,
  searchInvoiceByNumber,
  getCompanySettings,
};
