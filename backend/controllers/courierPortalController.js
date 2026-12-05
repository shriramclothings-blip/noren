// ═══════════════════════════════════════════════════════════════════════════════
// COURIER PORTAL CONTROLLER - Courier Management & Booking APIs
// ═══════════════════════════════════════════════════════════════════════════════

const { pool } = require('../config/db');

// ─── Get All Couriers ──────────────────────────────────────────────────────────
const getCouriers = async (req, res) => {
  try {
    const { active_only = 'false' } = req.query;
    
    let query = `
      SELECT 
        cp.*,
        (SELECT COUNT(*) FROM src_shipments WHERE courier_partner_id = cp.id AND is_archived = FALSE) as total_shipments,
        (SELECT COUNT(*) FROM src_shipments WHERE courier_partner_id = cp.id AND status = 'delivered' AND is_archived = FALSE) as delivered_shipments
      FROM src_courier_partners cp
    `;
    
    if (active_only === 'true') {
      query += ' WHERE cp.is_active = TRUE';
    }
    
    query += ' ORDER BY cp.name ASC';
    
    const result = await pool.query(query);
    
    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error('Get couriers error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch couriers',
      error: error.message,
    });
  }
};

// ─── Get Courier Details ───────────────────────────────────────────────────────
const getCourierDetails = async (req, res) => {
  try {
    const { id } = req.params;
    
    const courierQuery = `
      SELECT cp.*
      FROM src_courier_partners cp
      WHERE cp.id = $1
    `;
    
    const courierResult = await pool.query(courierQuery, [id]);
    
    if (courierResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Courier not found',
      });
    }
    
    // Get service configs
    const servicesQuery = `
      SELECT * FROM src_courier_service_configs
      WHERE courier_partner_id = $1
      ORDER BY service_name ASC
    `;
    const servicesResult = await pool.query(servicesQuery, [id]);
    
    // Get performance stats
    const statsQuery = `
      SELECT
        COUNT(*) as total_shipments,
        COUNT(*) FILTER (WHERE status = 'delivered') as delivered,
        COUNT(*) FILTER (WHERE status = 'delivery_failed') as failed,
        COUNT(*) FILTER (WHERE status IN ('rto_initiated', 'rto_in_transit', 'rto_delivered')) as rto,
        AVG(CASE WHEN delivered_at IS NOT NULL AND shipped_at IS NOT NULL 
            THEN EXTRACT(EPOCH FROM (delivered_at - shipped_at))/86400 
            ELSE NULL END) as avg_delivery_days
      FROM src_shipments
      WHERE courier_partner_id = $1 AND is_archived = FALSE
    `;
    const statsResult = await pool.query(statsQuery, [id]);
    
    const courier = courierResult.rows[0];
    courier.services = servicesResult.rows;
    courier.performance = statsResult.rows[0];
    
    res.json({
      success: true,
      data: courier,
    });
  } catch (error) {
    console.error('Get courier details error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch courier details',
      error: error.message,
    });
  }
};

// ─── Create Courier ────────────────────────────────────────────────────────────
const createCourier = async (req, res) => {
  try {
    const {
      name,
      slug,
      display_name,
      courier_code,
      integration_type = 'manual',
      is_active = true,
      is_cod_available = true,
      is_prepaid_available = true,
      is_international = false,
      support_email,
      support_phone,
    } = req.body;
    
    // Check if slug already exists
    const existingCourier = await pool.query(
      'SELECT id FROM src_courier_partners WHERE slug = $1',
      [slug]
    );
    
    if (existingCourier.rows.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Courier with this slug already exists',
      });
    }
    
    const insertQuery = `
      INSERT INTO src_courier_partners (
        name, slug, display_name, courier_code, integration_type,
        is_active, is_cod_available, is_prepaid_available, is_international,
        support_email, support_phone, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())
      RETURNING *
    `;
    
    const result = await pool.query(insertQuery, [
      name, slug, display_name, courier_code, integration_type,
      is_active, is_cod_available, is_prepaid_available, is_international,
      support_email, support_phone
    ]);
    
    res.status(201).json({
      success: true,
      message: 'Courier created successfully',
      data: result.rows[0],
    });
  } catch (error) {
    console.error('Create courier error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create courier',
      error: error.message,
    });
  }
};

// ─── Update Courier ────────────────────────────────────────────────────────────
const updateCourier = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;
    
    // Build update query dynamically
    const allowedFields = [
      'display_name', 'is_active', 'is_cod_available', 'is_prepaid_available',
      'is_international', 'support_email', 'support_phone', 'logo_url',
      'base_rate', 'rate_per_kg', 'cod_charges_percent', 'cod_charges_flat'
    ];
    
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
    
    setClause.push(`updated_at = NOW()`);
    values.push(id);
    
    const updateQuery = `
      UPDATE src_courier_partners
      SET ${setClause.join(', ')}
      WHERE id = $${paramIndex}
      RETURNING *
    `;
    
    const result = await pool.query(updateQuery, values);
    
    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Courier not found',
      });
    }
    
    res.json({
      success: true,
      message: 'Courier updated successfully',
      data: result.rows[0],
    });
  } catch (error) {
    console.error('Update courier error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update courier',
      error: error.message,
    });
  }
};

// ─── Manual Booking ────────────────────────────────────────────────────────────
const manualBooking = async (req, res) => {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    const { shipment_id, tracking_number, awb_number } = req.body;
    
    // Update shipment
    const updateQuery = `
      UPDATE src_shipments
      SET 
        tracking_number = $1,
        awb_number = $2,
        status = 'manifest_created',
        updated_at = NOW()
      WHERE id = $3
      RETURNING *
    `;
    
    const result = await client.query(updateQuery, [
      tracking_number,
      awb_number,
      shipment_id
    ]);
    
    if (result.rows.length === 0) {
      throw new Error('Shipment not found');
    }
    
    // Add tracking event
    await client.query(
      `INSERT INTO src_shipment_tracking_events (
        shipment_id, event_type, event_status, event_description,
        location, event_timestamp, created_at
      ) VALUES ($1, $2, $3, $4, $5, NOW(), NOW())`,
      [
        shipment_id,
        'status_update',
        'manifest_created',
        'Manual booking completed',
        'Warehouse',
      ]
    );
    
    // Add audit log
    await client.query(
      `INSERT INTO src_shipment_audit_logs (
        shipment_id, action_type, action_category, performed_by,
        performed_by_role, performed_by_name, change_summary, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
      [
        shipment_id,
        'manual_booking',
        'courier',
        req.user.id,
        req.user.role,
        req.user.name,
        `Manual booking: AWB ${awb_number}`,
      ]
    );
    
    await client.query('COMMIT');
    
    res.json({
      success: true,
      message: 'Manual booking completed successfully',
      data: result.rows[0],
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Manual booking error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to complete manual booking',
    });
  } finally {
    client.release();
  }
};

// ─── Update Shipment Status ────────────────────────────────────────────────────
const updateShipmentStatus = async (req, res) => {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    const { id } = req.params;
    const { status, remarks, location } = req.body;
    
    // Update shipment
    const updateQuery = `
      UPDATE src_shipments
      SET 
        status = $1,
        updated_at = NOW(),
        ${status === 'delivered' ? 'delivered_at = NOW(),' : ''}
        ${status === 'picked_up' ? 'shipped_at = NOW(),' : ''}
        remarks = COALESCE($2, remarks)
      WHERE id = $3
      RETURNING *
    `;
    
    const result = await client.query(updateQuery, [status, remarks, id]);
    
    if (result.rows.length === 0) {
      throw new Error('Shipment not found');
    }
    
    // Add tracking event
    await client.query(
      `INSERT INTO src_shipment_tracking_events (
        shipment_id, event_type, event_status, event_description,
        location, event_timestamp, created_at
      ) VALUES ($1, $2, $3, $4, $5, NOW(), NOW())`,
      [
        id,
        'status_update',
        status,
        remarks || `Status updated to ${status}`,
        location || 'Unknown',
      ]
    );
    
    // Add audit log
    await client.query(
      `INSERT INTO src_shipment_audit_logs (
        shipment_id, action_type, action_category, performed_by,
        performed_by_role, performed_by_name, change_summary, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
      [
        id,
        'status_update',
        'shipment',
        req.user.id,
        req.user.role,
        req.user.name,
        `Status changed to ${status}`,
      ]
    );
    
    await client.query('COMMIT');
    
    res.json({
      success: true,
      message: 'Shipment status updated successfully',
      data: result.rows[0],
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Update shipment status error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to update shipment status',
    });
  } finally {
    client.release();
  }
};

// ─── Cancel Shipment ───────────────────────────────────────────────────────────
const cancelShipment = async (req, res) => {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    const { id } = req.params;
    const { cancellation_reason } = req.body;
    
    // Update shipment
    const updateQuery = `
      UPDATE src_shipments
      SET 
        status = 'cancelled',
        cancellation_reason = $1,
        cancelled_at = NOW(),
        updated_at = NOW()
      WHERE id = $2 AND status NOT IN ('delivered', 'cancelled')
      RETURNING *
    `;
    
    const result = await client.query(updateQuery, [cancellation_reason, id]);
    
    if (result.rows.length === 0) {
      throw new Error('Shipment not found or cannot be cancelled');
    }
    
    // Add tracking event
    await client.query(
      `INSERT INTO src_shipment_tracking_events (
        shipment_id, event_type, event_status, event_description,
        event_timestamp, created_at
      ) VALUES ($1, $2, $3, $4, NOW(), NOW())`,
      [
        id,
        'status_update',
        'cancelled',
        `Cancelled: ${cancellation_reason}`,
      ]
    );
    
    // Add audit log
    await client.query(
      `INSERT INTO src_shipment_audit_logs (
        shipment_id, action_type, action_category, performed_by,
        performed_by_role, performed_by_name, change_summary, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
      [
        id,
        'cancelled',
        'shipment',
        req.user.id,
        req.user.role,
        req.user.name,
        `Shipment cancelled: ${cancellation_reason}`,
      ]
    );
    
    await client.query('COMMIT');
    
    res.json({
      success: true,
      message: 'Shipment cancelled successfully',
      data: result.rows[0],
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Cancel shipment error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to cancel shipment',
    });
  } finally {
    client.release();
  }
};

module.exports = {
  getCouriers,
  getCourierDetails,
  createCourier,
  updateCourier,
  manualBooking,
  updateShipmentStatus,
  cancelShipment,
};
