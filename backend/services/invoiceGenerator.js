/**
 * Professional Invoice Generator Service
 * Generates premium, industry-standard PDF invoices with QR codes
 */

const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const crypto = require('crypto');
const { pool } = require('../config/db');

// ══════════════════════════════════════════════════════════════════════════════
// Helper Functions
// ══════════════════════════════════════════════════════════════════════════════

const formatCurrency = (amount) => {
  return `₹${Number(amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const formatDate = (date) => {
  return new Date(date).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

const generateInvoiceToken = () => {
  return crypto.randomBytes(32).toString('base64url');
};

// ══════════════════════════════════════════════════════════════════════════════
// Get Company Settings
// ══════════════════════════════════════════════════════════════════════════════
const getCompanySettings = async () => {
  const result = await pool.query('SELECT * FROM src_company_settings LIMIT 1');
  if (result.rows.length === 0) {
    // Return defaults if not configured
    return {
      company_name: 'NOREN Fashion',
      company_tagline: 'Premium Fashion & Lifestyle',
      address: 'SURAT, GUJARAT - 395001, INDIA',
      phone: '+91 798 462 6447',
      email: 'supportnoren1@gmail.com',
      website: 'www.norenfastion.shop',
      invoice_footer: 'Thank you for shopping with us!',
      logo_url: null,
      signature_url: null,
      gstin: null,
      pan: null
    };
  }
  return result.rows[0];
};

// ══════════════════════════════════════════════════════════════════════════════
// Generate QR Code for Invoice
// ══════════════════════════════════════════════════════════════════════════════
const generateInvoiceQR = async (invoiceNumber, token) => {
  const baseUrl = process.env.SITE_URL || 'https://www.norenfastion.shop';
  const invoiceUrl = `${baseUrl}/invoice/${token}`;
  
  // Generate QR code as data URL
  const qrDataUrl = await QRCode.toDataURL(invoiceUrl, {
    errorCorrectionLevel: 'M',
    type: 'image/png',
    width: 150,
    margin: 1
  });
  
  return { qrDataUrl, invoiceUrl };
};

// ══════════════════════════════════════════════════════════════════════════════
// Main PDF Generation Function
// ══════════════════════════════════════════════════════════════════════════════
const generateInvoicePDF = async (orderId) => {
  // Fetch order details with items
  const orderResult = await pool.query(`
    SELECT o.*, 
      (SELECT json_agg(json_build_object(
        'title', oi.title,
        'size', oi.size,
        'quantity', oi.quantity,
        'price', oi.price,
        'image_url', oi.image_url
      )) FROM src_order_items oi WHERE oi.order_id = o.id) as items,
      u.name as user_name,
      u.email as user_email
    FROM src_orders o
    LEFT JOIN src_users u ON u.id = o.user_id
    WHERE o.id = $1
  `, [orderId]);

  if (orderResult.rows.length === 0) {
    throw new Error('Order not found');
  }

  const order = orderResult.rows[0];
  const items = order.items || [];

  // Ensure invoice number and token exist
  if (!order.invoice_number) {
    throw new Error('Invoice number not generated for this order');
  }

  let invoiceToken = order.invoice_token;
  if (!invoiceToken) {
    invoiceToken = generateInvoiceToken();
    await pool.query(
      'UPDATE src_orders SET invoice_token = $1 WHERE id = $2',
      [invoiceToken, orderId]
    );
  }

  // Get company settings
  const company = await getCompanySettings();

  // Generate QR code
  const { qrDataUrl, invoiceUrl } = await generateInvoiceQR(order.invoice_number, invoiceToken);

  // Store QR data in database
  await pool.query(
    'UPDATE src_orders SET invoice_qr_data = $1 WHERE id = $2',
    [invoiceUrl, orderId]
  );

  // Create PDF document
  const doc = new PDFDocument({
    size: 'A4',
    margin: 50,
    info: {
      Title: `Invoice ${order.invoice_number}`,
      Author: company.company_name,
      Subject: `Invoice for Order ${order.order_id}`,
      Keywords: 'invoice, order, receipt'
    }
  });

  // ════════════════════════════════════════════════════════════════════════════
  // PDF LAYOUT - HEADER
  // ════════════════════════════════════════════════════════════════════════════
  
  // Logo and Company Name (Left)
  doc.fontSize(24).font('Helvetica-Bold').text(company.company_name, 50, 50);
  doc.fontSize(10).font('Helvetica').fillColor('#666666').text(company.company_tagline, 50, 78);
  
  // INVOICE Title (Right)
  doc.fontSize(28).font('Helvetica-Bold').fillColor('#000000').text('INVOICE', 400, 50, { align: 'right' });
  doc.fontSize(11).font('Helvetica').fillColor('#666666').text(order.invoice_number, 400, 82, { align: 'right' });

  // Horizontal line
  doc.moveTo(50, 110).lineTo(545, 110).strokeColor('#CCCCCC').stroke();

  // ════════════════════════════════════════════════════════════════════════════
  // COMPANY & CUSTOMER DETAILS (Two Columns)
  // ════════════════════════════════════════════════════════════════════════════
  
  let yPos = 130;

  // Left Column - From (Company)
  doc.fontSize(10).font('Helvetica-Bold').fillColor('#000000').text('FROM:', 50, yPos);
  yPos += 15;
  doc.fontSize(10).font('Helvetica-Bold').text(company.company_name, 50, yPos);
  yPos += 14;
  doc.fontSize(9).font('Helvetica').fillColor('#333333').text(company.address, 50, yPos, { width: 200 });
  yPos += 28;
  doc.text(`Phone: ${company.phone}`, 50, yPos);
  yPos += 12;
  doc.text(`Email: ${company.email}`, 50, yPos);
  yPos += 12;
  doc.text(`Website: ${company.website}`, 50, yPos);
  
  if (company.gstin) {
    yPos += 12;
    doc.text(`GSTIN: ${company.gstin}`, 50, yPos);
  }

  // Right Column - To (Customer)
  yPos = 130;
  doc.fontSize(10).font('Helvetica-Bold').fillColor('#000000').text('BILL TO:', 320, yPos);
  yPos += 15;
  doc.fontSize(10).font('Helvetica-Bold').text(order.full_name, 320, yPos);
  yPos += 14;
  doc.fontSize(9).font('Helvetica').fillColor('#333333');
  const customerAddress = `${order.address}${order.landmark ? ', ' + order.landmark : ''}\n${order.city}, ${order.state} - ${order.pincode}`;
  doc.text(customerAddress, 320, yPos, { width: 200 });
  yPos += 40;
  doc.text(`Phone: ${order.mobile}`, 320, yPos);
  yPos += 12;
  if (order.email) {
    doc.text(`Email: ${order.email}`, 320, yPos);
  }

  // Invoice metadata
  yPos = 130;
  doc.fontSize(9).font('Helvetica').fillColor('#666666');
  doc.text(`Invoice Date:`, 450, yPos, { continued: true }).font('Helvetica-Bold').fillColor('#000000').text(` ${formatDate(order.invoice_generated_at || order.created_at)}`, { align: 'right' });
  yPos += 12;
  doc.font('Helvetica').fillColor('#666666').text(`Order ID:`, 450, yPos, { continued: true }).font('Helvetica-Bold').fillColor('#000000').text(` ${order.order_id}`, { align: 'right' });
  yPos += 12;
  doc.font('Helvetica').fillColor('#666666').text(`Payment:`, 450, yPos, { continued: true }).font('Helvetica-Bold').fillColor('#000000').text(` ${order.payment_method.toUpperCase()}`, { align: 'right' });
  
  // Add payment details based on status
  if (order.payment_status === 'paid' && order.payment_method !== 'cod') {
    // Online payment completed
    yPos += 12;
    doc.font('Helvetica').fillColor('#666666').text(`Status:`, 450, yPos, { continued: true }).font('Helvetica-Bold').fillColor('#27AE60').text(` PAID`, { align: 'right' });
    
    if (order.paytm_txn_id) {
      yPos += 12;
      doc.font('Helvetica').fillColor('#666666').text(`Txn ID:`, 450, yPos);
      doc.font('Helvetica-Bold').fillColor('#000000').text(`${order.paytm_txn_id.substring(0, 20)}`, 450, yPos + 10, { align: 'right' });
      yPos += 10;
    }
  } else if (order.payment_status === 'paid' && order.payment_method === 'cod') {
    // COD payment received
    yPos += 12;
    doc.font('Helvetica').fillColor('#666666').text(`Status:`, 450, yPos, { continued: true }).font('Helvetica-Bold').fillColor('#27AE60').text(` PAID ON DELIVERY`, { align: 'right' });
  } else if (order.payment_status === 'pending' && order.payment_method === 'cod') {
    // COD order - payment not yet received
    yPos += 12;
    doc.font('Helvetica').fillColor('#666666').text(`Status:`, 450, yPos, { continued: true }).font('Helvetica-Bold').fillColor('#E74C3C').text(` PAYMENT PENDING`, { align: 'right' });
  } else if (order.payment_status === 'unpaid') {
    // Explicitly unpaid
    yPos += 12;
    doc.font('Helvetica').fillColor('#666666').text(`Status:`, 450, yPos, { continued: true }).font('Helvetica-Bold').fillColor('#E74C3C').text(` UNPAID`, { align: 'right' });
  } else {
    // Other pending statuses
    yPos += 12;
    doc.font('Helvetica').fillColor('#666666').text(`Status:`, 450, yPos, { continued: true }).font('Helvetica-Bold').fillColor('#F39C12').text(` PENDING`, { align: 'right' });
  }

  // ════════════════════════════════════════════════════════════════════════════
  // ITEMS TABLE
  // ════════════════════════════════════════════════════════════════════════════
  
  yPos = 280;
  
  // Table header background
  doc.rect(50, yPos, 495, 25).fillAndStroke('#4A90E2', '#4A90E2');
  
  // Table headers
  doc.fontSize(9).font('Helvetica-Bold').fillColor('#FFFFFF');
  doc.text('#', 60, yPos + 8, { width: 20 });
  doc.text('ITEM DESCRIPTION', 90, yPos + 8, { width: 200 });
  doc.text('SIZE', 300, yPos + 8, { width: 50, align: 'center' });
  doc.text('QTY', 360, yPos + 8, { width: 40, align: 'center' });
  doc.text('PRICE', 410, yPos + 8, { width: 60, align: 'right' });
  doc.text('AMOUNT', 480, yPos + 8, { width: 65, align: 'right' });

  yPos += 25;

  // Table rows
  let rowColor = '#F9F9F9';
  items.forEach((item, index) => {
    const lineTotal = item.price * item.quantity;
    const rowHeight = 30;
    
    // Alternate row colors
    if (index % 2 === 0) {
      doc.rect(50, yPos, 495, rowHeight).fillAndStroke(rowColor, '#EEEEEE');
    } else {
      doc.rect(50, yPos, 495, rowHeight).stroke('#EEEEEE');
    }

    doc.fontSize(9).font('Helvetica').fillColor('#000000');
    doc.text(index + 1, 60, yPos + 10, { width: 20 });
    doc.text(item.title, 90, yPos + 10, { width: 200 });
    doc.text(item.size || '-', 300, yPos + 10, { width: 50, align: 'center' });
    doc.text(item.quantity.toString(), 360, yPos + 10, { width: 40, align: 'center' });
    doc.text(formatCurrency(item.price), 410, yPos + 10, { width: 60, align: 'right' });
    doc.text(formatCurrency(lineTotal), 480, yPos + 10, { width: 65, align: 'right' });

    yPos += rowHeight;
  });

  // ════════════════════════════════════════════════════════════════════════════
  // CALCULATION BREAKDOWN
  // ════════════════════════════════════════════════════════════════════════════
  
  yPos += 20;

  doc.fontSize(9).font('Helvetica').fillColor('#333333');
  
  // Subtotal
  doc.text('Subtotal:', 400, yPos);
  doc.text(formatCurrency(order.subtotal), 480, yPos, { width: 65, align: 'right' });
  yPos += 15;

  // Discount
  if (order.discount_amount > 0) {
    doc.fillColor('#E74C3C');
    doc.text('Discount:', 400, yPos);
    if (order.coupon_code) {
      doc.fontSize(8).text(`(${order.coupon_code})`, 400, yPos + 10);
    }
    doc.fontSize(9).text(`- ${formatCurrency(order.discount_amount)}`, 480, yPos, { width: 65, align: 'right' });
    yPos += order.coupon_code ? 25 : 15;
    doc.fillColor('#333333');
  }

  // Delivery Charge
  doc.text('Delivery Charge:', 400, yPos);
  if (order.free_delivery_applied) {
    doc.fillColor('#27AE60').text('FREE', 480, yPos, { width: 65, align: 'right' });
  } else {
    doc.fillColor('#333333').text(formatCurrency(order.delivery_charge), 480, yPos, { width: 65, align: 'right' });
  }
  yPos += 15;

  // Taxes (if applicable)
  const taxAmount = 0; // Add tax calculation if needed
  if (taxAmount > 0) {
    doc.fillColor('#333333').text('Tax (GST):', 400, yPos);
    doc.text(formatCurrency(taxAmount), 480, yPos, { width: 65, align: 'right' });
    yPos += 15;
  }

  // Total line
  doc.moveTo(400, yPos).lineTo(545, yPos).strokeColor('#CCCCCC').stroke();
  yPos += 10;

  // Grand Total
  doc.fontSize(11).font('Helvetica-Bold').fillColor('#000000');
  doc.text('TOTAL AMOUNT:', 400, yPos);
  doc.fontSize(13).text(formatCurrency(order.total), 480, yPos, { width: 65, align: 'right' });

  // ════════════════════════════════════════════════════════════════════════════
  // PAYMENT STATUS BADGE
  // ════════════════════════════════════════════════════════════════════════════
  
  yPos += 30;
  // Determine status text and color based on payment method and status
  let statusText, statusColor;
  
  if (order.payment_status === 'paid') {
    statusText = 'PAID';
    statusColor = '#27AE60'; // Green
  } else if (order.payment_status === 'pending' && order.payment_method === 'cod') {
    statusText = 'PAYMENT PENDING';
    statusColor = '#E74C3C'; // Red for COD pending
  } else if (order.payment_status === 'unpaid') {
    statusText = 'UNPAID';
    statusColor = '#E74C3C'; // Red
  } else {
    statusText = 'PENDING';
    statusColor = '#F39C12'; // Orange
  }
  
  doc.fontSize(10).font('Helvetica-Bold').fillColor(statusColor);
  doc.text(`Payment Status: ${statusText}`, 400, yPos);

  // ════════════════════════════════════════════════════════════════════════════
  // QR CODE & SIGNATURE SECTION
  // ════════════════════════════════════════════════════════════════════════════
  
  yPos = 650;

  // QR Code (Left)
  const qrImage = Buffer.from(qrDataUrl.split(',')[1], 'base64');
  doc.image(qrImage, 50, yPos, { width: 100, height: 100 });
  doc.fontSize(8).font('Helvetica').fillColor('#666666').text('Scan to verify', 50, yPos + 105, { width: 100, align: 'center' });
  doc.fontSize(7).text(order.invoice_number, 50, yPos + 115, { width: 100, align: 'center' });

  // Signature (Right)
  if (company.signature_url) {
    // Add signature image if available
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#000000').text('Authorized Signature', 420, yPos);
    // doc.image(company.signature_url, 420, yPos + 15, { width: 120, height: 50 });
    doc.fontSize(8).font('Helvetica').fillColor('#666666').text(company.company_name, 420, yPos + 70);
  } else {
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#000000').text('Authorized Signature', 420, yPos);
    doc.moveTo(420, yPos + 60).lineTo(530, yPos + 60).strokeColor('#CCCCCC').stroke();
    doc.fontSize(8).font('Helvetica').fillColor('#666666').text(company.company_name, 420, yPos + 65);
  }

  // ════════════════════════════════════════════════════════════════════════════
  // FOOTER
  // ════════════════════════════════════════════════════════════════════════════
  
  doc.fontSize(9).font('Helvetica-Oblique').fillColor('#999999').text(
    company.invoice_footer || 'Thank you for shopping with us!',
    50,
    760,
    { width: 495, align: 'center' }
  );

  doc.fontSize(7).fillColor('#CCCCCC').text(
    `This is a computer-generated invoice and does not require a physical signature. | Invoice generated on ${formatDate(new Date())}`,
    50,
    775,
    { width: 495, align: 'center' }
  );

  // Terms and conditions (if available)
  if (company.terms_conditions) {
    doc.fontSize(7).fillColor('#999999').text(
      `Terms: ${company.terms_conditions}`,
      50,
      785,
      { width: 495, align: 'center' }
    );
  }

  return { doc, invoiceNumber: order.invoice_number, invoiceToken };
};

// ══════════════════════════════════════════════════════════════════════════════
// Get Invoice by Token (Public Access)
// ══════════════════════════════════════════════════════════════════════════════
const getInvoiceByToken = async (token) => {
  const result = await pool.query(`
    SELECT o.*, 
      (SELECT json_agg(json_build_object(
        'title', oi.title,
        'size', oi.size,
        'quantity', oi.quantity,
        'price', oi.price,
        'image_url', oi.image_url
      )) FROM src_order_items oi WHERE oi.order_id = o.id) as items,
      u.name as user_name,
      u.email as user_email
    FROM src_orders o
    LEFT JOIN src_users u ON u.id = o.user_id
    WHERE o.invoice_token = $1
  `, [token]);

  if (result.rows.length === 0) {
    return null;
  }

  return result.rows[0];
};

// ══════════════════════════════════════════════════════════════════════════════
// Search Invoice by Invoice Number
// ══════════════════════════════════════════════════════════════════════════════
const searchInvoiceByNumber = async (invoiceNumber) => {
  const result = await pool.query(`
    SELECT o.*, 
      (SELECT json_agg(json_build_object(
        'title', oi.title,
        'size', oi.size,
        'quantity', oi.quantity,
        'price', oi.price,
        'image_url', oi.image_url
      )) FROM src_order_items oi WHERE oi.order_id = o.id) as items,
      u.name as user_name,
      u.email as user_email
    FROM src_orders o
    LEFT JOIN src_users u ON u.id = o.user_id
    WHERE o.invoice_number = $1
  `, [invoiceNumber]);

  if (result.rows.length === 0) {
    return null;
  }

  return result.rows[0];
};

module.exports = {
  generateInvoicePDF,
  getInvoiceByToken,
  searchInvoiceByNumber,
  generateInvoiceQR,
  getCompanySettings
};
