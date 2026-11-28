/**
 * NOREN Invoice Viewer — Premium Public Page
 * Clean black & white brand, premium layout, full details
 */

import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../utils/api';

// ── SVG Icons (inline, no extra deps) ──────────────────────────────────────
const IconDownload = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
    <polyline points="7 10 12 15 17 10"/>
    <line x1="12" y1="15" x2="12" y2="3"/>
  </svg>
);

const IconShare = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>
    <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/>
    <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>
  </svg>
);

const IconCheck = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12"/>
  </svg>
);

const IconClock = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
  </svg>
);

const IconCopy = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
  </svg>
);

const IconWarning = () => (
  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
  </svg>
);

const IconPin = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>
  </svg>
);

const Rs = (n) => 'Rs. ' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtDate = (d) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

// ── Spinner ──────────────────────────────────────────────────────────────────
const Spinner = () => (
  <div style={{ width: 36, height: 36, border: '3px solid #e5e7eb', borderTopColor: '#111827', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
);

export default function InvoiceViewer() {
  const { token }    = useParams();
  const navigate     = useNavigate();
  const [invoice, setInvoice]       = useState(null);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied]         = useState(false);

  useEffect(() => { if (token) fetchInvoice(); }, [token]);

  const fetchInvoice = async () => {
    try {
      setLoading(true);
      const r = await api.get(`/invoices/public/${token}`);
      setInvoice(r.data.invoice);
    } catch (err) {
      setError(err.response?.data?.message || 'Invoice not found');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async () => {
    try {
      setDownloading(true);
      const r = await api.get(`/invoices/public/${token}/download`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([r.data]));
      const a = document.createElement('a');
      a.href = url; a.download = `Invoice_${invoice.invoice_number}.pdf`;
      document.body.appendChild(a); a.click(); a.remove();
      window.URL.revokeObjectURL(url);
    } catch { alert('Download failed. Please try again.'); }
    finally { setDownloading(false); }
  };

  const handleShare = async () => {
    if (navigator.share) {
      navigator.share({ title: `Invoice ${invoice.invoice_number}`, url: window.location.href }).catch(() => {});
    } else {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // ── Loading ──────────────────────────────────────────────────────────────
  if (loading) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fff' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
        <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
        <Spinner />
        <p style={{ fontSize: 13, color: '#9ca3af', letterSpacing: '0.05em' }}>LOADING INVOICE</p>
      </div>
    </div>
  );

  // ── Error ────────────────────────────────────────────────────────────────
  if (error) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fff', padding: 24 }}>
      <div style={{ maxWidth: 380, textAlign: 'center' }}>
        <div style={{ width: 72, height: 72, border: '1.5px solid #e5e7eb', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px', color: '#9ca3af' }}>
          <IconWarning />
        </div>
        <h2 style={{ fontSize: 20, fontWeight: 800, color: '#111827', marginBottom: 8, letterSpacing: '-0.02em' }}>Invoice Not Found</h2>
        <p style={{ fontSize: 14, color: '#6b7280', marginBottom: 28, lineHeight: 1.6 }}>{error}</p>
        <button onClick={() => navigate('/')}
          style={{ padding: '12px 28px', background: '#111827', color: '#fff', border: 'none', borderRadius: 8, fontSize: 14, fontWeight: 700, cursor: 'pointer', letterSpacing: '0.02em' }}>
          Go to Home
        </button>
      </div>
    </div>
  );

  if (!invoice) return null;

  const isPaid  = invoice.payment_status === 'paid';
  const isCOD   = (invoice.payment_method || '').toLowerCase() === 'cod';
  const payMethod = isCOD ? 'Cash On Delivery' : (invoice.payment_method || 'Online').toUpperCase();
  const subtotal = Number(invoice.subtotal || 0);
  const discount = Number(invoice.discount || invoice.discount_amount || 0);
  const shipping = Number(invoice.delivery_charge || 0);
  const total    = Number(invoice.total || 0);

  const addr = [
    invoice.address?.line1 || invoice.address,
    invoice.address?.landmark,
    invoice.address?.city || invoice.city,
    invoice.address?.state
      ? `${invoice.address.state} - ${invoice.address.pincode}`
      : invoice.state ? `${invoice.state} - ${invoice.pincode}` : invoice.pincode,
  ].filter(Boolean).join(', ');

  return (
    <div style={{ minHeight: '100vh', background: '#F7F7F7', fontFamily: "'Segoe UI', system-ui, sans-serif" }}>
      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes fadeUp { from { opacity:0; transform:translateY(16px); } to { opacity:1; transform:translateY(0); } }
        .inv-btn-primary { transition: background 0.15s, transform 0.1s; }
        .inv-btn-primary:hover:not(:disabled) { background: #333 !important; transform: translateY(-1px); }
        .inv-btn-secondary:hover { background: #f3f4f6 !important; }
        .inv-row:hover { background: #FAFAFA !important; }
      `}</style>

      {/* ── Top Nav Bar ───────────────────────────────────────────────────── */}
      <div style={{ background: '#111827', borderBottom: '1px solid #1f2937' }}>
        <div style={{ maxWidth: 820, margin: '0 auto', padding: '0 20px', height: 56, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          {/* Brand */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 20, fontWeight: 900, color: '#fff', letterSpacing: '0.08em' }}>NOREN</span>
            <span style={{ width: 1, height: 18, background: '#374151' }} />
            <span style={{ fontSize: 11, color: '#9ca3af', letterSpacing: '0.12em', fontWeight: 500 }}>INVOICE</span>
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={handleDownload} disabled={downloading}
              className="inv-btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '8px 16px', background: '#fff', color: '#111827', border: 'none', borderRadius: 7, fontSize: 13, fontWeight: 700, cursor: downloading ? 'not-allowed' : 'pointer', opacity: downloading ? 0.6 : 1, letterSpacing: '0.01em' }}>
              <IconDownload />
              {downloading ? 'Saving…' : 'Download PDF'}
            </button>
            <button onClick={handleShare}
              className="inv-btn-secondary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '8px 14px', background: 'transparent', color: '#fff', border: '1px solid #374151', borderRadius: 7, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
              {copied ? <><IconCheck /> Copied!</> : <><IconShare /> Share</>}
            </button>
          </div>
        </div>
      </div>

      {/* ── Page Body ─────────────────────────────────────────────────────── */}
      <div style={{ maxWidth: 820, margin: '0 auto', padding: 'clamp(20px,4vw,40px) 20px 60px', animation: 'fadeUp 0.35s ease' }}>

        {/* ── Invoice Card ──────────────────────────────────────────────── */}
        <div style={{ background: '#fff', borderRadius: 16, border: '1px solid #E5E7EB', overflow: 'hidden', boxShadow: '0 2px 20px rgba(0,0,0,0.06)' }}>

          {/* ── Card Header ─────────────────────────────────────────────── */}
          <div style={{ background: '#111827', padding: '32px 32px 28px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 20 }}>
              <div>
                <div style={{ fontSize: 28, fontWeight: 900, color: '#fff', letterSpacing: '0.06em', marginBottom: 4 }}>NOREN</div>
                <div style={{ fontSize: 10, color: '#9ca3af', letterSpacing: '0.18em', fontWeight: 500 }}>FASHION BEYOND TRENDS</div>
                <div style={{ marginTop: 14, fontSize: 12, color: '#6b7280', lineHeight: 1.7 }}>
                  Dinesh Global Enterprises Pvt Ltd<br />
                  Bharuch, Gujarat – 392001<br />
                  support@norenfastion.shop
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 10, color: '#6b7280', letterSpacing: '0.14em', marginBottom: 6 }}>INVOICE NO.</div>
                <div style={{ fontSize: 18, fontWeight: 800, color: '#fff', fontFamily: 'monospace', letterSpacing: '0.04em' }}>{invoice.invoice_number}</div>
                <div style={{ marginTop: 10, fontSize: 10, color: '#6b7280', letterSpacing: '0.14em', marginBottom: 4 }}>ORDER ID</div>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#d1d5db', fontFamily: 'monospace' }}>#{invoice.order_id}</div>
              </div>
            </div>
          </div>

          {/* ── Status Bar ──────────────────────────────────────────────── */}
          <div style={{ padding: '16px 32px', borderBottom: '1px solid #F3F4F6', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '6px 14px', borderRadius: 100,
              background: isPaid ? '#ECFDF5' : '#FFFBEB',
              color:      isPaid ? '#065F46' : '#92400E',
              border:     `1px solid ${isPaid ? '#A7F3D0' : '#FDE68A'}`,
              fontSize: 12, fontWeight: 700, letterSpacing: '0.02em',
            }}>
              {isPaid ? <IconCheck /> : <IconClock />}
              {isPaid ? 'PAYMENT CONFIRMED' : 'PAYMENT PENDING'}
            </span>
            <div style={{ fontSize: 12, color: '#9ca3af' }}>
              {fmtDate(invoice.date || invoice.created_at)}
            </div>
          </div>

          {/* ── Bill To + Invoice Details ────────────────────────────────── */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 0 }}>
            {/* Bill To */}
            <div style={{ padding: '24px 32px', borderRight: '1px solid #F3F4F6', borderBottom: '1px solid #F3F4F6' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#9CA3AF', letterSpacing: '0.14em', marginBottom: 12 }}>BILL TO</div>
              <div style={{ fontSize: 15, fontWeight: 800, color: '#111827', marginBottom: 8 }}>{invoice.customer_name}</div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start', marginBottom: 6 }}>
                <span style={{ color: '#9ca3af', marginTop: 2, flexShrink: 0 }}><IconPin /></span>
                <span style={{ fontSize: 13, color: '#6b7280', lineHeight: 1.6 }}>{addr}</span>
              </div>
              {invoice.customer_phone && (
                <div style={{ fontSize: 13, color: '#6b7280', marginTop: 4 }}>
                  <span style={{ color: '#9ca3af' }}>Tel: </span>{invoice.customer_phone}
                </div>
              )}
              {invoice.customer_email && (
                <div style={{ fontSize: 13, color: '#6b7280', marginTop: 2 }}>
                  <span style={{ color: '#9ca3af' }}>Email: </span>{invoice.customer_email}
                </div>
              )}
            </div>

            {/* Invoice Meta */}
            <div style={{ padding: '24px 32px', borderBottom: '1px solid #F3F4F6' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#9CA3AF', letterSpacing: '0.14em', marginBottom: 12 }}>INVOICE DETAILS</div>
              {[
                ['Invoice Date',    fmtDate(invoice.date || invoice.created_at)],
                ['Order ID',        '#' + invoice.order_id],
                ['Payment Method',  payMethod],
              ].map(([label, value]) => (
                <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '5px 0', borderBottom: '1px solid #F9FAFB' }}>
                  <span style={{ fontSize: 12, color: '#9ca3af' }}>{label}</span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: '#111827', fontFamily: label === 'Order ID' ? 'monospace' : 'inherit' }}>{value}</span>
                </div>
              ))}
              {invoice.paytm_txn_id && (
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0' }}>
                  <span style={{ fontSize: 12, color: '#9ca3af' }}>Txn ID</span>
                  <span style={{ fontSize: 11, fontWeight: 600, color: '#374151', fontFamily: 'monospace' }}>{invoice.paytm_txn_id}</span>
                </div>
              )}
            </div>
          </div>

          {/* ── Items Table ──────────────────────────────────────────────── */}
          <div style={{ padding: '0 32px 0' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 0 }}>
              <thead>
                <tr style={{ background: '#111827' }}>
                  {['#','Product','Size','Qty','Unit Price','Amount'].map((h, i) => (
                    <th key={h} style={{
                      padding: '11px 10px',
                      textAlign: i >= 3 ? 'right' : i === 0 ? 'center' : 'left',
                      fontSize: 10, fontWeight: 700, color: '#fff',
                      letterSpacing: '0.08em', textTransform: 'uppercase',
                      whiteSpace: 'nowrap',
                    }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {invoice.items?.map((item, idx) => (
                  <tr key={idx} className="inv-row" style={{ borderBottom: '1px solid #F3F4F6', background: '#fff', transition: 'background 0.1s' }}>
                    <td style={{ padding: '14px 10px', textAlign: 'center', fontSize: 12, color: '#9ca3af', fontWeight: 600 }}>{idx + 1}</td>
                    <td style={{ padding: '14px 10px' }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: '#111827' }}>{item.title}</div>
                      {item.color && <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2 }}>Colour: {item.color}</div>}
                    </td>
                    <td style={{ padding: '14px 10px', fontSize: 13, color: '#6b7280', textAlign: 'left' }}>
                      <span style={{ padding: '2px 8px', background: '#F3F4F6', borderRadius: 4, fontSize: 11, fontWeight: 600 }}>{item.size || '—'}</span>
                    </td>
                    <td style={{ padding: '14px 10px', fontSize: 13, fontWeight: 700, color: '#374151', textAlign: 'right' }}>{item.quantity}</td>
                    <td style={{ padding: '14px 10px', fontSize: 13, color: '#6b7280', textAlign: 'right' }}>{Rs(item.price)}</td>
                    <td style={{ padding: '14px 10px', fontSize: 14, fontWeight: 800, color: '#111827', textAlign: 'right' }}>{Rs(item.price * item.quantity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* ── Totals ───────────────────────────────────────────────────── */}
          <div style={{ padding: '24px 32px 28px', display: 'flex', justifyContent: 'flex-end' }}>
            <div style={{ width: '100%', maxWidth: 320 }}>
              {[
                ['Subtotal',         Rs(subtotal),              false],
                discount > 0 ? ['Discount',  '- ' + Rs(discount), 'discount'] : null,
                ['Shipping',         shipping === 0 ? 'FREE' : Rs(shipping), false],
              ].filter(Boolean).map(([label, value, type]) => (
                <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 0', borderBottom: '1px solid #F3F4F6' }}>
                  <span style={{ fontSize: 13, color: '#6b7280' }}>{label}</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: type === 'discount' ? '#059669' : '#374151' }}>{value}</span>
                </div>
              ))}
              {/* Grand Total */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 16px', background: '#111827', borderRadius: 10, marginTop: 10 }}>
                <span style={{ fontSize: 14, fontWeight: 700, color: '#fff', letterSpacing: '0.02em' }}>Grand Total</span>
                <span style={{ fontSize: 20, fontWeight: 900, color: '#fff' }}>{Rs(total)}</span>
              </div>
            </div>
          </div>

          {/* ── Footer ───────────────────────────────────────────────────── */}
          <div style={{ background: '#F9FAFB', borderTop: '1px solid #F3F4F6', padding: '20px 32px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#111827', marginBottom: 2 }}>STAY STYLISH. STAY UNIQUE.</div>
                <div style={{ fontSize: 11, color: '#9ca3af' }}>This invoice is computer generated and does not require a signature.</div>
              </div>
              <div style={{ textAlign: 'right', fontSize: 11, color: '#9ca3af', lineHeight: 1.7 }}>
                <div>support@norenfastion.shop</div>
                <div>www.norenfastion.shop</div>
              </div>
            </div>
          </div>
        </div>

        {/* ── Download Banner ───────────────────────────────────────────── */}
        <div style={{ marginTop: 20, background: '#fff', borderRadius: 12, border: '1px solid #E5E7EB', padding: '18px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#111827', marginBottom: 2 }}>Save a copy of this invoice</div>
            <div style={{ fontSize: 12, color: '#9ca3af' }}>Download the PDF to your device for your records</div>
          </div>
          <button onClick={handleDownload} disabled={downloading}
            className="inv-btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '11px 22px', background: '#111827', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: downloading ? 'not-allowed' : 'pointer', opacity: downloading ? 0.6 : 1, whiteSpace: 'nowrap' }}>
            <IconDownload />
            {downloading ? 'Downloading…' : 'Download Invoice PDF'}
          </button>
        </div>

        {/* ── Help ────────────────────────────────────────────────────── */}
        <div style={{ marginTop: 10, textAlign: 'center', fontSize: 12, color: '#9ca3af', padding: '8px 0' }}>
          Need help? Contact us at{' '}
          <a href="mailto:support@norenfastion.shop" style={{ color: '#111827', fontWeight: 600, textDecoration: 'none' }}>support@norenfastion.shop</a>
        </div>
      </div>
    </div>
  );
}
