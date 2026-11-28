/**
 * Automatic Invoice Delivery Service
 * Sends invoices automatically via email and WhatsApp when order is placed
 */

const { pool } = require('../config/db');
const { generateInvoicePDF, getCompanySettings } = require('./invoiceGenerator');
const { sendMail } = require('./mailService');
const whatsappService = require('../services/whatsappService');

/**
 * Send invoice automatically to customer via email and WhatsApp
 * Called after successful order placement
 */
async function sendInvoiceAutomatically(orderId, userId) {
  try {
    console.log(`📧 Auto-sending invoice for order ID: ${orderId}`);

    // Get order details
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
      console.error(`Order ${orderId} not found for automatic invoice delivery`);
      return { success: false, error: 'Order not found' };
    }

    const order = orderResult.rows[0];

    // Check if invoice is generated
    if (!order.invoice_number || !order.invoice_token) {
      console.log(`Invoice not yet generated for order ${orderId}, skipping auto-delivery`);
      return { success: false, error: 'Invoice not generated yet' };
    }

    // Get company settings
    const company = await getCompanySettings();

    // Prepare results
    const results = {
      orderId,
      invoiceNumber: order.invoice_number,
      email: { sent: false, error: null },
      whatsapp: { sent: false, error: null }
    };

    // ══════════════════════════════════════════════════════════════════════
    // 1. Send via Email with PDF Attachment
    // ══════════════════════════════════════════════════════════════════════
    try {
      const targetEmail = order.email || order.user_email;
      
      if (targetEmail) {
        console.log(`📧 Sending invoice via email to: ${targetEmail}`);

        // Generate PDF
        const { doc, invoiceNumber } = await generateInvoicePDF(orderId);

        // Convert PDF stream to buffer
        const chunks = [];
        doc.on('data', (chunk) => chunks.push(chunk));
        
        await new Promise((resolve, reject) => {
          doc.on('end', resolve);
          doc.on('error', reject);
          doc.end();
        });

        const pdfBuffer = Buffer.concat(chunks);

        // Create professional email content
        const emailSubject = `Your Invoice ${order.invoice_number} - Order Confirmation | ${company.company_name}`;
        
        const emailBody = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
    .container { max-width: 600px; margin: 0 auto; background: #ffffff; }
    .header { background: linear-gradient(135deg, #4A90E2 0%, #357ABD 100%); color: #ffffff; padding: 40px 20px; text-align: center; }
    .header h1 { margin: 0 0 10px 0; font-size: 28px; font-weight: 900; }
    .header p { margin: 0; font-size: 14px; opacity: 0.95; }
    .content { padding: 40px 30px; }
    .greeting { font-size: 18px; font-weight: 600; color: #111827; margin-bottom: 20px; }
    .message { font-size: 15px; color: #374151; margin-bottom: 25px; line-height: 1.7; }
    .invoice-box { background: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 10px; padding: 25px; margin: 25px 0; }
    .invoice-details { margin: 0; }
    .invoice-details dt { font-size: 13px; color: #6B7280; font-weight: 500; margin-bottom: 5px; }
    .invoice-details dd { font-size: 15px; color: #111827; font-weight: 700; margin: 0 0 15px 0; }
    .items-summary { background: #ffffff; border: 1px solid #E5E7EB; border-radius: 8px; padding: 20px; margin: 20px 0; }
    .items-summary h3 { margin: 0 0 15px 0; font-size: 16px; color: #111827; }
    .item { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #F3F4F6; }
    .item:last-child { border-bottom: none; }
    .item-name { font-size: 14px; color: #374151; }
    .item-qty { font-size: 13px; color: #6B7280; }
    .total-box { background: #4A90E2; color: #ffffff; padding: 20px; border-radius: 8px; text-align: center; margin: 25px 0; }
    .total-box .label { font-size: 14px; opacity: 0.9; margin-bottom: 5px; }
    .total-box .amount { font-size: 32px; font-weight: 900; }
    .cta-button { display: inline-block; background: #4A90E2; color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-size: 15px; font-weight: 600; margin: 20px 0; }
    .footer { background: #F9FAFB; padding: 30px 20px; text-align: center; border-top: 1px solid #E5E7EB; }
    .footer-links { margin: 15px 0; }
    .footer-links a { color: #4A90E2; text-decoration: none; margin: 0 10px; font-size: 13px; }
    .footer-note { font-size: 12px; color: #9CA3AF; margin-top: 15px; }
    .contact-info { margin: 20px 0; padding: 20px; background: #ffffff; border: 1px solid #E5E7EB; border-radius: 8px; }
    .contact-info p { margin: 5px 0; font-size: 13px; color: #6B7280; }
    .highlight { color: #4A90E2; font-weight: 600; }
  </style>
</head>
<body>
  <div class="container">
    <!-- Header -->
    <div class="header">
      <h1>${company.company_name}</h1>
      <p>${company.company_tagline || 'Premium Fashion & Lifestyle'}</p>
    </div>

    <!-- Content -->
    <div class="content">
      <div class="greeting">Hello ${order.full_name}! 👋</div>
      
      <div class="message">
        <p>Thank you for your order! We're excited to process your purchase and get it delivered to you as soon as possible.</p>
        <p>Your invoice is attached to this email. You can also download it anytime from your account.</p>
      </div>

      <!-- Invoice Details -->
      <div class="invoice-box">
        <dl class="invoice-details">
          <dt>Invoice Number</dt>
          <dd>${order.invoice_number}</dd>
          
          <dt>Order ID</dt>
          <dd>${order.order_id}</dd>
          
          <dt>Order Date</dt>
          <dd>${new Date(order.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</dd>
          
          <dt>Payment Method</dt>
          <dd>${order.payment_method.toUpperCase()}</dd>
        </dl>
      </div>

      <!-- Items Summary -->
      <div class="items-summary">
        <h3>Order Summary</h3>
        ${order.items ? order.items.map(item => `
          <div class="item">
            <div>
              <div class="item-name">${item.title}</div>
              <div class="item-qty">Size: ${item.size} × Qty: ${item.quantity}</div>
            </div>
            <div class="item-name">₹${(item.price * item.quantity).toLocaleString('en-IN')}</div>
          </div>
        `).join('') : ''}
      </div>

      <!-- Total -->
      <div class="total-box">
        <div class="label">Total Amount</div>
        <div class="amount">₹${Number(order.total).toLocaleString('en-IN')}</div>
      </div>

      <!-- Delivery Address -->
      <div class="contact-info">
        <p><strong>📍 Delivery Address:</strong></p>
        <p>${order.address}${order.landmark ? ', ' + order.landmark : ''}</p>
        <p>${order.city}, ${order.state} - ${order.pincode}</p>
        <p><strong>📞 Contact:</strong> ${order.mobile}</p>
      </div>

      <div class="message">
        <p>🎉 <strong>What's Next?</strong></p>
        <ul style="margin: 10px 0; padding-left: 20px;">
          <li>Your order is being processed</li>
          <li>You'll receive tracking details once shipped</li>
          <li>Estimated delivery: 3-7 business days</li>
        </ul>
      </div>
    </div>

    <!-- Footer -->
    <div class="footer">
      <div class="contact-info" style="border: none;">
        <p><strong>Need Help?</strong></p>
        <p>📧 Email: ${company.email}</p>
        <p>📱 Phone: ${company.phone}</p>
        <p>🌐 Website: ${company.website}</p>
      </div>
      
      <div class="footer-links">
        <a href="https://${company.website}/orders">My Orders</a> •
        <a href="https://${company.website}/track-query">Track Order</a> •
        <a href="https://${company.website}/contact">Contact Support</a>
      </div>
      
      <div class="footer-note">
        <p>This is an automated email. Please do not reply to this email.</p>
        <p>© ${new Date().getFullYear()} ${company.company_name}. All rights reserved.</p>
      </div>
    </div>
  </div>
</body>
</html>
        `;

        // Send email
        await sendMail(
          targetEmail,
          emailSubject,
          emailBody,
          [{
            filename: `Invoice_${order.invoice_number}.pdf`,
            content: pdfBuffer,
            contentType: 'application/pdf'
          }]
        );

        results.email.sent = true;
        console.log(`✅ Invoice email sent successfully to ${targetEmail}`);

        // Track email delivery
        await pool.query(
          `INSERT INTO src_invoice_downloads (order_id, invoice_number, downloaded_by, download_type, ip_address)
           VALUES ($1, $2, $3, $4, $5)`,
          [orderId, order.invoice_number, userId, 'email', 'auto-delivery']
        );

      } else {
        console.log(`No email address found for order ${orderId}`);
        results.email.error = 'No email address';
      }
    } catch (emailError) {
      console.error('Email delivery error:', emailError);
      results.email.error = emailError.message;
    }

    // ══════════════════════════════════════════════════════════════════════
    // 2. Send via WhatsApp with Invoice Link
    // ══════════════════════════════════════════════════════════════════════
    try {
      if (order.mobile) {
        console.log(`📱 Sending invoice via WhatsApp to: ${order.mobile}`);

        const baseUrl = process.env.SITE_URL || 'https://www.norenfastion.shop';
        const invoiceUrl = `${baseUrl}/invoice/${order.invoice_token}`;

        // Professional WhatsApp message
        const whatsappMessage = `🎉 *Order Confirmed!* 

Hi ${order.full_name},

Thank you for your order at *${company.company_name}*! 

📋 *Order Details:*
━━━━━━━━━━━━━━━
🧾 Invoice: *${order.invoice_number}*
📦 Order ID: ${order.order_id}
📅 Date: ${new Date(order.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
💰 Amount: *₹${Number(order.total).toLocaleString('en-IN')}*
💳 Payment: ${order.payment_method.toUpperCase()}

📍 *Delivery Address:*
${order.address}${order.landmark ? ', ' + order.landmark : ''}
${order.city}, ${order.state} - ${order.pincode}

🧾 *View Your Invoice:*
${invoiceUrl}

✨ *What's Next?*
• Your order is being processed
• Track updates on our website
• Estimated delivery: 3-7 days

📞 *Need Help?*
Contact us: ${company.phone}
Email: ${company.email}

Thank you for shopping with us! 🛍️

━━━━━━━━━━━━━━━
_${company.company_name}_
${company.website}`;

        // Send WhatsApp message via whatsappService
        const instanceName = process.env.WA_DEFAULT_INSTANCE || 'default';
        await whatsappService.sendMessage(instanceName, order.mobile, whatsappMessage);

        results.whatsapp.sent = true;
        console.log(`✅ Invoice WhatsApp sent successfully to ${order.mobile}`);

        // Track WhatsApp delivery
        await pool.query(
          `INSERT INTO src_invoice_downloads (order_id, invoice_number, downloaded_by, download_type, ip_address)
           VALUES ($1, $2, $3, $4, $5)`,
          [orderId, order.invoice_number, userId, 'whatsapp', 'auto-delivery']
        );

      } else {
        console.log(`No mobile number found for order ${orderId}`);
        results.whatsapp.error = 'No mobile number';
      }
    } catch (whatsappError) {
      console.error('WhatsApp delivery error:', whatsappError);
      results.whatsapp.error = whatsappError.message;
    }

    console.log(`✅ Automatic invoice delivery completed for order ${orderId}:`, results);
    return { success: true, results };

  } catch (error) {
    console.error('Automatic invoice delivery error:', error);
    return { success: false, error: error.message };
  }
}

module.exports = {
  sendInvoiceAutomatically
};
