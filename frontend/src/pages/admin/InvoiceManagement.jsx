/**
 * Admin Invoice Management Panel
 * Search, view, download, and send invoices
 */

import { useState, useEffect } from 'react';
import { FileText, Search, Download, Mail, MessageCircle, Eye, Filter, TrendingUp, DollarSign, FileCheck, Clock } from 'lucide-react';
import api from '../../utils/api';

export default function InvoiceManagement() {
  const [invoices, setInvoices] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState({
    status: '',
    payment_status: '',
    from_date: '',
    to_date: ''
  });
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [sending, setSending] = useState(null);
  const [downloading, setDownloading] = useState(null);

  useEffect(() => {
    fetchStats();
    fetchInvoices();
  }, [pagination.page, filters]);

  const fetchStats = async () => {
    try {
      const response = await api.get('/invoices/admin/stats');
      setStats(response.data.stats);
    } catch (error) {
      console.error('Failed to fetch stats:', error);
    }
  };

  const fetchInvoices = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: pagination.page,
        limit: pagination.limit,
        ...filters,
        ...(searchQuery && { search: searchQuery })
      });
      
      const response = await api.get(`/invoices/admin/all?${params}`);
      setInvoices(response.data.invoices);
      setPagination(prev => ({ ...prev, ...response.data.pagination }));
    } catch (error) {
      console.error('Failed to fetch invoices:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    setPagination(prev => ({ ...prev, page: 1 }));
    fetchInvoices();
  };

  const handleSearchByInvoiceNumber = async (invoiceNumber) => {
    try {
      const response = await api.get(`/invoices/admin/search/${invoiceNumber}`);
      setSelectedInvoice(response.data.invoice);
    } catch (error) {
      alert('Invoice not found');
    }
  };

  const handleDownload = async (orderId, invoiceNumber) => {
    try {
      setDownloading(orderId);
      const response = await api.get(`/invoices/admin/download/${orderId}`, {
        responseType: 'blob',
      });
      
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Invoice_${invoiceNumber}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Download failed:', error);
      alert('Failed to download invoice');
    } finally {
      setDownloading(null);
    }
  };

  const handleSendInvoice = async (orderId, method) => {
    try {
      setSending({ orderId, method });
      await api.post(`/invoices/admin/send/${orderId}`, { method });
      alert(`Invoice sent via ${method} successfully!`);
    } catch (error) {
      console.error('Send failed:', error);
      alert(`Failed to send invoice via ${method}`);
    } finally {
      setSending(null);
    }
  };

  const StatCard = ({ icon: Icon, label, value, subtext, color }) => (
    <div style={{ background: '#fff', borderRadius: 12, padding: 20, border: '1px solid #e5e7eb', display: 'flex', alignItems: 'flex-start', gap: 14 }}>
      <div style={{ width: 48, height: 48, borderRadius: 10, background: `${color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon size={22} color={color} />
      </div>
      <div>
        <p style={{ fontSize: 13, color: '#6b7280', marginBottom: 4 }}>{label}</p>
        <p style={{ fontSize: 24, fontWeight: 900, color: '#111827', marginBottom: 2 }}>{value}</p>
        {subtext && <p style={{ fontSize: 12, color: '#9ca3af' }}>{subtext}</p>}
      </div>
    </div>
  );

  return (
    <div style={{ minHeight: '100vh', background: '#f9fafb', padding: 'clamp(20px, 4vw, 40px)' }}>
      <div style={{ maxWidth: 1400, margin: '0 auto' }}>
        {/* Header */}
        <div style={{ marginBottom: 32 }}>
          <h1 className="font-display" style={{ fontSize: 'clamp(24px, 4vw, 32px)', fontWeight: 900, color: '#111827', marginBottom: 6 }}>
            Invoice Management
          </h1>
          <p style={{ fontSize: 14, color: '#6b7280' }}>Manage all invoices, download, and send to customers</p>
        </div>

        {/* Stats */}
        {stats && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16, marginBottom: 32 }}>
            <StatCard
              icon={FileCheck}
              label="Total Invoices"
              value={stats.total_invoices?.toLocaleString() || '0'}
              subtext={`${stats.today_invoices || 0} today`}
              color="#4A90E2"
            />
            <StatCard
              icon={DollarSign}
              label="Total Revenue"
              value={`₹${Number(stats.total_revenue || 0).toLocaleString('en-IN')}`}
              subtext={`${stats.paid_invoices || 0} paid`}
              color="#22c55e"
            />
            <StatCard
              icon={Clock}
              label="Pending Payments"
              value={stats.pending_invoices?.toLocaleString() || '0'}
              subtext="Awaiting payment"
              color="#f59e0b"
            />
            <StatCard
              icon={TrendingUp}
              label="This Month"
              value={stats.month_invoices?.toLocaleString() || '0'}
              subtext="Last 30 days"
              color="#8b5cf6"
            />
          </div>
        )}

        {/* Search & Filters */}
        <div style={{ background: '#fff', borderRadius: 12, padding: 20, marginBottom: 20, border: '1px solid #e5e7eb' }}>
          <form onSubmit={handleSearch} style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
            <div style={{ flex: '1 1 300px', position: 'relative' }}>
              <Search size={18} color="#9ca3af" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                placeholder="Search invoice number, order ID, name, email, phone..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ width: '100%', padding: '11px 12px 11px 40px', border: '1.5px solid #e5e7eb', borderRadius: 10, fontSize: 14 }}
              />
            </div>
            <button type="submit" style={{ padding: '11px 24px', background: '#4A90E2', color: '#fff', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
              Search
            </button>
          </form>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <select value={filters.payment_status} onChange={(e) => setFilters(prev => ({ ...prev, payment_status: e.target.value }))}
              style={{ padding: '9px 12px', border: '1.5px solid #e5e7eb', borderRadius: 8, fontSize: 13 }}>
              <option value="">All Payments</option>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
            </select>

            <select value={filters.status} onChange={(e) => setFilters(prev => ({ ...prev, status: e.target.value }))}
              style={{ padding: '9px 12px', border: '1.5px solid #e5e7eb', borderRadius: 8, fontSize: 13 }}>
              <option value="">All Status</option>
              <option value="confirmed">Confirmed</option>
              <option value="processing">Processing</option>
              <option value="shipped">Shipped</option>
              <option value="delivered">Delivered</option>
              <option value="cancelled">Cancelled</option>
            </select>

            <input type="date" value={filters.from_date} onChange={(e) => setFilters(prev => ({ ...prev, from_date: e.target.value }))}
              style={{ padding: '9px 12px', border: '1.5px solid #e5e7eb', borderRadius: 8, fontSize: 13 }} />

            <input type="date" value={filters.to_date} onChange={(e) => setFilters(prev => ({ ...prev, to_date: e.target.value }))}
              style={{ padding: '9px 12px', border: '1.5px solid #e5e7eb', borderRadius: 8, fontSize: 13 }} />

            {(filters.payment_status || filters.status || filters.from_date || filters.to_date) && (
              <button onClick={() => setFilters({ status: '', payment_status: '', from_date: '', to_date: '' })}
                style={{ padding: '9px 16px', border: '1.5px solid #e5e7eb', background: '#fff', borderRadius: 8, fontSize: 13, cursor: 'pointer' }}>
                Clear Filters
              </button>
            )}
          </div>
        </div>

        {/* Invoices Table */}
        <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #e5e7eb', overflow: 'hidden' }}>
          {loading ? (
            <div style={{ padding: 60, textAlign: 'center' }}>
              <div className="spinner" style={{ margin: '0 auto' }} />
            </div>
          ) : invoices.length === 0 ? (
            <div style={{ padding: 60, textAlign: 'center' }}>
              <FileText size={48} color="#d1d5db" style={{ margin: '0 auto 16px' }} />
              <p style={{ fontSize: 15, fontWeight: 600, color: '#6b7280' }}>No invoices found</p>
            </div>
          ) : (
            <>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
                      <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Invoice #</th>
                      <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Customer</th>
                      <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Date</th>
                      <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Amount</th>
                      <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Payment</th>
                      <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Status</th>
                      <th style={{ padding: '14px 16px', textAlign: 'center', fontSize: 12, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.map((invoice) => (
                      <tr key={invoice.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                        <td style={{ padding: '14px 16px' }}>
                          <p style={{ fontSize: 13, fontWeight: 700, color: '#111827', fontFamily: 'monospace' }}>{invoice.invoice_number}</p>
                          <p style={{ fontSize: 11, color: '#9ca3af', marginTop: 2, fontFamily: 'monospace' }}>{invoice.order_id}</p>
                        </td>
                        <td style={{ padding: '14px 16px' }}>
                          <p style={{ fontSize: 13, fontWeight: 600, color: '#111827' }}>{invoice.full_name}</p>
                          <p style={{ fontSize: 11, color: '#9ca3af', marginTop: 2 }}>{invoice.mobile}</p>
                        </td>
                        <td style={{ padding: '14px 16px', fontSize: 13, color: '#6b7280' }}>
                          {new Date(invoice.invoice_generated_at || invoice.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </td>
                        <td style={{ padding: '14px 16px', fontSize: 14, fontWeight: 700, color: '#111827' }}>
                          ₹{Number(invoice.total).toLocaleString('en-IN')}
                        </td>
                        <td style={{ padding: '14px 16px' }}>
                          <span style={{ display: 'inline-block', padding: '4px 10px', borderRadius: 6, fontSize: 11, fontWeight: 600,
                            background: invoice.payment_status === 'paid' ? '#dcfce7' : '#fef3c7',
                            color: invoice.payment_status === 'paid' ? '#166534' : '#92400e',
                            textTransform: 'capitalize' }}>
                            {invoice.payment_status}
                          </span>
                        </td>
                        <td style={{ padding: '14px 16px' }}>
                          <span style={{ display: 'inline-block', padding: '4px 10px', borderRadius: 6, fontSize: 11, fontWeight: 600,
                            background: invoice.status === 'delivered' ? '#dcfce7' : invoice.status === 'cancelled' ? '#fee2e2' : '#dbeafe',
                            color: invoice.status === 'delivered' ? '#166534' : invoice.status === 'cancelled' ? '#991b1b' : '#1e40af',
                            textTransform: 'capitalize' }}>
                            {invoice.status}
                          </span>
                        </td>
                        <td style={{ padding: '14px 16px' }}>
                          <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
                            <button onClick={() => handleDownload(invoice.id, invoice.invoice_number)} disabled={downloading === invoice.id}
                              title="Download PDF"
                              style={{ padding: 8, background: '#4A90E2', color: '#fff', border: 'none', borderRadius: 6, cursor: downloading === invoice.id ? 'not-allowed' : 'pointer', opacity: downloading === invoice.id ? 0.6 : 1 }}>
                              <Download size={14} />
                            </button>
                            <button onClick={() => handleSendInvoice(invoice.id, 'email')} disabled={sending?.orderId === invoice.id && sending?.method === 'email'}
                              title="Send via Email"
                              style={{ padding: 8, background: '#6366f1', color: '#fff', border: 'none', borderRadius: 6, cursor: (sending?.orderId === invoice.id && sending?.method === 'email') ? 'not-allowed' : 'pointer', opacity: (sending?.orderId === invoice.id && sending?.method === 'email') ? 0.6 : 1 }}>
                              <Mail size={14} />
                            </button>
                            <button onClick={() => handleSendInvoice(invoice.id, 'whatsapp')} disabled={sending?.orderId === invoice.id && sending?.method === 'whatsapp'}
                              title="Send via WhatsApp"
                              style={{ padding: 8, background: '#25D366', color: '#fff', border: 'none', borderRadius: 6, cursor: (sending?.orderId === invoice.id && sending?.method === 'whatsapp') ? 'not-allowed' : 'pointer', opacity: (sending?.orderId === invoice.id && sending?.method === 'whatsapp') ? 0.6 : 1 }}>
                              <MessageCircle size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {pagination.totalPages > 1 && (
                <div style={{ padding: 16, borderTop: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <p style={{ fontSize: 13, color: '#6b7280' }}>
                    Showing {((pagination.page - 1) * pagination.limit) + 1} to {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total} invoices
                  </p>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button onClick={() => setPagination(prev => ({ ...prev, page: prev.page - 1 }))} disabled={pagination.page === 1}
                      style={{ padding: '8px 16px', border: '1.5px solid #e5e7eb', background: '#fff', borderRadius: 8, fontSize: 13, cursor: pagination.page === 1 ? 'not-allowed' : 'pointer', opacity: pagination.page === 1 ? 0.5 : 1 }}>
                      Previous
                    </button>
                    <span style={{ padding: '8px 16px', fontSize: 13, fontWeight: 600, color: '#111827' }}>
                      Page {pagination.page} of {pagination.totalPages}
                    </span>
                    <button onClick={() => setPagination(prev => ({ ...prev, page: prev.page + 1 }))} disabled={pagination.page === pagination.totalPages}
                      style={{ padding: '8px 16px', border: '1.5px solid #e5e7eb', background: '#fff', borderRadius: 8, fontSize: 13, cursor: pagination.page === pagination.totalPages ? 'not-allowed' : 'pointer', opacity: pagination.page === pagination.totalPages ? 0.5 : 1 }}>
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
