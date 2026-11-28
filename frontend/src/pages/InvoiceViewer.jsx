/**
 * Public Invoice Viewer Page
 * Accessible via QR code or direct link
 */

import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { FileText, Download, Mail, Share2, CheckCircle, Clock, AlertCircle } from 'lucide-react';
import api from '../utils/api';

export default function InvoiceViewer() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (token) {
      fetchInvoice();
    }
  }, [token]);

  const fetchInvoice = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await api.get(`/invoices/public/${token}`);
      setInvoice(response.data.invoice);
    } catch (err) {
      console.error('Failed to fetch invoice:', err);
      setError(err.response?.data?.message || 'Invoice not found');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async () => {
    try {
      setDownloading(true);
      const response = await api.get(`/invoices/public/${token}/download`, {
        responseType: 'blob',
      });
      
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Invoice_${invoice.invoice_number}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Download failed:', error);
      alert('Failed to download invoice');
    } finally {
      setDownloading(false);
    }
  };

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: `Invoice ${invoice.invoice_number}`,
        text: `View invoice for order ${invoice.order_id}`,
        url: window.location.href,
      }).catch(() => {});
    } else {
      navigator.clipboard.writeText(window.location.href);
      alert('Link copied to clipboard!');
    }
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f9fafb' }}>
        <div className="spinner" />
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f9fafb', padding: 20 }}>
        <div style={{ background: '#fff', borderRadius: 16, padding: 40, maxWidth: 400, textAlign: 'center', border: '1px solid #f3f4f6' }}>
          <div style={{ width: 60, height: 60, background: '#fee2e2', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
            <AlertCircle size={28} color="#ef4444" />
          </div>
          <h2 style={{ fontSize: 20, fontWeight: 700, color: '#111827', marginBottom: 8 }}>Invoice Not Found</h2>
          <p style={{ fontSize: 14, color: '#6b7280', marginBottom: 24 }}>{error}</p>
          <button onClick={() => navigate('/')} className="btn-orange" style={{ padding: '11px 24px', borderRadius: 10 }}>
            Go to Home
          </button>
        </div>
      </div>
    );
  }

  if (!invoice) return null;

  const paymentStatusStyle = invoice.payment_status === 'paid' 
    ? { bg: '#dcfce7', color: '#166534', icon: CheckCircle }
    : { bg: '#fef3c7', color: '#92400e', icon: Clock };

  const StatusIcon = paymentStatusStyle.icon;

  return (
    <div style={{ minHeight: '100vh', background: '#f9fafb', padding: 'clamp(20px, 4vw, 40px) 0 60px' }}>
      <div className="wrap" style={{ maxWidth: 800 }}>
        {/* Header Actions */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <FileText size={24} color="#4A90E2" />
            <h1 className="font-display" style={{ fontSize: 'clamp(20px, 4vw, 26px)', fontWeight: 900, color: '#111827', margin: 0 }}>
              Invoice
            </h1>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={handleDownload} disabled={downloading}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 18px', borderRadius: 10, background: '#4A90E2', color: '#fff', fontSize: 14, fontWeight: 600, border: 'none', cursor: downloading ? 'not-allowed' : 'pointer', opacity: downloading ? 0.6 : 1 }}>
              <Download size={16} />
              {downloading ? 'Downloading...' : 'Download PDF'}
            </button>
            <button onClick={handleShare}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 18px', borderRadius: 10, border: '1.5px solid #d1d5db', background: '#fff', color: '#374151', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
              <Share2 size={16} />
              Share
            </button>
          </div>
        </div>

        {/* Invoice Card */}
        <div style={{ background: '#fff', borderRadius: 16, border: '1px solid #e5e7eb', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          {/* Invoice Header */}
          <div style={{ background: 'linear-gradient(135deg, #4A90E2 0%, #357ABD 100%)', padding: '32px 24px', color: '#fff' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
              <div>
                <h2 style={{ fontSize: 32, fontWeight: 900, marginBottom: 4 }}>NOREN Fashion</h2>
                <p style={{ fontSize: 14, opacity: 0.9 }}>Premium Fashion & Lifestyle</p>
              </div>
              <div style={{ textAlign: 'right' }}>
                <p style={{ fontSize: 12, opacity: 0.8, marginBottom: 4 }}>INVOICE</p>
                <p style={{ fontSize: 20, fontWeight: 700 }}>{invoice.invoice_number}</p>
              </div>
            </div>
          </div>

          {/* Invoice Body */}
          <div style={{ padding: '32px 24px' }}>
            {/* Status Badge */}
            <div style={{ marginBottom: 24 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 100, background: paymentStatusStyle.bg, color: paymentStatusStyle.color, fontSize: 13, fontWeight: 600 }}>
                <StatusIcon size={16} />
                Payment {invoice.payment_status === 'paid' ? 'Completed' : 'Pending'}
              </span>
            </div>

            {/* Bill To & Invoice Details */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 24, marginBottom: 32 }}>
              {/* Bill To */}
              <div>
                <p style={{ fontSize: 11, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>Bill To</p>
                <p style={{ fontSize: 15, fontWeight: 700, color: '#111827', marginBottom: 6 }}>{invoice.customer_name}</p>
                <p style={{ fontSize: 13, color: '#6b7280', lineHeight: 1.6 }}>
                  {invoice.address.line1}
                  {invoice.address.landmark && <>, {invoice.address.landmark}</>}
                  <br />
                  {invoice.address.city}, {invoice.address.state} - {invoice.address.pincode}
                </p>
                {invoice.customer_phone && (
                  <p style={{ fontSize: 13, color: '#6b7280', marginTop: 8 }}>Phone: {invoice.customer_phone}</p>
                )}
                {invoice.customer_email && (
                  <p style={{ fontSize: 13, color: '#6b7280', marginTop: 4 }}>Email: {invoice.customer_email}</p>
                )}
              </div>

              {/* Invoice Details */}
              <div>
                <p style={{ fontSize: 11, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>Invoice Details</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: 13, color: '#6b7280' }}>Invoice Date:</span>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#111827' }}>
                      {new Date(invoice.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: 13, color: '#6b7280' }}>Order ID:</span>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#111827', fontFamily: 'monospace' }}>{invoice.order_id}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: 13, color: '#6b7280' }}>Payment Method:</span>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#111827', textTransform: 'uppercase' }}>{invoice.payment_method}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Items Table */}
            <div style={{ marginBottom: 24 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: '#f9fafb', borderBottom: '2px solid #e5e7eb' }}>
                    <th style={{ padding: '12px 8px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.08em' }}>#</th>
                    <th style={{ padding: '12px 8px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Item</th>
                    <th style={{ padding: '12px 8px', textAlign: 'center', fontSize: 11, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Size</th>
                    <th style={{ padding: '12px 8px', textAlign: 'center', fontSize: 11, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Qty</th>
                    <th style={{ padding: '12px 8px', textAlign: 'right', fontSize: 11, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Price</th>
                    <th style={{ padding: '12px 8px', textAlign: 'right', fontSize: 11, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.items?.map((item, index) => (
                    <tr key={index} style={{ borderBottom: '1px solid #f3f4f6' }}>
                      <td style={{ padding: '14px 8px', fontSize: 13, color: '#6b7280' }}>{index + 1}</td>
                      <td style={{ padding: '14px 8px', fontSize: 13, color: '#111827', fontWeight: 500 }}>{item.title}</td>
                      <td style={{ padding: '14px 8px', fontSize: 13, color: '#6b7280', textAlign: 'center' }}>{item.size || '-'}</td>
                      <td style={{ padding: '14px 8px', fontSize: 13, color: '#6b7280', textAlign: 'center' }}>{item.quantity}</td>
                      <td style={{ padding: '14px 8px', fontSize: 13, color: '#6b7280', textAlign: 'right' }}>₹{Number(item.price).toLocaleString('en-IN')}</td>
                      <td style={{ padding: '14px 8px', fontSize: 14, color: '#111827', fontWeight: 600, textAlign: 'right' }}>₹{Number(item.price * item.quantity).toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Calculation Breakdown */}
            <div style={{ maxWidth: 350, marginLeft: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', fontSize: 14 }}>
                <span style={{ color: '#6b7280' }}>Subtotal:</span>
                <span style={{ fontWeight: 600, color: '#111827' }}>₹{Number(invoice.subtotal).toLocaleString('en-IN')}</span>
              </div>
              
              {invoice.discount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', fontSize: 14 }}>
                  <span style={{ color: '#6b7280' }}>
                    Discount {invoice.coupon_code && <span style={{ fontSize: 12 }}>({invoice.coupon_code})</span>}:
                  </span>
                  <span style={{ fontWeight: 600, color: '#ef4444' }}>- ₹{Number(invoice.discount).toLocaleString('en-IN')}</span>
                </div>
              )}
              
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', fontSize: 14 }}>
                <span style={{ color: '#6b7280' }}>Delivery Charge:</span>
                <span style={{ fontWeight: 600, color: invoice.free_delivery ? '#22c55e' : '#111827' }}>
                  {invoice.free_delivery ? 'FREE' : `₹${Number(invoice.delivery_charge).toLocaleString('en-IN')}`}
                </span>
              </div>
              
              <div style={{ borderTop: '2px solid #e5e7eb', marginTop: 8, paddingTop: 12, display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 16, fontWeight: 700, color: '#111827' }}>Total Amount:</span>
                <span style={{ fontSize: 18, fontWeight: 900, color: '#4A90E2' }}>₹{Number(invoice.total).toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>

          {/* Invoice Footer */}
          <div style={{ background: '#f9fafb', padding: '20px 24px', borderTop: '1px solid #e5e7eb' }}>
            <p style={{ fontSize: 12, color: '#6b7280', textAlign: 'center', marginBottom: 8 }}>
              Thank you for shopping with us! For any queries, contact us at supportnoren1@gmail.com or +91 798 462 6447
            </p>
            <p style={{ fontSize: 11, color: '#9ca3af', textAlign: 'center' }}>
              This is a computer-generated invoice and does not require a physical signature.
            </p>
          </div>
        </div>

        {/* Additional Info */}
        <div style={{ marginTop: 20, padding: 16, background: '#fff', borderRadius: 12, border: '1px solid #e5e7eb' }}>
          <p style={{ fontSize: 12, color: '#6b7280', textAlign: 'center' }}>
            Need help? Visit <a href="/" style={{ color: '#4A90E2', fontWeight: 600 }}>www.norenfastion.shop</a> or contact our support team
          </p>
        </div>
      </div>
    </div>
  );
}
