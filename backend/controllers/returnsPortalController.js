// ═══════════════════════════════════════════════════════════════════════════════
// RETURNS PORTAL CONTROLLER - Returns, RTO & Staff Management APIs
// ═══════════════════════════════════════════════════════════════════════════════

const { pool } = require('../config/db');

// ─── Get Returns ───────────────────────────────────────────────────────────────
const getReturns = async (req, res) => {
  try {
    const { page = 1, limit = 20, status, type } = req.query;
    const offset = (page - 1) * limit;
    
    const filters = ['1=1'];
    const params = [];
    let paramIndex = 1;
    
    if (status) {
      filters.push(`rs.status = $${paramIndex}`);
      params.push(status);
      paramIndex++;
    }
    
    if (type) {
      filters.push(`rs.return_type = $${paramIndex}`);
      params.push(type);
      paramIndex++;
    }
    
    // Get total count
    const countQuery = `
      SELECT COUNT(*) as total
      FROM src_return_shipments rs
      WHERE ${filters.join(' AND ')}
    `;
    const countResult = await pool.query(countQuery, params);
    const total = parseInt(countResult.rows[0].total);
    
    // Get returns
    params.push(limit, offset);
    const returnsQuery = `
      SELECT 
        rs.*,
        s.shipment_id as original_shipment_number,
        s.tracking_number as original_tracking_number,
        o.order_id,
        o.full_name as customer_name,
        o.mobile as customer_phone,
        cp.name as courier_name
      FROM src_return_shipments rs
      LEFT JOIN src_shipments s ON rs.original_shipment_id = s.id
      LEFT JOIN src_orders o ON s.order_id = o.id
      LEFT JOIN src_courier_partners cp ON rs.courier_partner_id = cp.id
      WHERE ${filters.join(' AND ')}
      ORDER BY rs.created_at DESC
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;
    
    const returnsResult = await pool.query(returnsQuery, params);
    
    res.json({
      success: true,
      data: {
        returns: returnsResult.rows,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    console.error('Get returns error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch returns',
      error: error.message,
    });
  }
};

// ─── Get Return Details ────────────────────────────────────────────────────────
const getReturnDetails = async (req, res) => {
  try {
    const { id } = req.params;
    
    const query = `
      SELECT 
        rs.*,
        s.shipment_id as original_shipment_number,
        s.tracking_number as original_tracking_number,
        o.order_id,
        o.full_name as customer_name,
        o.mobile as customer_phone,
        o.email as customer_email,
        o.address,
        o.city,
        o.state,
        o.pincode,
        cp.name as courier_name,
        u_requested.name as requested_by_name,
        u_approved.name as approved_by_name
      FROM src_return_shipments rs
      LEFT JOIN src_shipments s ON rs.original_shipment_id = s.id
      LEFT JOIN src_orders o ON s.order_id = o.id
      LEFT JOIN src_courier_partners cp ON rs.courier_partner_id = cp.id
      LEFT JOIN src_users u_requested ON rs.requested_by = u_requested.id
      LEFT JOIN src_users u_approved ON rs.approved_by = u_approved.id
      WHERE rs.id = $1
    `;
    
    const result = await pool.query(query, [id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Return not found',
      });
    }
    
    res.json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    console.error('Get return details error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch return details',
      error: error.message,
    });
  }
};

// ─── Create Return ─────────────────────────────────────────────────────────────
const createReturn = async (req, res) => {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    const {
      original_shipment_id,
      return_type = 'customer_return',
      return_reason,
      return_notes,
    } = req.body;
    
    // Get original shipment details
    const shipmentResult = await client.query(
      'SELECT * FROM src_shipments WHERE id = $1',
      [original_shipment_id]
    );
    
    if (shipmentResult.rows.length === 0) {
      throw new Error('Original shipment not found');
    }
    
    const shipment = shipmentResult.rows[0];
    
    // Generate return shipment ID
    const returnIdResult = await client.query(
      `SELECT 'RET' || TO_CHAR(NOW(), 'YYMMDD') || LPAD(NEXTVAL('return_shipment_id_seq')::TEXT, 6, '0') as return_id`
    );
    const return_shipment_id = returnIdResult.rows[0].return_id;
    
    // Create return shipment
    const insertQuery = `
      INSERT INTO src_return_shipments (
        return_shipment_id, original_shipment_id, order_id,
        return_type, return_reason, return_notes,
        status, requested_by, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
      RETURNING *
    `;
    
    const returnResult = await client.query(insertQuery, [
      return_shipment_id,
      original_shipment_id,
      shipment.order_id,
      return_type,
      return_reason,
      return_notes,
      'pending',
      req.user.id,
    ]);
    
    // Update original shipment
    await client.query(
      `UPDATE src_shipments
       SET status = 'return_initiated',
           updated_at = NOW()
       WHERE id = $1`,
      [original_shipment_id]
    );
    
    // Add tracking event
    await client.query(
      `INSERT INTO src_shipment_tracking_events (
        shipment_id, event_type, event_status, event_description,
        performed_by, event_timestamp, created_at
      ) VALUES ($1, $2, $3, $4, $5, NOW(), NOW())`,
      [
        original_shipment_id,
        'return_initiated',
        'return_initiated',
        `Return requested: ${return_reason}`,
        req.user.id,
      ]
    );
    
    await client.query('COMMIT');
    
    res.status(201).json({
      success: true,
      message: 'Return created successfully',
      data: returnResult.rows[0],
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Create return error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to create return',
    });
  } finally {
    client.release();
  }
};

// ─── Update Return Approval ────────────────────────────────────────────────────
const updateReturnApproval = async (req, res) => {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    const { id } = req.params;
    const { action, approval_notes } = req.body; // 'approve' or 'reject'
    
    if (!['approve', 'reject'].includes(action)) {
      throw new Error('Invalid action. Must be "approve" or "reject"');
    }
    
    const status = action === 'approve' ? 'approved' : 'rejected';
    
    const updateQuery = `
      UPDATE src_return_shipments
      SET 
        status = $1,
        approved_by = $2,
        approval_notes = $3,
        ${action === 'approve' ? 'approved_at = NOW(),' : 'rejected_at = NOW(),'}
        updated_at = NOW()
      WHERE id = $4
      RETURNING *
    `;
    
    const result = await client.query(updateQuery, [
      status,
      req.user.id,
      approval_notes,
      id,
    ]);
    
    if (result.rows.length === 0) {
      throw new Error('Return not found');
    }
    
    await client.query('COMMIT');
    
    res.json({
      success: true,
      message: `Return ${action}d successfully`,
      data: result.rows[0],
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Update return approval error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to update return approval',
    });
  } finally {
    client.release();
  }
};

// ─── Receive Return ────────────────────────────────────────────────────────────
const receiveReturn = async (req, res) => {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    const { id } = req.params;
    const { 
      received_condition,
      qc_notes,
      refund_amount,
      action_taken = 'refund_initiated'
    } = req.body;
    
    const updateQuery = `
      UPDATE src_return_shipments
      SET 
        status = 'received',
        received_at = NOW(),
        received_condition = $1,
        qc_notes = $2,
        refund_amount = $3,
        action_taken = $4,
        updated_at = NOW()
      WHERE id = $5
      RETURNING *
    `;
    
    const result = await client.query(updateQuery, [
      received_condition,
      qc_notes,
      refund_amount,
      action_taken,
      id,
    ]);
    
    if (result.rows.length === 0) {
      throw new Error('Return not found');
    }
    
    await client.query('COMMIT');
    
    res.json({
      success: true,
      message: 'Return received successfully',
      data: result.rows[0],
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Receive return error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to receive return',
    });
  } finally {
    client.release();
  }
};

// ─── Get RTOs ──────────────────────────────────────────────────────────────────
const getRTOs = async (req, res) => {
  try {
    const { page = 1, limit = 20, status } = req.query;
    const offset = (page - 1) * limit;
    
    const filters = ['1=1'];
    const params = [];
    let paramIndex = 1;
    
    if (status) {
      filters.push(`rto.status = $${paramIndex}`);
      params.push(status);
      paramIndex++;
    }
    
    // Get total count
    const countQuery = `
      SELECT COUNT(*) as total
      FROM src_rto_shipments rto
      WHERE ${filters.join(' AND ')}
    `;
    const countResult = await pool.query(countQuery, params);
    const total = parseInt(countResult.rows[0].total);
    
    // Get RTOs
    params.push(limit, offset);
    const rtoQuery = `
      SELECT 
        rto.*,
        s.shipment_id as original_shipment_number,
        s.tracking_number as original_tracking_number,
        o.order_id,
        o.full_name as customer_name,
        o.mobile as customer_phone,
        cp.name as courier_name
      FROM src_rto_shipments rto
      LEFT JOIN src_shipments s ON rto.original_shipment_id = s.id
      LEFT JOIN src_orders o ON s.order_id = o.id
      LEFT JOIN src_courier_partners cp ON s.courier_partner_id = cp.id
      WHERE ${filters.join(' AND ')}
      ORDER BY rto.created_at DESC
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;
    
    const rtoResult = await pool.query(rtoQuery, params);
    
    res.json({
      success: true,
      data: {
        rtos: rtoResult.rows,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    console.error('Get RTOs error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch RTOs',
      error: error.message,
    });
  }
};

// ─── Get Staff ─────────────────────────────────────────────────────────────────
const getStaff = async (req, res) => {
  try {
    const { role, warehouse_id } = req.query;
    
    const filters = ["u.role IN ('warehouse_manager', 'warehouse_staff', 'delivery_agent', 'packer', 'dispatcher')"];
    const params = [];
    let paramIndex = 1;
    
    if (role) {
      filters.push(`u.role = $${paramIndex}`);
      params.push(role);
      paramIndex++;
    }
    
    if (warehouse_id) {
      filters.push(`u.warehouse_id = $${paramIndex}`);
      params.push(warehouse_id);
      paramIndex++;
    }
    
    const query = `
      SELECT 
        u.id,
        u.name,
        u.email,
        u.phone,
        u.role,
        u.employee_code,
        u.warehouse_id,
        w.name as warehouse_name,
        u.is_banned,
        (SELECT COUNT(*) FROM src_shipments WHERE assigned_packer_id = u.id OR assigned_dispatcher_id = u.id) as assigned_shipments
      FROM src_users u
      LEFT JOIN src_warehouses w ON u.warehouse_id = w.id
      WHERE ${filters.join(' AND ')}
      ORDER BY u.name ASC
    `;
    
    const result = await pool.query(query, params);
    
    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error('Get staff error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch staff',
      error: error.message,
    });
  }
};

// ─── Create Staff ──────────────────────────────────────────────────────────────
const createStaff = async (req, res) => {
  try {
    const {
      name,
      email,
      phone,
      role,
      warehouse_id,
      employee_code,
    } = req.body;
    
    // Check if email already exists
    const existingUser = await pool.query(
      'SELECT id FROM src_users WHERE email = $1',
      [email]
    );
    
    if (existingUser.rows.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'User with this email already exists',
      });
    }
    
    const insertQuery = `
      INSERT INTO src_users (
        name, email, phone, role, warehouse_id, employee_code, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, NOW())
      RETURNING id, name, email, phone, role, warehouse_id, employee_code
    `;
    
    const result = await pool.query(insertQuery, [
      name, email, phone, role, warehouse_id, employee_code
    ]);
    
    res.status(201).json({
      success: true,
      message: 'Staff created successfully',
      data: result.rows[0],
    });
  } catch (error) {
    console.error('Create staff error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create staff',
      error: error.message,
    });
  }
};

// ─── Update Staff ──────────────────────────────────────────────────────────────
const updateStaff = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;
    
    const allowedFields = ['name', 'phone', 'role', 'warehouse_id', 'employee_code', 'is_banned'];
    
    const setClause = [];
    const values = [];
    let paramIndex = 1;
    
    for (const [key, value] of Object.entries(updates)) {
      if (allowedFields.includes(key)) {
        setClause.push(`${key} = $${paramIndex}`);
        values.push(value);
        paramIndex++;
      }
    }
    
    if (setClause.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid fields to update',
      });
    }
    
    values.push(id);
    
    const updateQuery = `
      UPDATE src_users
      SET ${setClause.join(', ')}
      WHERE id = $${paramIndex}
      RETURNING id, name, email, phone, role, warehouse_id, employee_code, is_banned
    `;
    
    const result = await pool.query(updateQuery, values);
    
    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Staff not found',
      });
    }
    
    res.json({
      success: true,
      message: 'Staff updated successfully',
      data: result.rows[0],
    });
  } catch (error) {
    console.error('Update staff error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update staff',
      error: error.message,
    });
  }
};

module.exports = {
  getReturns,
  getReturnDetails,
  createReturn,
  updateReturnApproval,
  receiveReturn,
  getRTOs,
  getStaff,
  createStaff,
  updateStaff,
};
