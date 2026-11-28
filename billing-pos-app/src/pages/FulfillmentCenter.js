/**
 * Fulfillment Center
 * Order fulfillment pipeline, COD collection, payment plans,
 * invoices with barcode & QR, and payment confirmation.
 */

import React, { useState, useMemo, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { formatCurrency, formatDate } from '../utils/helpers';
import {
  Package, Truck, CheckCircle, Clock, XCircle, AlertTriangle,
  Search, ChevronDown, ChevronUp, Eye, RefreshCw, DollarSign,
  FileText, BarChart3, Filter, ArrowRight, Layers,
  MapPin, Phone, User, Calendar, CreditCard, Hash,
} from 'lucide-react';
import Modal from '../components/Modal';
import toast from 'react-hot-toast';
import { format, subDays, startOfDay, endOfDay } from 'date-fns';

// ─── Fulfillment stage config ─────────────────────────────────────────────────
const STAGES = [
  { key: 'pending',          label: 'Pending',          color: 'gray',   icon: Clock },
  { key: 'packed',           label: 'Packed',           color: 'blue',   icon: Package },
  { key: 'dispatched',       label: 'Dispatched',       color: 'indigo', icon: Truck },
  { key: 'shipped',          label: 'Shipped',          color: 'purple', icon: Truck },
  { key: 'out_for_delivery', label: 'Out for Delivery', color: 'orange', icon: MapPin },
  { key: 'delivered',        label: 'Delivered',        color: 'green',  icon: CheckCircle },
  { key: 'returned',         label: 'Returned',         color: 'yellow', icon: RefreshCw },
  { key: 'cancelled',        label: 'Cancelled',        color: 'red',    icon: XCircle },
];

const STAGE_MAP = Object.fromEntries(STAGES.map(s => [s.key, s]));

const STAGE_COLORS = {
  gray:   'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
  blue:   'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  indigo: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300',
  purple: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
  orange: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
  green:  'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
  yellow: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300',
  red:    'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
};

// ─── Local storage key for fulfillment stage overrides ────────────────────────
const LS_KEY = 'fulfillment_stages';

const loadStageData = () => {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) || '{}');
  } catch {
    return {};
  }
};

const saveStageData = (data) => {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
};

// ─── KPI card ─────────────────────────────────────────────────────────────────
function KpiCard({ label, value, icon: Icon, color = 'blue', sub }) {
  const colorMap = {
    blue:   'bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400',
    green:  'bg-green-50 text-green-600 dark:bg-green-900/30 dark:text-green-400',
    orange: 'bg-orange-50 text-orange-600 dark:bg-orange-900/30 dark:text-orange-400',
    red:    'bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400',
    purple: 'bg-purple-50 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400',
  };
  return (
    <div className="card p-4">
      <div className="flex items-center gap-3">
        <div className={`p-2.5 rounded-xl ${colorMap[color]}`}>
          <Icon size={20} />
        </div>
        <div>
          <p className="text-xs text-gray-500 dark:text-gray-400">{label}</p>
          <p className="text-xl font-bold text-gray-900 dark:text-white">{value}</p>
          {sub && <p className="text-xs text-gray-400">{sub}</p>}
        </div>
      </div>
    </div>
  );
}

// ─── Stage badge ──────────────────────────────────────────────────────────────
function StageBadge({ stage }) {
  const cfg = STAGE_MAP[stage] || STAGE_MAP.pending;
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${STAGE_COLORS[cfg.color]}`}>
      <Icon size={11} />
      {cfg.label}
    </span>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function FulfillmentCenter() {
  const { invoices = [], company, updateInvoice } = useApp();

  // Stage overrides stored locally (invoice_id → stage key)
  const [stageData, setStageData] = useState(loadStageData);

  const [search, setSearch]       = useState('');
  const [stageFilter, setStageFilter] = useState('all');
  const [payFilter, setPayFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('30days');
  const [sortAsc, setSortAsc]     = useState(false);
  const [viewOrder, setViewOrder] = useState(null);
  const [activeTab, setActiveTab] = useState('pipeline');
  const [showStageModal, setShowStageModal] = useState(null); // { invoice }
  const [newStage, setNewStage]   = useState('');
  const [stageNote, setStageNote] = useState('');
  const [savingStage, setSavingStage] = useState(false);

  // ── Date filter helper ──
  const dateBounds = useMemo(() => {
    const now = new Date();
    switch (dateFilter) {
      case 'today':   return { from: startOfDay(now), to: endOfDay(now) };
      case '7days':   return { from: startOfDay(subDays(now, 6)), to: endOfDay(now) };
      case '30days':  return { from: startOfDay(subDays(now, 29)), to: endOfDay(now) };
      case '90days':  return { from: startOfDay(subDays(now, 89)), to: endOfDay(now) };
      default:        return null;
    }
  }, [dateFilter]);

  // ── Enrich invoices with fulfillment stage ──
  const orders = useMemo(() => {
    if (!Array.isArray(invoices)) return [];
    return invoices.map(inv => ({
      ...inv,
      fulfillmentStage: stageData[inv.id] || 'pending',
    }));
  }, [invoices, stageData]);

  // ── Filtered + sorted orders ──
  const filtered = useMemo(() => {
    return orders
      .filter(o => {
        if (stageFilter !== 'all' && o.fulfillmentStage !== stageFilter) return false;
        if (payFilter !== 'all') {
          const mode = (o.paymentMode || '').toLowerCase();
          if (payFilter === 'cod' && !mode.includes('cod')) return false;
          if (payFilter === 'paid' && mode.includes('cod')) return false;
        }
        if (dateBounds) {
          const d = new Date(o.date);
          if (d < dateBounds.from || d > dateBounds.to) return false;
        }
        if (search) {
          const q = search.toLowerCase();
          if (
            !(o.invoiceNumber?.toLowerCase().includes(q) ||
              o.customerName?.toLowerCase().includes(q) ||
              o.customerPhone?.includes(q))
          ) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const diff = new Date(b.date) - new Date(a.date);
        return sortAsc ? -diff : diff;
      });
  }, [orders, stageFilter, payFilter, dateBounds, search, sortAsc]);

  // ── KPI metrics ──
  const metrics = useMemo(() => {
    const total      = orders.length;
    const pending    = orders.filter(o => o.fulfillmentStage === 'pending').length;
    const inTransit  = orders.filter(o => ['packed','dispatched','shipped','out_for_delivery'].includes(o.fulfillmentStage)).length;
    const delivered  = orders.filter(o => o.fulfillmentStage === 'delivered').length;
    const codOrders  = orders.filter(o => (o.paymentMode || '').toLowerCase().includes('cod'));
    const codTotal   = codOrders.reduce((s, o) => s + Number(o.total || 0), 0);
    const codPending = codOrders.filter(o => o.fulfillmentStage !== 'delivered').length;
    return { total, pending, inTransit, delivered, codOrders: codOrders.length, codTotal, codPending };
  }, [orders]);

  // ── Stage pipeline counts ──
  const stageCounts = useMemo(() => {
    const map = {};
    STAGES.forEach(s => { map[s.key] = 0; });
    orders.forEach(o => { map[o.fulfillmentStage] = (map[o.fulfillmentStage] || 0) + 1; });
    return map;
  }, [orders]);

  // ── Advance stage handler ──
  const handleAdvanceStage = useCallback(async () => {
    if (!showStageModal || !newStage) return;
    setSavingStage(true);
    try {
      const updated = { ...stageData, [showStageModal.id]: newStage };
      setStageData(updated);
      saveStageData(updated);
      // Also persist a note in invoice if possible
      if (stageNote && updateInvoice) {
        await updateInvoice(showStageModal.id, {
          ...showStageModal,
          fulfillmentNote: stageNote,
          fulfillmentStage: newStage,
          fulfillmentUpdatedAt: new Date().toISOString(),
        }).catch(() => {});
      }
      toast.success(`Order moved to "${STAGE_MAP[newStage]?.label || newStage}"`);
      setShowStageModal(null);
      setNewStage('');
      setStageNote('');
    } catch {
      toast.error('Failed to update stage');
    } finally {
      setSavingStage(false);
    }
  }, [showStageModal, newStage, stageData, stageNote, updateInvoice]);

  const currency = company?.currency || '₹';

  // ─── Tab navigation ───────────────────────────────────────────────────────
  const tabs = [
    { id: 'pipeline',  label: 'Pipeline',      icon: Layers },
    { id: 'orders',    label: 'All Orders',    icon: FileText },
    { id: 'cod',       label: 'COD Collection',icon: DollarSign },
    { id: 'analytics', label: 'Analytics',     icon: BarChart3 },
  ];

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-screen-2xl mx-auto">

      {/* ── Page header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <Truck size={24} className="text-primary-600" />
            Fulfillment Center
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            Order fulfillment pipeline, COD collection, payment plans, invoices with barcode &amp; QR, and payment confirmation
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={dateFilter}
            onChange={e => setDateFilter(e.target.value)}
            className="input text-sm py-1.5"
          >
            <option value="today">Today</option>
            <option value="7days">Last 7 Days</option>
            <option value="30days">Last 30 Days</option>
            <option value="90days">Last 90 Days</option>
            <option value="all">All Time</option>
          </select>
        </div>
      </div>

      {/* ── KPI row ── */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <KpiCard label="Total Orders"   value={metrics.total}       icon={FileText}    color="blue" />
        <KpiCard label="Pending"        value={metrics.pending}     icon={Clock}       color="orange" />
        <KpiCard label="In Transit"     value={metrics.inTransit}   icon={Truck}       color="purple" />
        <KpiCard label="Delivered"      value={metrics.delivered}   icon={CheckCircle} color="green" />
        <KpiCard label="COD Orders"     value={metrics.codOrders}   icon={DollarSign}  color="red"
          sub={`Pending: ${metrics.codPending}`} />
        <KpiCard label="COD Value"
          value={formatCurrency(metrics.codTotal, currency)}
          icon={CreditCard} color="blue" />
      </div>

      {/* ── Tabs ── */}
      <div className="flex gap-1 border-b border-gray-200 dark:border-gray-700">
        {tabs.map(t => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px ${
                activeTab === t.id
                  ? 'border-primary-600 text-primary-600 dark:text-primary-400'
                  : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300'
              }`}
            >
              <Icon size={15} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* PIPELINE TAB */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'pipeline' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {STAGES.map(s => {
              const Icon = s.icon;
              const count = stageCounts[s.key] || 0;
              return (
                <button
                  key={s.key}
                  onClick={() => setStageFilter(stageFilter === s.key ? 'all' : s.key)}
                  className={`card p-3 text-left transition-all hover:shadow-md ${
                    stageFilter === s.key ? 'ring-2 ring-primary-500' : ''
                  }`}
                >
                  <div className={`inline-flex p-2 rounded-lg mb-2 ${STAGE_COLORS[s.color]}`}>
                    <Icon size={16} />
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 leading-tight">{s.label}</p>
                  <p className="text-2xl font-bold text-gray-900 dark:text-white">{count}</p>
                </button>
              );
            })}
          </div>

          {/* Flow diagram */}
          <div className="card p-4">
            <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">Order Flow</h3>
            <div className="flex items-center gap-1 overflow-x-auto pb-2">
              {['pending','packed','dispatched','shipped','out_for_delivery','delivered'].map((s, i, arr) => {
                const cfg = STAGE_MAP[s];
                const Icon = cfg.icon;
                const count = stageCounts[s] || 0;
                return (
                  <React.Fragment key={s}>
                    <div className={`flex flex-col items-center px-3 py-2 rounded-xl min-w-[80px] ${STAGE_COLORS[cfg.color]}`}>
                      <Icon size={18} />
                      <span className="text-xs font-medium mt-1 text-center leading-tight">{cfg.label}</span>
                      <span className="text-lg font-bold">{count}</span>
                    </div>
                    {i < arr.length - 1 && (
                      <ArrowRight size={14} className="text-gray-400 flex-shrink-0" />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* ALL ORDERS TAB                                                        */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="flex flex-wrap gap-2 items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                className="input pl-9 text-sm py-1.5 w-full"
                placeholder="Search order, customer, phone…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <select
              value={stageFilter}
              onChange={e => setStageFilter(e.target.value)}
              className="input text-sm py-1.5"
            >
              <option value="all">All Stages</option>
              {STAGES.map(s => (
                <option key={s.key} value={s.key}>{s.label} ({stageCounts[s.key] || 0})</option>
              ))}
            </select>
            <select
              value={payFilter}
              onChange={e => setPayFilter(e.target.value)}
              className="input text-sm py-1.5"
            >
              <option value="all">All Payments</option>
              <option value="cod">COD Only</option>
              <option value="paid">Prepaid</option>
            </select>
            <button
              onClick={() => setSortAsc(a => !a)}
              className="btn-secondary text-sm py-1.5 flex items-center gap-1"
            >
              {sortAsc ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              {sortAsc ? 'Oldest' : 'Newest'}
            </button>
          </div>

          {/* Table */}
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 dark:bg-gray-800 border-b border-gray-100 dark:border-gray-700">
                    {['Invoice #','Customer','Date','Amount','Payment','Stage','Actions'].map(h => (
                      <th key={h} className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-gray-400 text-sm">
                        No orders found
                      </td>
                    </tr>
                  )}
                  {filtered.map(order => (
                    <tr key={order.id} className="border-b border-gray-50 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                      <td className="px-4 py-3">
                        <span className="font-medium text-primary-600 dark:text-primary-400">{order.invoiceNumber || `#${order.id}`}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <User size={13} className="text-gray-400 flex-shrink-0" />
                          <div>
                            <div className="font-medium text-gray-900 dark:text-white">{order.customerName || 'Walk-in'}</div>
                            {order.customerPhone && (
                              <div className="text-xs text-gray-400 flex items-center gap-0.5">
                                <Phone size={10} />
                                {order.customerPhone}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-gray-500 whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <Calendar size={12} className="text-gray-400" />
                          {order.date ? format(new Date(order.date), 'dd MMM yy') : '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-semibold text-gray-900 dark:text-white whitespace-nowrap">
                        {formatCurrency(order.total, currency)}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          (order.paymentMode || '').toLowerCase().includes('cod')
                            ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300'
                            : 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300'
                        }`}>
                          {order.paymentMode || 'Unknown'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <StageBadge stage={order.fulfillmentStage} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => setViewOrder(order)}
                            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 hover:text-primary-600"
                            title="View details"
                          >
                            <Eye size={15} />
                          </button>
                          <button
                            onClick={() => { setShowStageModal(order); setNewStage(order.fulfillmentStage); }}
                            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 hover:text-green-600"
                            title="Update stage"
                          >
                            <ArrowRight size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filtered.length > 0 && (
              <div className="px-4 py-2.5 border-t border-gray-100 dark:border-gray-700 text-xs text-gray-400">
                Showing {filtered.length} of {orders.length} orders
              </div>
            )}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* COD TAB                                                               */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'cod' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <KpiCard
              label="Total COD Orders"
              value={orders.filter(o => (o.paymentMode || '').toLowerCase().includes('cod')).length}
              icon={Hash} color="orange"
            />
            <KpiCard
              label="COD Value"
              value={formatCurrency(
                orders.filter(o => (o.paymentMode || '').toLowerCase().includes('cod'))
                      .reduce((s, o) => s + Number(o.total || 0), 0),
                currency
              )}
              icon={DollarSign} color="green"
            />
            <KpiCard
              label="Pending Collection"
              value={orders.filter(o =>
                (o.paymentMode || '').toLowerCase().includes('cod') &&
                o.fulfillmentStage !== 'delivered'
              ).length}
              icon={AlertTriangle} color="red"
            />
          </div>

          <div className="card overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-700">
              <h3 className="font-semibold text-gray-900 dark:text-white">COD Orders</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 dark:bg-gray-800 border-b border-gray-100 dark:border-gray-700">
                    {['Invoice #','Customer','Date','Amount Due','Stage','Collection Status'].map(h => (
                      <th key={h} className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {orders
                    .filter(o => (o.paymentMode || '').toLowerCase().includes('cod'))
                    .sort((a, b) => new Date(b.date) - new Date(a.date))
                    .map(order => (
                      <tr key={order.id} className="border-b border-gray-50 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50">
                        <td className="px-4 py-3 font-medium text-primary-600 dark:text-primary-400">{order.invoiceNumber || `#${order.id}`}</td>
                        <td className="px-4 py-3 text-gray-900 dark:text-white">{order.customerName || 'Walk-in'}</td>
                        <td className="px-4 py-3 text-gray-500 whitespace-nowrap">
                          {order.date ? format(new Date(order.date), 'dd MMM yy') : '—'}
                        </td>
                        <td className="px-4 py-3 font-semibold text-gray-900 dark:text-white">{formatCurrency(order.total, currency)}</td>
                        <td className="px-4 py-3"><StageBadge stage={order.fulfillmentStage} /></td>
                        <td className="px-4 py-3">
                          {order.fulfillmentStage === 'delivered' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300">
                              <CheckCircle size={11} /> Collected
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300">
                              <Clock size={11} /> Pending
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  }
                  {orders.filter(o => (o.paymentMode || '').toLowerCase().includes('cod')).length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-gray-400 text-sm">
                        No COD orders found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* ANALYTICS TAB                                                         */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'analytics' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Stage breakdown */}
            <div className="card p-4">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-3">Stage Breakdown</h3>
              <div className="space-y-2">
                {STAGES.map(s => {
                  const count = stageCounts[s.key] || 0;
                  const pct   = orders.length ? Math.round((count / orders.length) * 100) : 0;
                  return (
                    <div key={s.key} className="flex items-center gap-3">
                      <div className="w-24 text-xs text-gray-600 dark:text-gray-400 truncate">{s.label}</div>
                      <div className="flex-1 bg-gray-100 dark:bg-gray-700 rounded-full h-2">
                        <div
                          className={`h-2 rounded-full ${STAGE_COLORS[s.color].split(' ')[0].replace('bg-', 'bg-')}`}
                          style={{ width: `${pct}%`, minWidth: count > 0 ? '4px' : '0' }}
                        />
                      </div>
                      <div className="w-8 text-xs font-medium text-right text-gray-700 dark:text-gray-300">{count}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Payment method breakdown */}
            <div className="card p-4">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-3">Payment Methods</h3>
              {(() => {
                const methodMap = {};
                orders.forEach(o => {
                  const m = o.paymentMode || 'Unknown';
                  if (!methodMap[m]) methodMap[m] = { count: 0, total: 0 };
                  methodMap[m].count++;
                  methodMap[m].total += Number(o.total || 0);
                });
                const methods = Object.entries(methodMap).sort((a, b) => b[1].count - a[1].count);
                return (
                  <div className="space-y-2">
                    {methods.length === 0 && <p className="text-gray-400 text-sm">No data</p>}
                    {methods.map(([method, data]) => (
                      <div key={method} className="flex items-center justify-between py-1.5 border-b border-gray-50 dark:border-gray-700 last:border-0">
                        <div>
                          <span className="text-sm font-medium text-gray-900 dark:text-white">{method}</span>
                          <span className="text-xs text-gray-400 ml-2">{data.count} orders</span>
                        </div>
                        <span className="text-sm font-semibold text-primary-600 dark:text-primary-400">
                          {formatCurrency(data.total, currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Summary stats */}
          <div className="card p-4">
            <h3 className="font-semibold text-gray-900 dark:text-white mb-3">Summary</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
              <div>
                <p className="text-2xl font-bold text-gray-900 dark:text-white">{orders.length}</p>
                <p className="text-xs text-gray-500">Total Orders</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-green-600">
                  {orders.length ? Math.round((stageCounts.delivered / orders.length) * 100) : 0}%
                </p>
                <p className="text-xs text-gray-500">Delivery Rate</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-primary-600">
                  {formatCurrency(
                    orders.reduce((s, o) => s + Number(o.total || 0), 0),
                    currency
                  )}
                </p>
                <p className="text-xs text-gray-500">Total Value</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-orange-600">
                  {orders.length
                    ? formatCurrency(
                        orders.reduce((s, o) => s + Number(o.total || 0), 0) / orders.length,
                        currency
                      )
                    : formatCurrency(0, currency)}
                </p>
                <p className="text-xs text-gray-500">Avg Order Value</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* ORDER DETAIL MODAL                                                    */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      {viewOrder && (
        <Modal onClose={() => setViewOrder(null)} title={`Order ${viewOrder.invoiceNumber || `#${viewOrder.id}`}`}>
          <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
            {/* Customer info */}
            <div className="bg-gray-50 dark:bg-gray-800 rounded-xl p-3 space-y-1.5">
              <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Customer</h4>
              <p className="font-medium text-gray-900 dark:text-white">{viewOrder.customerName || 'Walk-in'}</p>
              {viewOrder.customerPhone && <p className="text-sm text-gray-500">📞 {viewOrder.customerPhone}</p>}
              {viewOrder.customerEmail && <p className="text-sm text-gray-500">✉️ {viewOrder.customerEmail}</p>}
            </div>

            {/* Order info */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-gray-50 dark:bg-gray-800 rounded-xl p-3">
                <p className="text-xs text-gray-500">Date</p>
                <p className="font-medium text-gray-900 dark:text-white">
                  {viewOrder.date ? format(new Date(viewOrder.date), 'dd MMM yyyy, HH:mm') : '—'}
                </p>
              </div>
              <div className="bg-gray-50 dark:bg-gray-800 rounded-xl p-3">
                <p className="text-xs text-gray-500">Total Amount</p>
                <p className="font-semibold text-primary-600 text-lg">{formatCurrency(viewOrder.total, currency)}</p>
              </div>
              <div className="bg-gray-50 dark:bg-gray-800 rounded-xl p-3">
                <p className="text-xs text-gray-500">Payment Mode</p>
                <p className="font-medium text-gray-900 dark:text-white">{viewOrder.paymentMode || '—'}</p>
              </div>
              <div className="bg-gray-50 dark:bg-gray-800 rounded-xl p-3">
                <p className="text-xs text-gray-500">Fulfillment Stage</p>
                <div className="mt-0.5"><StageBadge stage={viewOrder.fulfillmentStage} /></div>
              </div>
            </div>

            {/* Items */}
            {(viewOrder.items || []).length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Items</h4>
                <div className="space-y-1.5">
                  {(viewOrder.items || []).map((item, i) => (
                    <div key={i} className="flex justify-between items-center py-1.5 border-b border-gray-100 dark:border-gray-700 last:border-0 text-sm">
                      <span className="text-gray-900 dark:text-white">{item.name || item.productName || `Item ${i + 1}`}</span>
                      <span className="text-gray-500">×{item.qty || 1} · {formatCurrency((item.price || 0) * (item.qty || 1), currency)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Advance stage button */}
            <button
              onClick={() => { setViewOrder(null); setShowStageModal(viewOrder); setNewStage(viewOrder.fulfillmentStage); }}
              className="btn-primary w-full flex items-center justify-center gap-2"
            >
              <ArrowRight size={16} />
              Update Fulfillment Stage
            </button>
          </div>
        </Modal>
      )}

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* STAGE UPDATE MODAL                                                    */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      {showStageModal && (
        <Modal
          onClose={() => { setShowStageModal(null); setNewStage(''); setStageNote(''); }}
          title="Update Fulfillment Stage"
        >
          <div className="space-y-4">
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">
                Order <span className="font-semibold text-gray-900 dark:text-white">{showStageModal.invoiceNumber || `#${showStageModal.id}`}</span>
                {' · '}{showStageModal.customerName || 'Walk-in'}
              </p>
              <p className="text-xs text-gray-400">Current stage: <StageBadge stage={showStageModal.fulfillmentStage} /></p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">New Stage</label>
              <div className="grid grid-cols-2 gap-2">
                {STAGES.map(s => {
                  const Icon = s.icon;
                  return (
                    <button
                      key={s.key}
                      onClick={() => setNewStage(s.key)}
                      className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-sm font-medium transition-all ${
                        newStage === s.key
                          ? 'border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300'
                          : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:border-gray-300 dark:hover:border-gray-600'
                      }`}
                    >
                      <Icon size={14} />
                      {s.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Note (optional)</label>
              <textarea
                className="input w-full text-sm"
                rows={2}
                placeholder="e.g. Packed and ready, courier Bluedart, tracking #XYZ123"
                value={stageNote}
                onChange={e => setStageNote(e.target.value)}
              />
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => { setShowStageModal(null); setNewStage(''); setStageNote(''); }}
                className="btn-secondary flex-1"
              >
                Cancel
              </button>
              <button
                onClick={handleAdvanceStage}
                disabled={!newStage || savingStage}
                className="btn-primary flex-1 flex items-center justify-center gap-2"
              >
                {savingStage ? <RefreshCw size={15} className="animate-spin" /> : <CheckCircle size={15} />}
                Save Stage
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
