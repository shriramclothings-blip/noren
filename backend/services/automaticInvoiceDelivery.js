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

        // Email subject
        const emailSubject = `Invoice ${order.invoice_number} - Your NOREN Order #${order.order_id}`;

        // Items rows HTML
        const itemsHtml = (order.items || []).map(item => `
          <tr>
            <td style="padding:10px 12px;border-bottom:1px solid #F0F0F0;font-size:13px;color:#222;">
              ${item.title || 'Product'}
              ${item.size ? `<br><span style="font-size:11px;color:#888;">Size: ${item.size}</span>` : ''}
            </td>
            <td style="padding:10px 12px;border-bottom:1px solid #F0F0F0;font-size:13px;color:#222;text-align:center;">${item.quantity}</td>
            <td style="padding:10px 12px;border-bottom:1px solid #F0F0F0;font-size:13px;color:#222;text-align:right;">Rs. ${Number(item.price).toLocaleString('en-IN', {minimumFractionDigits:2})}</td>
            <td style="padding:10px 12px;border-bottom:1px solid #F0F0F0;font-size:13px;font-weight:600;color:#000;text-align:right;">Rs. ${Number(item.price * item.quantity).toLocaleString('en-IN', {minimumFractionDigits:2})}</td>
          </tr>
        `).join('');

        const subtotal = Number(order.subtotal || 0);
        const discount = Number(order.discount_amount || 0);
        const shipping = Number(order.delivery_charge || 0);
        const total    = Number(order.total || 0);
        const isPaid   = order.payment_status === 'paid';
        const isCOD    = (order.payment_method || '').toLowerCase() === 'cod';
        const statusLabel = isPaid ? 'Paid' : isCOD ? 'Cash On Delivery' : 'Pending';
        const statusColor = isPaid ? '#2E7D32' : '#E65100';
        const statusBg    = isPaid ? '#E8F5E9'  : '#FFF3E0';
        const payMethod   = isCOD ? 'COD' : (order.payment_method || 'Online').toUpperCase();

        const discountRow = discount > 0 ? `
          <tr>
            <td style="padding:6px 0;font-size:13px;color:#555;">Discount</td>
            <td style="padding:6px 0;font-size:13px;color:#E65100;text-align:right;font-weight:600;">- Rs. ${discount.toLocaleString('en-IN', {minimumFractionDigits:2})}</td>
          </tr>` : '';

        const emailBody = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
</head>
<body style="margin:0;padding:0;background:#F5F5F5;font-family:'Segoe UI',Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#F5F5F5;padding:30px 0;">
<tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:4px;overflow:hidden;border:1px solid #E0E0E0;">

  <!-- HEADER -->
  <tr>
    <td style="background:#000000;padding:28px 36px;">
      <table width="100%" cellpadding="0" cellspacing="0">
        <tr>
          <td>
            <div style="font-size:28px;font-weight:900;color:#ffffff;letter-spacing:2px;">NOREN</div>
            <div style="font-size:9px;font-weight:400;color:#AAAAAA;letter-spacing:4px;margin-top:4px;">FASHION BEYOND TRENDS</div>
          </td>
          <td align="right" style="vertical-align:top;">
            <div style="font-size:11px;color:#AAAAAA;">Invoice No.</div>
            <div style="font-size:14px;font-weight:700;color:#ffffff;margin-top:2px;">${order.invoice_number}</div>
          </td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- INVOICE BANNER -->
  <tr>
    <td style="padding:24px 36px 16px;border-bottom:2px solid #000000;">
      <table width="100%" cellpadding="0" cellspacing="0">
        <tr>
          <td>
            <div style="font-size:22px;font-weight:900;color:#000000;">INVOICE</div>
            <div style="font-size:12px;color:#777777;margin-top:4px;">Thank you for shopping with NOREN</div>
          </td>
          <td align="right" style="vertical-align:top;">
            <table cellpadding="3" cellspacing="0">
              <tr>
                <td style="font-size:11px;color:#888;text-align:right;">Order ID</td>
                <td style="font-size:11px;color:#888;padding:0 6px;">:</td>
                <td style="font-size:11px;color:#000;font-weight:600;">#${order.order_id}</td>
              </tr>
              <tr>
                <td style="font-size:11px;color:#888;text-align:right;">Date</td>
                <td style="font-size:11px;color:#888;padding:0 6px;">:</td>
                <td style="font-size:11px;color:#000;">${new Date(order.created_at).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'})}</td>
              </tr>
              <tr>
                <td style="font-size:11px;color:#888;text-align:right;">Payment</td>
                <td style="font-size:11px;color:#888;padding:0 6px;">:</td>
                <td style="font-size:11px;color:#000;">${payMethod}</td>
              </tr>
              <tr>
                <td style="font-size:11px;color:#888;text-align:right;">Status</td>
                <td style="font-size:11px;color:#888;padding:0 6px;">:</td>
                <td><span style="background:${statusBg};color:${statusColor};font-size:10px;font-weight:700;padding:2px 8px;border-radius:3px;">${statusLabel}</span></td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- DELIVERY ADDRESS -->
  <tr>
    <td style="padding:20px 36px;background:#FAFAFA;border-bottom:1px solid #EEEEEE;">
      <div style="font-size:10px;font-weight:700;color:#888888;letter-spacing:1px;margin-bottom:8px;">DELIVER TO</div>
      <div style="font-size:14px;font-weight:700;color:#000000;">${order.full_name || order.user_name || 'Customer'}</div>
      <div style="font-size:12px;color:#555555;margin-top:4px;">${order.mobile || ''}</div>
      <div style="font-size:12px;color:#555555;margin-top:2px;">
        ${[order.address, order.landmark, order.city, order.state ? order.state + ' - ' + order.pincode : order.pincode].filter(Boolean).join(', ')}
      </div>
    </td>
  </tr>

  <!-- ITEMS TABLE -->
  <tr>
    <td style="padding:0 36px 0;">
      <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:0;">
        <tr style="background:#000000;">
          <th style="padding:10px 12px;font-size:11px;color:#fff;font-weight:700;text-align:left;">Product</th>
          <th style="padding:10px 12px;font-size:11px;color:#fff;font-weight:700;text-align:center;">Qty</th>
          <th style="padding:10px 12px;font-size:11px;color:#fff;font-weight:700;text-align:right;">Unit Price</th>
          <th style="padding:10px 12px;font-size:11px;color:#fff;font-weight:700;text-align:right;">Total</th>
        </tr>
        ${itemsHtml}
      </table>
    </td>
  </tr>

  <!-- TOTALS -->
  <tr>
    <td style="padding:0 36px 24px;">
      <table width="100%" cellpadding="0" cellspacing="0">
        <tr><td colspan="2" style="padding:12px 0 0;"></td></tr>
        <tr>
          <td style="padding:6px 0;font-size:13px;color:#555;">Subtotal</td>
          <td style="padding:6px 0;font-size:13px;color:#000;text-align:right;">Rs. ${subtotal.toLocaleString('en-IN',{minimumFractionDigits:2})}</td>
        </tr>
        ${discountRow}
        <tr>
          <td style="padding:6px 0;font-size:13px;color:#555;">Shipping Charges</td>
          <td style="padding:6px 0;font-size:13px;color:#000;text-align:right;">${shipping === 0 ? 'FREE' : 'Rs. ' + shipping.toLocaleString('en-IN',{minimumFractionDigits:2})}</td>
        </tr>
        <tr>
          <td colspan="2" style="padding:4px 0;border-bottom:2px solid #000;"></td>
        </tr>
        <tr style="background:#000000;">
          <td style="padding:12px;font-size:14px;font-weight:700;color:#ffffff;">Grand Total</td>
          <td style="padding:12px;font-size:16px;font-weight:900;color:#ffffff;text-align:right;">Rs. ${total.toLocaleString('en-IN',{minimumFractionDigits:2})}</td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- PDF NOTE + INVOICE LINK -->
  <tr>
    <td style="padding:16px 36px;background:#F9F9F9;border-top:1px solid #EEEEEE;border-bottom:1px solid #EEEEEE;">
      <table width="100%" cellpadding="0" cellspacing="0">
        <tr>
          <td style="font-size:12px;color:#555555;padding-bottom:12px;">
            📎 <strong>Your invoice PDF is attached</strong> to this email. You can also download it anytime from your
            <a href="${process.env.SITE_URL || 'https://www.norenfastion.shop'}/orders" style="color:#000000;font-weight:600;">My Orders</a> page.
          </td>
        </tr>
        <tr>
          <td align="center" style="padding-top:4px;">
            <a href="${baseUrl}/invoice/${order.invoice_token}"
               style="display:inline-block;background:#000000;color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;padding:12px 32px;border-radius:3px;letter-spacing:0.5px;">
              VIEW INVOICE ONLINE
            </a>
          </td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- FOOTER -->
  <tr>
    <td style="padding:24px 36px;text-align:center;">
      <div style="font-size:11px;color:#888888;margin-bottom:8px;">Need help? Contact us</div>
      <div style="font-size:12px;color:#333333;">${company.phone || '+91 9104958505'} &nbsp;|&nbsp; ${company.email || 'support@norenfastion.shop'}</div>
      <div style="margin-top:16px;padding-top:16px;border-top:1px solid #EEEEEE;">
        <span style="font-size:12px;font-weight:700;color:#000;letter-spacing:1px;">STAY STYLISH. STAY UNIQUE.</span><br>
        <span style="font-size:10px;color:#888888;">— TEAM NOREN —</span>
      </div>
      <div style="margin-top:12px;font-size:10px;color:#BBBBBB;">
        This is an automated email. Please do not reply directly to this message.
      </div>
    </td>
  </tr>

</table>
</td></tr>
</table>
</body>
</html>`;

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
