/**
 * Invoice Routes
 * Handles all invoice-related endpoints
 */

const express = require('express');
const router = express.Router();
const { 
  downloadInvoice,
  emailInvoice,
  whatsappInvoice,
  getInvoicePublic,
  downloadInvoiceByToken,
  adminSearchInvoice,
  adminGetAllInvoices,
  adminDownloadInvoice,
  adminSendInvoice,
  adminGetInvoiceStats,
  adminUpdateCompanySettings,
  adminGetCompanySettings
} = require('../controllers/invoiceController');
const { protect, adminOnly } = require('../middleware/auth');

// ══════════════════════════════════════════════════════════════════════════════
// PUBLIC ROUTES (No authentication required - for QR code access)
// ══════════════════════════════════════════════════════════════════════════════

// Get invoice details by token (for frontend display)
router.get('/public/:token', getInvoicePublic);

// Download invoice PDF by token
router.get('/public/:token/download', downloadInvoiceByToken);

// ══════════════════════════════════════════════════════════════════════════════
// USER ROUTES (Authentication required)
// ══════════════════════════════════════════════════════════════════════════════

// Download invoice PDF for user's order
router.get('/download/:orderId', protect, downloadInvoice);

// Email invoice to user
router.post('/email/:orderId', protect, emailInvoice);

// Send invoice via WhatsApp
router.post('/whatsapp/:orderId', protect, whatsappInvoice);

// ══════════════════════════════════════════════════════════════════════════════
// ADMIN ROUTES (Admin authentication required)
// ══════════════════════════════════════════════════════════════════════════════

// Get all invoices with filters and pagination
router.get('/admin/all', protect, adminOnly, adminGetAllInvoices);

// Search invoice by invoice number
router.get('/admin/search/:invoiceNumber', protect, adminOnly, adminSearchInvoice);

// Download invoice PDF (admin)
router.get('/admin/download/:orderId', protect, adminOnly, adminDownloadInvoice);

// Send invoice to customer (admin)
router.post('/admin/send/:orderId', protect, adminOnly, adminSendInvoice);

// Get invoice statistics
router.get('/admin/stats', protect, adminOnly, adminGetInvoiceStats);

// Company settings management
router.get('/admin/settings', protect, adminOnly, adminGetCompanySettings);
router.put('/admin/settings', protect, adminOnly, adminUpdateCompanySettings);

module.exports = router;
