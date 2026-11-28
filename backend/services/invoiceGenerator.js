/**
 * NOREN Invoice Generator
 * Matches the exact NOREN invoice template:
 * - Header: NOREN logo left, company info right
 * - INVOICE title + meta block
 * - BILL TO / SHIP TO side by side
 * - Items table with product image thumbnails
 * - Payment info left, totals right
 * - Footer: barcode + QR + assistance
 * - Feature strip + notes
 */

const PDFDocument = require('pdfkit');
const QRCode     = require('qrcode');
const bwipjs     = require('bwip-js');
const crypto     = require('crypto');
const https      = require('https');
const http       = require('http');
const { pool }   = require('../config/db');

// ─── helpers ──────────────────────────────────────────────────────────────────

const fmt = (n) =>
  '₹' + Number(n || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

const fmtDate = (d) =>
  new Date(d).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric'
  });

const generateInvoiceToken = () => crypto.randomBytes(32).toString('base64url');

// Fetch a remote image as a Buffer (best-effort, returns null on failure)
function fetchImage(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    try {
      const lib = url.startsWith('https') ? https : http;
      lib.get(url, { timeout: 4000 }, (res) => {
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end',  () => resolve(Buffer.concat(chunks)));
        res.on('error', () => resolve(null));
      }).on('error', () => resolve(null));
    } catch { resolve(null); }
  });
}

// ─── company defaults ─────────────────────────────────────────────────────────
const getCompanySettings = async () => {
  try {
    const r = await pool.query('SELECT * FROM src_company_settings LIMIT 1');
    if (r.rows.length) return r.rows[0];
  } catch { /* table may not exist yet */ }
  return {
    company_name:    'NOREN Fashion',
    company_tagline: 'FASHION BEYOND TRENDS',
    address:         'Dinesh Global Enterprises Pvt Ltd, Silver Square Link, Sravan Choukdi, Bharuch, Gujarat – 392001',
    phone:           '+91 9104958505',
    email:           'support@norenfastion.shop',
    website:         'www.norenfastion.shop',
    invoice_footer:  'Thank you for shopping with us!',
    gstin:           null,
    pan:             null,
  };
};

// ─── QR + Barcode generators ──────────────────────────────────────────────────
async function makeQR(text) {
  return QRCode.toBuffer(text, {
    errorCorrectionLevel: 'M',
    type: 'png',
    width: 110,
    margin: 1,
  });
}

async function makeBarcode(text) {
  return bwipjs.toBuffer({
    bcid:        'code128',
    text:        text,
    scale:       2,
    height:      14,
    includetext: false,
    backgroundcolor: 'ffffff',
  });
}

// ─── MAIN PDF ──────────────────────────────────────────────────────────────────
const generateInvoicePDF = async (orderId) => {

  // 1. Load order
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
      u.mobile AS user_mobile
    FROM src_orders o
    LEFT JOIN src_users u ON u.id = o.user_id
    WHERE o.id = $1
  `, [orderId]);

  if (!oRes.rows.length) throw new Error('Order not found');
  const order = oRes.rows[0];
  const items = order.items || [];

  if (!order.invoice_number) throw new Error('Invoice number not generated');

  // 2. Ensure token
  let token = order.invoice_token;
  if (!token) {
    token = generateInvoiceToken();
    const baseUrl = process.env.SITE_URL || 'https://www.norenfastion.shop';
    await pool.query(
      'UPDATE src_orders SET invoice_token=$1, invoice_qr_data=$2 WHERE id=$3',
      [token, `${baseUrl}/invoice/${token}`, orderId]
    );
  }

  // 3. Company
  const co = await getCompanySettings();

  // 4. QR + barcode (pre-generate so we know sizes)
  const baseUrl  = process.env.SITE_URL || 'https://www.norenfastion.shop';
  const trackUrl = `${baseUrl}/order-track/${token}`;

  const [qrBuf, barBuf] = await Promise.all([
    makeQR(trackUrl),
    makeBarcode(order.invoice_number.replace(/[^A-Z0-9]/g, '')),
  ]);

  // 5. Payment status
  const isPaid     = order.payment_status === 'paid';
  const isCOD      = order.payment_method?.toLowerCase() === 'cod';
  const statusText = isPaid ? 'Paid' : (isCOD ? 'Cash On Delivery' : 'Pending');
  const payMethod  = isCOD ? 'COD' :
                     (order.payment_method || 'Online').toUpperCase();

  // 6. Totals
  const subtotal  = Number(order.subtotal  || 0);
  const discount  = Number(order.discount_amount || 0);
  const shipping  = Number(order.delivery_charge || 0);
  const total     = Number(order.total || 0);
  // GST back-calculated as 18 % of (total - shipping)
  const taxableAmt = total - shipping;
  const gst        = Number(( taxableAmt * 0.18 / 1.18 ).toFixed(2));

  // ─── Page setup ────────────────────────────────────────────────────────────
  const doc = new PDFDocument({
    size:    'A4',           // 595 × 842 pt
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    info: {
      Title:   `Invoice ${order.invoice_number}`,
      Author:  co.company_name,
      Subject: `Order ${order.order_id}`,
    },
  });

  const W = 595;
  const PAD = 36;          // outer left/right padding
  const INNER = W - PAD*2; // 523 pt usable width

  // ───────────────────────────────────────────────────────────────────────────
  // Helpers
  // ───────────────────────────────────────────────────────────────────────────
  const line = (y, x1 = PAD, x2 = W - PAD, w = 0.5, color = '#CCCCCC') => {
    doc.save().strokeColor(color).lineWidth(w).moveTo(x1, y).lineTo(x2, y).stroke().restore();
  };

  const rect = (x, y, w, h, fill) => {
    doc.save().rect(x, y, w, h).fill(fill).restore();
  };

  const text = (str, x, y, opts = {}) => {
    doc.text(str, x, y, opts);
  };

  // ───────────────────────────────────────────────────────────────────────────
  // SECTION 1 – HEADER  (y 28 → 95)
  // ───────────────────────────────────────────────────────────────────────────
  let y = 28;

  // NOREN wordmark
  doc.font('Helvetica-Bold').fontSize(32).fillColor('#000000');
  text('NOREN', PAD, y);

  // tagline
  doc.font('Helvetica').fontSize(7.5).fillColor('#555555');
  const tagline = (co.company_tagline || 'FASHION BEYOND TRENDS').toUpperCase();
  // letter-spaced tagline using character-by-character
  let tx = PAD;
  const typos = y + 42;
  for (const ch of tagline) {
    doc.text(ch, tx, typos, { lineBreak: false });
    tx += (ch === ' ' ? 5 : doc.widthOfString(ch) + 1.5);
  }

  // Vertical separator
  const sepX = PAD + 185;
  doc.save().strokeColor('#CCCCCC').lineWidth(0.8)
     .moveTo(sepX, y).lineTo(sepX, y + 72).stroke().restore();

  // Company info block (right side of header)
  const infoX = sepX + 18;
  let iy = y + 2;

  doc.font('Helvetica-Bold').fontSize(9).fillColor('#000000');
  text('Dinesh Global Enterprises Pvt Ltd', infoX, iy, { width: W - PAD - infoX });

  iy += 15;
  const iconSize = 8;

  // Address
  doc.font('Helvetica').fontSize(7.8).fillColor('#333333');
  doc.circle(infoX + iconSize/2, iy + 4, 2.5).fill('#000000');  // pin icon placeholder
  text(
    co.address || 'Silver Square Link, Sravan Choukdi, Bharuch, Gujarat – 392001',
    infoX + iconSize + 4, iy,
    { width: W - PAD - infoX - iconSize - 4, lineGap: 1 }
  );

  iy += 24;
  doc.rect(infoX, iy + 2, 8, 6).fill('#000000'); // email icon placeholder
  doc.font('Helvetica').fontSize(7.8).fillColor('#333333');
  text(co.email || 'support@norenfastion.shop', infoX + 12, iy, {});

  iy += 13;
  doc.circle(infoX + 4, iy + 4, 4).stroke('#000000'); // globe icon placeholder
  text(co.website || 'www.norenfastion.shop', infoX + 12, iy, {});

  // Header bottom rule
  y = 102;
  line(y, PAD, W - PAD, 1, '#000000');

  // ───────────────────────────────────────────────────────────────────────────
  // SECTION 2 – INVOICE TITLE + META  (y 110 → 170)
  // ───────────────────────────────────────────────────────────────────────────
  y = 112;

  // "INVOICE" large
  doc.font('Helvetica-Bold').fontSize(26).fillColor('#000000');
  text('INVOICE', PAD, y);

  // subtitle
  doc.font('Helvetica').fontSize(8).fillColor('#555555');
  text('Thank you for shopping with NOREN', PAD, y + 34);

  // Meta block (right side)
  const metaX     = PAD + 300;
  const metaLabelW = 100;
  const metaColX   = metaX + metaLabelW + 10;
  let   my         = y;

  const metaRow = (label, value, highlight = false) => {
    doc.font('Helvetica').fontSize(8).fillColor('#555555');
    text(label, metaX, my, { width: metaLabelW });

    doc.font('Helvetica').fontSize(8).fillColor('#000000');
    text(':', metaX + metaLabelW, my, { width: 10 });

    if (highlight) {
      // Pill background for status
      const valW = doc.widthOfString(value) + 14;
      const pillX = metaColX;
      const pillColor = isPaid ? '#E8F5E9' : '#FFF3E0';
      const textColor = isPaid ? '#2E7D32' : '#E65100';
      doc.save().roundedRect(pillX, my - 1, valW, 13, 3).fill(pillColor).restore();
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor(textColor);
      text(value, pillX + 7, my + 1, {});
    } else {
      doc.font('Helvetica').fontSize(8).fillColor('#000000');
      text(value, metaColX, my, {});
    }
    my += 14;
  };

  metaRow('Invoice No.', `#${order.invoice_number}`);
  metaRow('Order ID',    `#${order.order_id}`);
  metaRow('Invoice Date', fmtDate(order.created_at));
  metaRow('Payment Method', payMethod);
  metaRow('Status', statusText, true);

  // Rule after title section
  y = 180;
  line(y, PAD, W - PAD, 1, '#000000');

  // ───────────────────────────────────────────────────────────────────────────
  // SECTION 3 – BILL TO / SHIP TO  (y 188 → ~258)
  // ───────────────────────────────────────────────────────────────────────────
  y = 188;
  const colMid = PAD + INNER / 2;

  const addressBlock = (label, name, phone, addr, bx, by) => {
    doc.font('Helvetica-Bold').fontSize(7).fillColor('#888888');
    text(label, bx, by);

    by += 13;
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#000000');
    text(name || '', bx, by, { width: INNER/2 - 20 });

    by += 16;
    // Phone icon (simple circle)
    doc.save().circle(bx + 4, by + 5, 3.5).stroke('#000000').restore();
    doc.font('Helvetica').fontSize(8).fillColor('#333333');
    text(phone || '', bx + 12, by, { width: INNER/2 - 20 });

    by += 13;
    // Location icon
    doc.save().circle(bx + 4, by + 5, 3.5).fill('#000000').restore();
    doc.font('Helvetica').fontSize(8).fillColor('#333333');
    text(addr || '', bx + 12, by, { width: INNER/2 - 20, lineGap: 1.5 });

    return by + 36;
  };

  const customerName  = order.full_name || order.user_name || 'Customer';
  const customerPhone = order.mobile    || order.user_mobile || '';
  const customerAddr  = [
    order.address,
    order.landmark ? order.landmark + ',' : null,
    order.city,
    order.state ? order.state + ' – ' + order.pincode : order.pincode,
  ].filter(Boolean).join(', ');

  // Vertical separator between BILL TO and SHIP TO
  const btEnd = addressBlock('BILL TO', customerName, customerPhone, customerAddr, PAD, y);
  doc.save().strokeColor('#CCCCCC').lineWidth(0.8)
     .moveTo(colMid, y).lineTo(colMid, btEnd + 4).stroke().restore();
  addressBlock('SHIP TO', customerName, customerPhone, customerAddr, colMid + 16, y);

  // Rule after address section
  y = Math.max(btEnd + 10, 262);
  line(y, PAD, W - PAD, 1, '#000000');

  // ───────────────────────────────────────────────────────────────────────────
  // SECTION 4 – ITEMS TABLE
  // ───────────────────────────────────────────────────────────────────────────
  y += 2;

  // Column definitions
  const col = {
    num:   { x: PAD,          w: 22  },
    img:   { x: PAD + 22,     w: 50  },
    desc:  { x: PAD + 72,     w: 220 },
    qty:   { x: PAD + 292,    w: 60  },
    price: { x: PAD + 352,    w: 80  },
    total: { x: PAD + 432,    w: W - PAD - PAD - 432 },
  };

  // Header row
  const TH = y;
  const ROW_H = 22;
  rect(PAD, TH, INNER, ROW_H, '#000000');

  const thStyle = () => { doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFFFF'); };
  const thY = TH + 7;

  thStyle(); text('#',              col.num.x + 4,   thY);
  thStyle(); text('Product Details', col.desc.x,      thY);
  thStyle(); text('Qty',             col.qty.x + 15,  thY);
  thStyle(); text('Unit Price',      col.price.x,     thY);
  thStyle(); text('Total',           col.total.x,     thY);

  y = TH + ROW_H;

  // Item rows
  for (let i = 0; i < items.length; i++) {
    const item    = items[i];
    const rowH    = 56;
    const isEven  = i % 2 === 1;
    const rowBg   = isEven ? '#F9F9F9' : '#FFFFFF';

    rect(PAD, y, INNER, rowH, rowBg);
    line(y + rowH, PAD, W - PAD, 0.4, '#E0E0E0');

    const cy = y + rowH / 2;
    const textTopY = y + 10;

    // Row number
    doc.font('Helvetica').fontSize(8).fillColor('#000000');
    text(`${i + 1}`, col.num.x + 7, cy - 5);

    // Product image (best-effort)
    const imgBuf = await fetchImage(item.image_url);
    if (imgBuf) {
      try {
        doc.image(imgBuf, col.img.x + 2, y + 4, { width: 44, height: 48, fit: [44, 48] });
      } catch { /* skip bad image */ }
    }

    // Product name + size/colour
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#000000');
    text(item.title || 'Product', col.desc.x, textTopY, { width: col.desc.w });

    doc.font('Helvetica').fontSize(7.5).fillColor('#666666');
    const detail = [
      item.size  ? `Size: ${item.size}`  : null,
      item.color ? `Colour: ${item.color}` : null,
    ].filter(Boolean).join('  |  ');
    if (detail) text(detail, col.desc.x, textTopY + 14, { width: col.desc.w });

    // Qty
    doc.font('Helvetica').fontSize(8.5).fillColor('#000000');
    text(`${item.quantity}`, col.qty.x + 20, cy - 5);

    // Unit price
    text(fmt(item.price), col.price.x, cy - 5);

    // Line total
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#000000');
    text(fmt(item.price * item.quantity), col.total.x, cy - 5);

    y += rowH;
  }

  // Bottom rule after items
  line(y, PAD, W - PAD, 1, '#000000');

  // ───────────────────────────────────────────────────────────────────────────
  // SECTION 5 – PAYMENT INFO (left) + TOTALS (right)
  // ───────────────────────────────────────────────────────────────────────────
  y += 12;
  const payX   = PAD;
  const totX   = PAD + 290;
  const totW   = INNER - 290;
  let   py     = y;
  let   ty     = y;

  // Payment Info
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#000000');
  text('Payment Information', payX, py);
  py += 16;

  const piRow = (label, val) => {
    doc.font('Helvetica').fontSize(8).fillColor('#555555');
    text(label, payX, py, { width: 100 });
    doc.fillColor('#000000');
    text(':', payX + 100, py, { width: 10 });
    text(val || '—', payX + 115, py, { width: 150 });
    py += 13;
  };

  piRow('Payment Method',  payMethod);
  if (order.paytm_txn_id)
    piRow('Transaction ID', order.paytm_txn_id);
  piRow('Payment Status',  statusText);

  // Totals block
  const totRow = (label, val, bold = false, big = false) => {
    if (big) {
      rect(totX, ty, totW, 22, '#000000');
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#FFFFFF');
      text(label, totX + 10, ty + 6, { width: totW / 2 });
      text(val,   totX + totW / 2, ty + 6, { width: totW / 2 - 10, align: 'right' });
      ty += 22;
    } else {
      line(ty, totX, totX + totW, 0.4, '#E0E0E0');
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5)
         .fillColor(bold ? '#000000' : '#333333');
      text(label, totX + 10,            ty + 5, { width: totW / 2 - 10 });
      text(val,   totX + totW / 2,      ty + 5, { width: totW / 2 - 10, align: 'right' });
      ty += 20;
    }
  };

  totRow('Subtotal',         fmt(subtotal));
  if (discount > 0)
    totRow('Discount',       `- ${fmt(discount)}`);
  totRow('Shipping Charges', shipping === 0 ? '₹0' : fmt(shipping));
  totRow(`GST (18%)`,        fmt(gst));
  totRow('Grand Total',      fmt(total), false, true);

  y = Math.max(py, ty) + 18;
  line(y, PAD, W - PAD, 1, '#000000');

  // ───────────────────────────────────────────────────────────────────────────
  // SECTION 6 – BARCODE + QR + ASSISTANCE
  // ───────────────────────────────────────────────────────────────────────────
  y += 14;

  const barX   = PAD;
  const barW   = 160;
  const barH   = 48;
  const qrX    = barX + barW + 30;
  const qrSize = 72;
  const assX   = qrX + qrSize + 28;

  // Barcode
  if (barBuf) {
    try {
      doc.image(barBuf, barX, y, { width: barW, height: barH });
    } catch { /* skip */ }
  }
  doc.font('Helvetica-Bold').fontSize(8).fillColor('#000000');
  text(order.invoice_number, barX + barW / 2 - 25, y + barH + 4);

  // QR code
  if (qrBuf) {
    try {
      doc.image(qrBuf, qrX, y, { width: qrSize, height: qrSize });
    } catch { /* skip */ }
  }
  doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#000000');
  text('Scan QR Code to', qrX + qrSize + 8, y + 10);
  text('Track Your Order', qrX + qrSize + 8, y + 20);
  doc.font('Helvetica').fontSize(7).fillColor('#555555');
  text(co.website + '/track', qrX + qrSize + 8, y + 32, { width: 90 });

  // Assistance
  doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#000000');
  text('For Any Assistance',  assX, y + 10, { width: 120 });
  doc.font('Helvetica').fontSize(7.5).fillColor('#333333');
  text(co.phone   || '+91 9104958505', assX, y + 22, { width: 120 });
  text(co.email   || 'support@norenfastion.shop', assX, y + 34, { width: 120 });

  y += qrSize + 18;
  line(y, PAD, W - PAD, 1, '#000000');

  // ───────────────────────────────────────────────────────────────────────────
  // SECTION 7 – FEATURE STRIP
  // ───────────────────────────────────────────────────────────────────────────
  y += 10;
  const features = [
    '✓  Secure Payments',
    '⚡  Fast Delivery',
    '↩  Easy Returns',
    '✆  Dedicated Support',
  ];
  const featureW = INNER / features.length;
  features.forEach((f, idx) => {
    doc.font('Helvetica').fontSize(7.5).fillColor('#333333');
    text(f, PAD + idx * featureW, y, { width: featureW, align: 'center' });
  });

  y += 20;
  line(y, PAD, W - PAD, 0.5, '#CCCCCC');

  // ───────────────────────────────────────────────────────────────────────────
  // SECTION 8 – NOTES + CLOSING LINE
  // ───────────────────────────────────────────────────────────────────────────
  y += 10;

  doc.font('Helvetica-Bold').fontSize(8).fillColor('#000000');
  text('Note:', PAD, y);
  y += 12;

  const notes = [
    'This invoice is computer generated and does not require a signature.',
    'For any queries, please contact us at ' + (co.email || 'support@norenfastion.shop'),
    'Returns & Exchanges are not applicable on customised products.',
  ];
  doc.font('Helvetica').fontSize(7.5).fillColor('#444444');
  notes.forEach(n => {
    text('•  ' + n, PAD + 8, y, { width: INNER / 2 });
    y += 12;
  });

  // Closing tagline (bottom right)
  const closeY = y - notes.length * 12 + 4;
  doc.font('Helvetica-Bold').fontSize(10).fillColor('#000000');
  text('STAY STYLISH. STAY UNIQUE.', W / 2, closeY, { width: W / 2 - PAD, align: 'right' });
  doc.font('Helvetica').fontSize(8).fillColor('#555555');
  text('— TEAM NOREN —', W / 2, closeY + 14, { width: W / 2 - PAD, align: 'right' });

  // Final bottom rule
  const finalY = y + 8;
  line(finalY, PAD, W - PAD, 1, '#000000');

  return { doc, invoiceNumber: order.invoice_number };
};

// ─── Fetch by token ─────────────────────────────────────────────────────────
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
