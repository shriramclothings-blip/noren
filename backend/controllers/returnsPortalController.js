// ═══════════════════════════════════════════════════════════════════════════════
// RETURNS PORTAL CONTROLLER
// ═══════════════════════════════════════════════════════════════════════════════

const { pool } = require('../config/db');
const {
  sendReturnInitiated,
  sendReturnApproved,
} = require('../services/shipmentMailService');

const getReturns = async (req, res) => {
  try {
    const { page = 1, limit = 20, status, type } = req.query;
    const offset = (page - 1) * limit;
    const filters = ['1=1'];
    const params = [];
    let p = 1;
    if (status) { filters.push(`rs.status = $${p++}`); params.push(status); }
    if (type)   { filters.push(`rs.return_type = $${p++}`); params.push(type); }

    const countRes = await pool.query(
      `SELECT COUNT(*) FROM src_return_shipments rs WHERE ${filters.join(' AND ')}`, params
    );
    const total = parseInt(countRes.rows[0].count);

    params.push(limit, offset);
    const rows = await pool.query(`
      SELECT rs.*, s.shipment_id AS original_shipment_number, o.order_id,
        o.full_name AS customer_name, o.mobile AS customer_phone, cp.name AS courier_name
      FROM src_return_shipments rs
      LEFT JOIN src_shipments s ON rs.original_shipment_id = s.id
      LEFT JOIN src_orders o ON s.order_id = o.id
      LEFT JOIN src_courier_partners cp ON rs.courier_partner_id = cp.id
      WHERE ${filters.join(' AND ')}
      ORDER BY rs.created_at DESC LIMIT $${p} OFFSET $${p + 1}
    `, params);

    res.json({
      success: true,
      data: {
        returns: rows.rows,
        pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    console.error('Get returns error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch returns', error: error.message });
  }
};

const getReturnDetails = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT rs.*, s.shipment_id AS original_shipment_number, o.order_id,
        o.full_name AS customer_name, o.mobile AS customer_phone, o.email AS customer_email,
        o.address, o.city, o.state, o.pincode, cp.name AS courier_name
      FROM src_return_shipments rs
      LEFT JOIN src_shipments s ON rs.original_shipment_id = s.id
      LEFT JOIN src_orders o ON s.order_id = o.id
      LEFT JOIN src_courier_partners cp ON rs.courier_partner_id = cp.id
      WHERE rs.id = $1
    `, [req.params.id]);

    if (!result.rows.length) return res.status(404).json({ success: false, message: 'Return not found' });
    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch return', error: error.message });
  }
};

const createReturn = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { original_shipment_id, return_type = 'customer_return', return_reason, return_notes } = req.body;

    const shipment = await client.query('SELECT * FROM src_shipments WHERE id = $1', [original_shipment_id]);
    if (!shipment.rows.length) throw new Error('Original shipment not found');

    const seqRes = await client.query(`SELECT 'RET' || TO_CHAR(NOW(),'YYMMDD') || LPAD(NEXTVAL('return_shipment_id_seq')::TEXT,6,'0') AS rid`);
    const return_shipment_id = seqRes.rows[0].rid;

    const result = await client.query(`
      INSERT INTO src_return_shipments (return_shipment_id, original_shipment_id, order_id,
        return_type, return_reason, return_notes, status, requested_by, created_at)
      VALUES ($1,$2,$3,$4,$5,$6,'pending',$7,NOW()) RETURNING *
    `, [return_shipment_id, original_shipment_id, shipment.rows[0].order_id,
        return_type, return_reason, return_notes, req.user.id]);

    await client.query(`UPDATE src_shipments SET status='return_initiated', updated_at=NOW() WHERE id=$1`, [original_shipment_id]);
    await client.query('COMMIT');

    // Email customer
    try {
      const r = await pool.query(
        `SELECT o.email, o.full_name FROM src_shipments s LEFT JOIN src_orders o ON s.order_id=o.id WHERE s.id=$1`,
        [original_shipment_id]
      );
      const shipmentRow = { order_id: shipment.rows[0].order_id, shipment_id: shipment.rows[0].shipment_id };
      if (r.rows[0]?.email) {
        sendReturnInitiated(r.rows[0].email, r.rows[0].full_name, shipmentRow, return_shipment_id, return_reason).catch(() => {});
      }
    } catch {}

    res.status(201).json({ success: true, message: 'Return created', data: result.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    res.status(500).json({ success: false, message: error.message || 'Failed to create return' });
  } finally {
    client.release();
  }
};

const updateReturnApproval = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { action, approval_notes } = req.body; // action: 'approve' | 'reject'
    if (!['approve', 'reject'].includes(action)) throw new Error('Invalid action');

    const status = action === 'approve' ? 'approved' : 'rejected';
    const tsCol  = action === 'approve' ? 'approved_at = NOW(),' : 'rejected_at = NOW(),';

    const result = await client.query(`
      UPDATE src_return_shipments
      SET status = $1, approved_by = $2, approval_notes = $3, ${tsCol} updated_at = NOW()
      WHERE id = $4 RETURNING *
    `, [status, req.user.id, approval_notes, req.params.id]);

    if (!result.rows.length) throw new Error('Return not found');
    await client.query('COMMIT');

    // Email customer on approval
    if (action === 'approve') {
      try {
        const ret = result.rows[0];
        const r = await pool.query(
          `SELECT o.email, o.full_name, s.shipment_id, s.order_id
           FROM src_return_shipments rs
           LEFT JOIN src_shipments s ON rs.original_shipment_id = s.id
           LEFT JOIN src_orders o ON s.order_id = o.id
           WHERE rs.id = $1`, [req.params.id]
        );
        if (r.rows[0]?.email) {
          sendReturnApproved(r.rows[0].email, r.rows[0].full_name, r.rows[0], ret.return_shipment_id).catch(() => {});
        }
      } catch {}
    }

    res.json({ success: true, message: `Return ${action}d`, data: result.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    res.status(500).json({ success: false, message: error.message || 'Action failed' });
  } finally {
    client.release();
  }
};

const receiveReturn = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { received_condition, qc_notes, refund_amount, action_taken = 'refund_initiated' } = req.body;

    const result = await client.query(`
      UPDATE src_return_shipments
      SET status='received', received_at=NOW(), received_condition=$1,
          qc_notes=$2, refund_amount=$3, action_taken=$4, updated_at=NOW()
      WHERE id=$5 RETURNING *
    `, [received_condition, qc_notes, refund_amount, action_taken, req.params.id]);

    if (!result.rows.length) throw new Error('Return not found');
    await client.query('COMMIT');
    res.json({ success: true, message: 'Return received', data: result.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    res.status(500).json({ success: false, message: error.message || 'Failed to receive return' });
  } finally {
    client.release();
  }
};

const getRTOs = async (req, res) => {
  try {
    const { page = 1, limit = 20, status } = req.query;
    const offset = (page - 1) * limit;
    const filters = ['1=1'];
    const params = [];
    let p = 1;
    if (status) { filters.push(`rto.status = $${p++}`); params.push(status); }
    params.push(limit, offset);

    const countRes = await pool.query(
      `SELECT COUNT(*) FROM src_rto_shipments rto WHERE ${filters.join(' AND ')}`,
      params.slice(0, p - 1)
    );
    const total = parseInt(countRes.rows[0].count);

    const rows = await pool.query(`
      SELECT rto.*, s.shipment_id AS original_shipment_number, o.order_id,
        o.full_name AS customer_name, o.mobile AS customer_phone, cp.name AS courier_name
      FROM src_rto_shipments rto
      LEFT JOIN src_shipments s ON rto.original_shipment_id = s.id
      LEFT JOIN src_orders o ON s.order_id = o.id
      LEFT JOIN src_courier_partners cp ON s.courier_partner_id = cp.id
      WHERE ${filters.join(' AND ')}
      ORDER BY rto.created_at DESC LIMIT $${p} OFFSET $${p + 1}
    `, params);

    res.json({
      success: true,
      data: {
        rtos: rows.rows,
        pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch RTOs', error: error.message });
  }
};

const getStaff = async (req, res) => {
  try {
    const { role, warehouse_id } = req.query;
    const filters = [`u.role IN ('warehouse_manager','warehouse_staff','delivery_agent','packer','dispatcher','shipment_manager')`];
    const params = [];
    let p = 1;
    if (role)         { filters.push(`u.role = $${p++}`); params.push(role); }
    if (warehouse_id) { filters.push(`u.warehouse_id = $${p++}`); params.push(warehouse_id); }

    const result = await pool.query(`
      SELECT u.id, u.name, u.email, u.phone, u.role, u.employee_code,
        u.warehouse_id, u.is_banned, w.name AS warehouse_name
      FROM src_users u
      LEFT JOIN src_warehouses w ON u.warehouse_id = w.id
      WHERE ${filters.join(' AND ')}
      ORDER BY u.name ASC
    `, params);

    res.json({ success: true, data: result.rows });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch staff', error: error.message });
  }
};

const createStaff = async (req, res) => {
  try {
    const { name, email, password, role, phone, warehouse_id, employee_code } = req.body;
    const bcrypt = require('bcryptjs');

    const existing = await pool.query('SELECT id FROM src_users WHERE email = $1', [email]);
    if (existing.rows.length) return res.status(400).json({ success: false, message: 'Email already exists' });

    const hash = password ? await bcrypt.hash(password, 10) : null;
    const result = await pool.query(`
      INSERT INTO src_users (name, email, password, role, phone, warehouse_id, employee_code, created_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,NOW())
      RETURNING id, name, email, role, phone, warehouse_id, employee_code
    `, [name, email, hash, role, phone || null, warehouse_id || null, employee_code || null]);

    res.status(201).json({ success: true, message: 'Staff created', data: result.rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to create staff', error: error.message });
  }
};

const updateStaff = async (req, res) => {
  try {
    const { id } = req.params;
    const allowed = ['name', 'phone', 'role', 'warehouse_id', 'employee_code', 'is_banned'];
    const sets = [], values = [];
    let p = 1;

    for (const [k, v] of Object.entries(req.body)) {
      if (allowed.includes(k)) { sets.push(`${k} = $${p++}`); values.push(v); }
    }

    // Handle password update separately
    if (req.body.password) {
      const bcrypt = require('bcryptjs');
      const hash = await bcrypt.hash(req.body.password, 10);
      sets.push(`password = $${p++}`);
      values.push(hash);
    }

    if (!sets.length) return res.status(400).json({ success: false, message: 'No valid fields' });
    values.push(id);

    const result = await pool.query(
      `UPDATE src_users SET ${sets.join(',')} WHERE id = $${p} RETURNING id, name, email, role, phone, warehouse_id, is_banned`,
      values
    );
    if (!result.rows.length) return res.status(404).json({ success: false, message: 'Staff not found' });
    res.json({ success: true, message: 'Staff updated', data: result.rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update staff', error: error.message });
  }
};

module.exports = { getReturns, getReturnDetails, createReturn, updateReturnApproval, receiveReturn, getRTOs, getStaff, createStaff, updateStaff };
