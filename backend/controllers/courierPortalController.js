// ═══════════════════════════════════════════════════════════════════════════════
// COURIER PORTAL CONTROLLER
// ═══════════════════════════════════════════════════════════════════════════════

const { pool } = require('../config/db');
const {
  sendOutForDelivery,
  sendShipmentDelivered,
  sendDeliveryFailed,
  sendRTOInitiated,
  sendShipmentCancelled,
} = require('../services/shipmentMailService');

const getCouriers = async (req, res) => {
  try {
    const { active_only } = req.query;
    let query = `
      SELECT cp.*,
        (SELECT COUNT(*) FROM src_shipments WHERE courier_partner_id = cp.id AND is_archived = FALSE)::int AS total_shipments,
        (SELECT COUNT(*) FROM src_shipments WHERE courier_partner_id = cp.id AND status = 'delivered' AND is_archived = FALSE)::int AS delivered_shipments
      FROM src_courier_partners cp
      ${active_only === 'true' || active_only === 'active' ? "WHERE cp.is_active = TRUE" : ""}
      ORDER BY cp.name ASC
    `;
    const result = await pool.query(query);
    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error('Get couriers error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch couriers', error: error.message });
  }
};

const getCourierDetails = async (req, res) => {
  try {
    const { id } = req.params;
    const courierResult = await pool.query('SELECT * FROM src_courier_partners WHERE id = $1', [id]);
    if (courierResult.rows.length === 0) return res.status(404).json({ success: false, message: 'Courier not found' });

    const servicesResult = await pool.query('SELECT * FROM src_courier_service_configs WHERE courier_partner_id = $1', [id]);
    const statsResult = await pool.query(`
      SELECT COUNT(*) as total_shipments,
        COUNT(*) FILTER (WHERE status = 'delivered') as delivered,
        COUNT(*) FILTER (WHERE status = 'delivery_failed') as failed,
        COUNT(*) FILTER (WHERE status IN ('rto_initiated','rto_in_transit','rto_delivered')) as rto,
        AVG(CASE WHEN delivered_at IS NOT NULL AND shipped_at IS NOT NULL
            THEN EXTRACT(EPOCH FROM (delivered_at - shipped_at))/86400 ELSE NULL END) as avg_delivery_days
      FROM src_shipments WHERE courier_partner_id = $1 AND is_archived = FALSE
    `, [id]);

    const courier = courierResult.rows[0];
    courier.services = servicesResult.rows;
    courier.performance = statsResult.rows[0];
    res.json({ success: true, data: courier });
  } catch (error) {
    console.error('Get courier details error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch courier details', error: error.message });
  }
};

const createCourier = async (req, res) => {
  try {
    const { name, display_name, courier_code, integration_type = 'manual', is_active = true,
      is_cod_available = true, is_prepaid_available = true, support_email, support_phone } = req.body;

    // auto-generate slug from name
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

    const existing = await pool.query('SELECT id FROM src_courier_partners WHERE slug = $1', [slug]);
    if (existing.rows.length > 0) return res.status(400).json({ success: false, message: 'Courier with this name already exists' });

    const result = await pool.query(`
      INSERT INTO src_courier_partners (name, slug, display_name, courier_code, integration_type,
        is_active, is_cod_available, is_prepaid_available, support_email, support_phone, created_at, updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW(),NOW()) RETURNING *
    `, [name, slug, display_name || name, courier_code, integration_type,
       is_active, is_cod_available, is_prepaid_available, support_email, support_phone]);

    res.status(201).json({ success: true, message: 'Courier created', data: result.rows[0] });
  } catch (error) {
    console.error('Create courier error:', error);
    res.status(500).json({ success: false, message: 'Failed to create courier', error: error.message });
  }
};

const updateCourier = async (req, res) => {
  try {
    const { id } = req.params;
    const allowed = ['display_name','is_active','is_cod_available','is_prepaid_available',
      'is_international','support_email','support_phone','logo_url','contact_person',
      'base_rate','rate_per_kg','cod_charges_percent','cod_charges_flat','avg_delivery_days'];

    const sets = [], values = [];
    let p = 1;
    for (const [k, v] of Object.entries(req.body)) {
      if (allowed.includes(k)) { sets.push(`${k} = $${p++}`); values.push(v); }
    }
    if (!sets.length) return res.status(400).json({ success: false, message: 'No valid fields' });
    sets.push(`updated_at = NOW()`);
    values.push(id);

    const result = await pool.query(
      `UPDATE src_courier_partners SET ${sets.join(',')} WHERE id = $${p} RETURNING *`, values
    );
    if (!result.rows.length) return res.status(404).json({ success: false, message: 'Courier not found' });
    res.json({ success: true, message: 'Courier updated', data: result.rows[0] });
  } catch (error) {
    console.error('Update courier error:', error);
    res.status(500).json({ success: false, message: 'Failed to update courier', error: error.message });
  }
};

const manualBooking = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { shipment_id, courier_partner_id, courier_service, tracking_number,
      weight, length, width, height, shipping_charges, estimated_delivery_date, number_of_packages } = req.body;

    const result = await client.query(`
      UPDATE src_shipments SET
        courier_partner_id = $1, courier_service = $2, tracking_number = $3,
        weight = COALESCE($4, weight), length = COALESCE($5, length),
        width = COALESCE($6, width), height = COALESCE($7, height),
        shipping_charges = $8, estimated_delivery_date = $9,
        number_of_packages = COALESCE($10, 1),
        status = 'processing', updated_at = NOW()
      WHERE id = $11 RETURNING *
    `, [courier_partner_id, courier_service, tracking_number, weight, length, width, height,
        shipping_charges, estimated_delivery_date, number_of_packages, shipment_id]);

    if (!result.rows.length) throw new Error('Shipment not found');

    await client.query(`
      INSERT INTO src_shipment_tracking_events (shipment_id, event_type, event_status, event_description, event_timestamp, created_at)
      VALUES ($1,'status_update','processing','Manual booking completed',NOW(),NOW())
    `, [shipment_id]);

    await client.query(`
      INSERT INTO src_shipment_audit_logs (shipment_id, action_type, action_category, performed_by, performed_by_role, performed_by_name, change_summary, created_at)
      VALUES ($1,'manual_booking','courier',$2,$3,$4,$5,NOW())
    `, [shipment_id, req.user.id, req.user.role, req.user.name, `Manual booking: AWB ${tracking_number}`]);

    await client.query('COMMIT');
    res.json({ success: true, message: 'Manual booking completed', data: result.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Manual booking error:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to complete booking' });
  } finally {
    client.release();
  }
};

const updateShipmentStatus = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { id } = req.params;
    const { status, description, location, city, state, pincode } = req.body;

    const deliveredClause = status === 'delivered' ? ', delivered_at = NOW()' : '';
    const shippedClause = status === 'picked_up' ? ', shipped_at = NOW()' : '';

    const result = await client.query(`
      UPDATE src_shipments SET status = $1, updated_at = NOW() ${deliveredClause} ${shippedClause}
      WHERE id = $2 RETURNING *
    `, [status, id]);

    if (!result.rows.length) throw new Error('Shipment not found');

    await client.query(`
      INSERT INTO src_shipment_tracking_events
        (shipment_id, event_type, event_status, event_description, location, city, state, pincode, event_timestamp, created_at)
      VALUES ($1,'status_update',$2,$3,$4,$5,$6,$7,NOW(),NOW())
    `, [id, status, description || `Status updated to ${status}`, location || null, city || null, state || null, pincode || null]);

    await client.query(`
      INSERT INTO src_shipment_audit_logs (shipment_id, action_type, action_category, performed_by, performed_by_role, performed_by_name, change_summary, created_at)
      VALUES ($1,'status_update','shipment',$2,$3,$4,$5,NOW())
    `, [id, req.user.id, req.user.role, req.user.name, `Status → ${status}`]);

    await client.query('COMMIT');

    // Send status-specific emails
    try {
      const r = await pool.query(`
        SELECT s.*, o.email, o.full_name, cp.name AS courier_name
        FROM src_shipments s
        LEFT JOIN src_orders o ON s.order_id = o.id
        LEFT JOIN src_courier_partners cp ON s.courier_partner_id = cp.id
        WHERE s.id = $1
      `, [id]);
      const data = r.rows[0];
      if (data?.email) {
        if (status === 'out_for_delivery')  sendOutForDelivery(data.email, data.full_name, data).catch(() => {});
        if (status === 'delivered')         sendShipmentDelivered(data.email, data.full_name, data).catch(() => {});
        if (status === 'delivery_failed')   sendDeliveryFailed(data.email, data.full_name, data).catch(() => {});
        if (status === 'rto_initiated')     sendRTOInitiated(data.email, data.full_name, data).catch(() => {});
      }
    } catch {}

    res.json({ success: true, message: 'Status updated', data: result.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Update status error:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to update status' });
  } finally {
    client.release();
  }
};

const cancelShipment = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { id } = req.params;
    const { reason } = req.body;

    const result = await client.query(`
      UPDATE src_shipments SET status = 'cancelled', cancellation_reason = $1, cancelled_at = NOW(), updated_at = NOW()
      WHERE id = $2 AND status NOT IN ('delivered','cancelled') RETURNING *
    `, [reason, id]);

    if (!result.rows.length) throw new Error('Shipment not found or cannot be cancelled');

    await client.query(`
      INSERT INTO src_shipment_tracking_events (shipment_id, event_type, event_status, event_description, event_timestamp, created_at)
      VALUES ($1,'status_update','cancelled',$2,NOW(),NOW())
    `, [id, `Cancelled: ${reason}`]);

    await client.query(`
      INSERT INTO src_shipment_audit_logs (shipment_id, action_type, action_category, performed_by, performed_by_role, performed_by_name, change_summary, created_at)
      VALUES ($1,'cancelled','shipment',$2,$3,$4,$5,NOW())
    `, [id, req.user.id, req.user.role, req.user.name, `Cancelled: ${reason}`]);

    await client.query('COMMIT');

    // Send cancellation email
    try {
      const r = await pool.query(`
        SELECT s.*, o.email, o.full_name, cp.name AS courier_name
        FROM src_shipments s LEFT JOIN src_orders o ON s.order_id = o.id
        LEFT JOIN src_courier_partners cp ON s.courier_partner_id = cp.id
        WHERE s.id = $1
      `, [id]);
      const d = r.rows[0];
      if (d?.email) sendShipmentCancelled(d.email, d.full_name, d, reason).catch(() => {});
    } catch {}

    res.json({ success: true, message: 'Shipment cancelled', data: result.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Cancel shipment error:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to cancel shipment' });
  } finally {
    client.release();
  }
};

module.exports = { getCouriers, getCourierDetails, createCourier, updateCourier, manualBooking, updateShipmentStatus, cancelShipment };
