// ═══════════════════════════════════════════════════════════════════════════════
// REPORTS PORTAL CONTROLLER - Analytics, Reports & Export APIs
// ═══════════════════════════════════════════════════════════════════════════════

const { pool } = require('../config/db');

// ─── Get Shipment Report ───────────────────────────────────────────────────────
const getShipmentReport = async (req, res) => {
  try {
    const { 
      date_from, 
      date_to, 
      warehouse_id, 
      courier_id,
      status,
      group_by = 'day' // 'day', 'week', 'month'
    } = req.query;
    
    const filters = ['s.is_archived = FALSE'];
    const params = [];
    let paramIndex = 1;
    
    if (date_from && date_to) {
      filters.push(`s.created_at BETWEEN $${paramIndex} AND $${paramIndex + 1}`);
      params.push(date_from, date_to);
      paramIndex += 2;
    }
    
    if (warehouse_id) {
      filters.push(`s.warehouse_id = $${paramIndex}`);
      params.push(warehouse_id);
      paramIndex++;
    }
    
    if (courier_id) {
      filters.push(`s.courier_partner_id = $${paramIndex}`);
      params.push(courier_id);
      paramIndex++;
    }
    
    if (status) {
      filters.push(`s.status = $${paramIndex}`);
      params.push(status);
      paramIndex++;
    }
    
    // Determine date grouping
    let dateGroup = "DATE_TRUNC('day', s.created_at)";
    if (group_by === 'week') {
      dateGroup = "DATE_TRUNC('week', s.created_at)";
    } else if (group_by === 'month') {
      dateGroup = "DATE_TRUNC('month', s.created_at)";
    }
    
    const query = `
      SELECT 
        ${dateGroup} as period,
        COUNT(*) as total_shipments,
        COUNT(*) FILTER (WHERE s.status = 'delivered') as delivered,
        COUNT(*) FILTER (WHERE s.status = 'delivery_failed') as failed,
        COUNT(*) FILTER (WHERE s.status IN ('rto_initiated', 'rto_in_transit', 'rto_delivered')) as rto,
        SUM(s.cod_amount) as total_cod_amount,
        SUM(CASE WHEN s.status = 'delivered' THEN s.cod_amount ELSE 0 END) as collected_cod,
        SUM(s.shipping_charges) as total_shipping_charges,
        AVG(CASE WHEN s.delivered_at IS NOT NULL AND s.shipped_at IS NOT NULL 
            THEN EXTRACT(EPOCH FROM (s.delivered_at - s.shipped_at))/86400 
            ELSE NULL END) as avg_delivery_days
      FROM src_shipments s
      WHERE ${filters.join(' AND ')}
      GROUP BY period
      ORDER BY period DESC
    `;
    
    const result = await pool.query(query, params);
    
    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error('Get shipment report error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch shipment report',
      error: error.message,
    });
  }
};

// ─── Get Courier Performance Report ────────────────────────────────────────────
const getCourierPerformanceReport = async (req, res) => {
  try {
    const { date_from, date_to } = req.query;
    
    const filters = ['s.is_archived = FALSE'];
    const params = [];
    
    if (date_from && date_to) {
      filters.push('s.created_at BETWEEN $1 AND $2');
      params.push(date_from, date_to);
    }
    
    const query = `
      SELECT 
        cp.id as courier_id,
        cp.name as courier_name,
        cp.logo_url,
        COUNT(s.id) as total_shipments,
        COUNT(*) FILTER (WHERE s.status = 'delivered') as delivered,
        COUNT(*) FILTER (WHERE s.status = 'delivery_failed') as failed,
        COUNT(*) FILTER (WHERE s.status IN ('rto_initiated', 'rto_in_transit', 'rto_delivered')) as rto,
        COUNT(*) FILTER (WHERE s.status = 'cancelled') as cancelled,
        ROUND(
          (COUNT(*) FILTER (WHERE s.status = 'delivered')::decimal / 
          NULLIF(COUNT(*) FILTER (WHERE s.status NOT IN ('pending', 'processing', 'cancelled')), 0)) * 100,
          2
        ) as delivery_success_rate,
        AVG(CASE WHEN s.delivered_at IS NOT NULL AND s.shipped_at IS NOT NULL 
            THEN EXTRACT(EPOCH FROM (s.delivered_at - s.shipped_at))/86400 
            ELSE NULL END) as avg_delivery_days,
        SUM(s.shipping_charges) as total_shipping_charges,
        SUM(CASE WHEN s.status = 'delivered' THEN s.cod_amount ELSE 0 END) as collected_cod
      FROM src_courier_partners cp
      LEFT JOIN src_shipments s ON cp.id = s.courier_partner_id AND ${filters.join(' AND ')}
      WHERE cp.is_active = TRUE
      GROUP BY cp.id, cp.name, cp.logo_url
      HAVING COUNT(s.id) > 0
      ORDER BY total_shipments DESC
    `;
    
    const result = await pool.query(query, params);
    
    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error('Get courier performance report error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch courier performance report',
      error: error.message,
    });
  }
};

// ─── Get COD Report ────────────────────────────────────────────────────────────
const getCODReport = async (req, res) => {
  try {
    const { date_from, date_to, courier_id, status = 'all' } = req.query;
    
    const filters = ["s.is_archived = FALSE", "s.payment_method = 'cod'"];
    const params = [];
    let paramIndex = 1;
    
    if (date_from && date_to) {
      filters.push(`s.created_at BETWEEN $${paramIndex} AND $${paramIndex + 1}`);
      params.push(date_from, date_to);
      paramIndex += 2;
    }
    
    if (courier_id) {
      filters.push(`s.courier_partner_id = $${paramIndex}`);
      params.push(courier_id);
      paramIndex++;
    }
    
    if (status !== 'all') {
      if (status === 'collected') {
        filters.push(`s.status = 'delivered'`);
      } else if (status === 'pending') {
        filters.push(`s.status NOT IN ('delivered', 'cancelled')`);
      }
    }
    
    const summaryQuery = `
      SELECT 
        COUNT(*) as total_cod_shipments,
        SUM(s.cod_amount) as total_cod_amount,
        SUM(CASE WHEN s.status = 'delivered' THEN s.cod_amount ELSE 0 END) as collected_amount,
        SUM(CASE WHEN s.status NOT IN ('delivered', 'cancelled') THEN s.cod_amount ELSE 0 END) as pending_amount,
        COUNT(*) FILTER (WHERE s.status = 'delivered') as collected_count,
        COUNT(*) FILTER (WHERE s.status NOT IN ('delivered', 'cancelled')) as pending_count
      FROM src_shipments s
      WHERE ${filters.join(' AND ')}
    `;
    
    const summaryResult = await pool.query(summaryQuery, params);
    
    // Detailed breakdown by courier
    const detailQuery = `
      SELECT 
        cp.name as courier_name,
        COUNT(*) as shipment_count,
        SUM(s.cod_amount) as total_amount,
        SUM(CASE WHEN s.status = 'delivered' THEN s.cod_amount ELSE 0 END) as collected,
        SUM(CASE WHEN s.status NOT IN ('delivered', 'cancelled') THEN s.cod_amount ELSE 0 END) as pending
      FROM src_shipments s
      LEFT JOIN src_courier_partners cp ON s.courier_partner_id = cp.id
      WHERE ${filters.join(' AND ')}
      GROUP BY cp.name
      ORDER BY total_amount DESC
    `;
    
    const detailResult = await pool.query(detailQuery, params);
    
    res.json({
      success: true,
      data: {
        summary: summaryResult.rows[0],
        by_courier: detailResult.rows,
      },
    });
  } catch (error) {
    console.error('Get COD report error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch COD report',
      error: error.message,
    });
  }
};

// ─── Export CSV ────────────────────────────────────────────────────────────────
const exportCSV = async (req, res) => {
  try {
    const { 
      type = 'shipments', // 'shipments', 'orders', 'returns', 'cod'
      date_from, 
      date_to 
    } = req.query;
    
    let query = '';
    let filename = '';
    const params = [];
    
    if (type === 'shipments') {
      query = `
        SELECT 
          s.shipment_id,
          s.created_at,
          o.order_id,
          o.full_name as customer_name,
          o.mobile as customer_phone,
          o.city,
          o.state,
          o.pincode,
          s.status,
          s.payment_method,
          s.cod_amount,
          s.weight,
          s.tracking_number,
          cp.name as courier_name,
          w.name as warehouse_name,
          s.shipped_at,
          s.delivered_at
        FROM src_shipments s
        LEFT JOIN src_orders o ON s.order_id = o.id
        LEFT JOIN src_courier_partners cp ON s.courier_partner_id = cp.id
        LEFT JOIN src_warehouses w ON s.warehouse_id = w.id
        WHERE s.is_archived = FALSE
          ${date_from && date_to ? 'AND s.created_at BETWEEN $1 AND $2' : ''}
        ORDER BY s.created_at DESC
      `;
      filename = `shipments_export_${Date.now()}.csv`;
      if (date_from && date_to) {
        params.push(date_from, date_to);
      }
    } else if (type === 'cod') {
      query = `
        SELECT 
          s.shipment_id,
          s.created_at,
          o.order_id,
          o.full_name as customer_name,
          o.mobile as customer_phone,
          s.cod_amount,
          s.status,
          cp.name as courier_name,
          CASE WHEN s.status = 'delivered' THEN 'Collected' ELSE 'Pending' END as collection_status,
          s.delivered_at as collected_date
        FROM src_shipments s
        LEFT JOIN src_orders o ON s.order_id = o.id
        LEFT JOIN src_courier_partners cp ON s.courier_partner_id = cp.id
        WHERE s.is_archived = FALSE 
          AND s.payment_method = 'cod'
          ${date_from && date_to ? 'AND s.created_at BETWEEN $1 AND $2' : ''}
        ORDER BY s.created_at DESC
      `;
      filename = `cod_report_${Date.now()}.csv`;
      if (date_from && date_to) {
        params.push(date_from, date_to);
      }
    }
    
    const result = await pool.query(query, params);
    
    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No data found for export',
      });
    }
    
    // Convert to CSV
    const headers = Object.keys(result.rows[0]);
    const csvRows = [];
    
    // Add header row
    csvRows.push(headers.join(','));
    
    // Add data rows
    for (const row of result.rows) {
      const values = headers.map(header => {
        const value = row[header];
        // Handle null, escape quotes, wrap in quotes if contains comma
        if (value === null) return '';
        const escaped = String(value).replace(/"/g, '""');
        return escaped.includes(',') ? `"${escaped}"` : escaped;
      });
      csvRows.push(values.join(','));
    }
    
    const csvContent = csvRows.join('\n');
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csvContent);
  } catch (error) {
    console.error('Export CSV error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to export data',
      error: error.message,
    });
  }
};

// ─── Global Search ─────────────────────────────────────────────────────────────
const globalSearch = async (req, res) => {
  try {
    const { q } = req.query;
    
    if (!q || q.length < 3) {
      return res.status(400).json({
        success: false,
        message: 'Search query must be at least 3 characters',
      });
    }
    
    const searchPattern = `%${q}%`;
    
    // Search shipments
    const shipmentsQuery = `
      SELECT 
        'shipment' as type,
        s.id,
        s.shipment_id as reference,
        o.full_name as customer_name,
        s.status,
        s.created_at
      FROM src_shipments s
      LEFT JOIN src_orders o ON s.order_id = o.id
      WHERE 
        s.shipment_id ILIKE $1 OR
        s.tracking_number ILIKE $1 OR
        o.order_id ILIKE $1 OR
        o.full_name ILIKE $1 OR
        o.mobile ILIKE $1
      LIMIT 10
    `;
    
    // Search orders
    const ordersQuery = `
      SELECT 
        'order' as type,
        o.id,
        o.order_id as reference,
        o.full_name as customer_name,
        o.status,
        o.created_at
      FROM src_orders o
      WHERE 
        o.order_id ILIKE $1 OR
        o.full_name ILIKE $1 OR
        o.mobile ILIKE $1 OR
        o.email ILIKE $1
      LIMIT 10
    `;
    
    // Search returns
    const returnsQuery = `
      SELECT 
        'return' as type,
        rs.id,
        rs.return_shipment_id as reference,
        o.full_name as customer_name,
        rs.status,
        rs.created_at
      FROM src_return_shipments rs
      LEFT JOIN src_shipments s ON rs.original_shipment_id = s.id
      LEFT JOIN src_orders o ON s.order_id = o.id
      WHERE 
        rs.return_shipment_id ILIKE $1 OR
        s.shipment_id ILIKE $1
      LIMIT 10
    `;
    
    const [shipmentsResult, ordersResult, returnsResult] = await Promise.all([
      pool.query(shipmentsQuery, [searchPattern]),
      pool.query(ordersQuery, [searchPattern]),
      pool.query(returnsQuery, [searchPattern]),
    ]);
    
    res.json({
      success: true,
      data: {
        shipments: shipmentsResult.rows,
        orders: ordersResult.rows,
        returns: returnsResult.rows,
        total: shipmentsResult.rows.length + ordersResult.rows.length + returnsResult.rows.length,
      },
    });
  } catch (error) {
    console.error('Global search error:', error);
    res.status(500).json({
      success: false,
      message: 'Search failed',
      error: error.message,
    });
  }
};

module.exports = {
  getShipmentReport,
  getCourierPerformanceReport,
  getCODReport,
  exportCSV,
  globalSearch,
};
