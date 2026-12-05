// ═══════════════════════════════════════════════════════════════════════════════
// WAREHOUSE PORTAL CONTROLLER
// ═══════════════════════════════════════════════════════════════════════════════

const { pool } = require('../config/db');
const {
  sendShipmentPacked,
  sendShipmentDispatched,
} = require('../services/shipmentMailService');

// helper: get customer email for a shipment
async function getCustomerEmail(client, shipmentId) {
  const r = await client.query(`
    SELECT o.email, o.full_name, s.*,
      cp.name AS courier_name
    FROM src_shipments s
    LEFT JOIN src_orders o ON s.order_id = o.id
    LEFT JOIN src_courier_partners cp ON s.courier_partner_id = cp.id
    WHERE s.id = $1
  `, [shipmentId]);
  return r.rows[0] || null;
}

const getWarehouses = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT w.*,
        (SELECT COUNT(*) FROM src_shipments WHERE warehouse_id = w.id AND is_archived = FALSE)::int AS total_shipments,
        (SELECT COUNT(*) FROM src_shipments WHERE warehouse_id = w.id AND status = 'ready_to_ship' AND is_archived = FALSE)::int AS ready_to_ship
      FROM src_warehouses w WHERE w.is_active = TRUE ORDER BY w.name ASC
    `);
    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error('Get warehouses error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch warehouses', error: error.message });
  }
};

const getWarehouseDashboard = async (req, res) => {
  try {
    const { warehouse_id } = req.query;
    const wFilter = warehouse_id ? 'AND warehouse_id = $1' : '';
    const wParams = warehouse_id ? [warehouse_id] : [];

    const stats = await pool.query(`
      SELECT
        COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_picking,
        COUNT(*) FILTER (WHERE status = 'processing')::int AS packing_in_progress,
        COUNT(*) FILTER (WHERE status = 'ready_to_ship')::int AS ready_for_dispatch,
        COUNT(*) FILTER (WHERE DATE(shipped_at) = CURRENT_DATE)::int AS dispatched
      FROM src_shipments WHERE is_archived = FALSE ${wFilter}
    `, wParams);

    const pendingRows = await pool.query(`
      SELECT s.*, o.full_name AS customer_name, o.city,
        (SELECT COUNT(*) FROM src_order_items WHERE order_id = o.id)::int AS item_count
      FROM src_shipments s
      LEFT JOIN src_orders o ON s.order_id = o.id
      WHERE s.is_archived = FALSE AND s.status IN ('pending','processing') ${wFilter}
      ORDER BY s.created_at ASC LIMIT 50
    `, wParams);

    const readyRows = await pool.query(`
      SELECT s.*, o.full_name AS customer_name, o.city, cp.name AS courier_name
      FROM src_shipments s
      LEFT JOIN src_orders o ON s.order_id = o.id
      LEFT JOIN src_courier_partners cp ON s.courier_partner_id = cp.id
      WHERE s.is_archived = FALSE AND s.status = 'ready_to_ship' ${wFilter}
      ORDER BY s.created_at ASC LIMIT 50
    `, wParams);

    res.json({
      success: true,
      data: {
        queues: stats.rows[0],
        pending: pendingRows.rows,
        ready_for_dispatch: readyRows.rows,
      },
    });
  } catch (error) {
    console.error('Warehouse dashboard error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch warehouse dashboard', error: error.message });
  }
};

const startPacking = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { shipment_id } = req.body;

    const result = await client.query(`
      UPDATE src_shipments SET status = 'processing', assigned_packer_id = $1, updated_at = NOW()
      WHERE id = $2 AND status = 'pending' RETURNING *
    `, [req.user.id, shipment_id]);

    if (!result.rows.length) throw new Error('Shipment not found or already in process');

    await client.query(`
      INSERT INTO src_packing_records (shipment_id, packer_id, packer_name, status, packing_started_at, created_at)
      VALUES ($1,$2,$3,'in_progress',NOW(),NOW())
    `, [shipment_id, req.user.id, req.user.name]);

    await client.query(`
      INSERT INTO src_shipment_tracking_events (shipment_id, event_type, event_status, event_description, location, performed_by, event_timestamp, created_at)
      VALUES ($1,'status_update','processing','Packing started','Warehouse',$2,NOW(),NOW())
    `, [shipment_id, req.user.id]);

    await client.query('COMMIT');
    res.json({ success: true, message: 'Packing started', data: result.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Start packing error:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to start packing' });
  } finally {
    client.release();
  }
};

const completePacking = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { id } = req.params;
    const { actual_weight, length, width, height, package_count = 1, quality_check_passed = true,
      quality_check_notes, box_type, packing_notes } = req.body;

    const vol = length && width && height ? (length * width * height) / 5000 : null;

    const result = await client.query(`
      UPDATE src_shipments SET status = 'ready_to_ship',
        weight = COALESCE($1, weight), length = COALESCE($2, length),
        width = COALESCE($3, width), height = COALESCE($4, height),
        volumetric_weight = $5, number_of_packages = $6,
        packed_at = NOW(), updated_at = NOW()
      WHERE id = $7 RETURNING *
    `, [actual_weight, length, width, height, vol, package_count, id]);

    if (!result.rows.length) throw new Error('Shipment not found');

    await client.query(`
      UPDATE src_packing_records SET status = 'completed', packing_completed_at = NOW(),
        actual_weight = $1, package_count = $2, packing_notes = $3, updated_at = NOW()
      WHERE shipment_id = $4
    `, [actual_weight, package_count, packing_notes, id]);

    await client.query(`
      INSERT INTO src_shipment_tracking_events (shipment_id, event_type, event_status, event_description, location, performed_by, event_timestamp, created_at)
      VALUES ($1,'status_update','ready_to_ship','Packing completed','Warehouse',$2,NOW(),NOW())
    `, [id, req.user.id]);

    await client.query('COMMIT');

    // Send packing email
    const customer = await getCustomerEmail(client, parseInt(id));
    if (customer?.email) {
      sendShipmentPacked(customer.email, customer.full_name, customer).catch(() => {});
    }

    res.json({ success: true, message: 'Packing completed', data: result.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Complete packing error:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to complete packing' });
  } finally {
    client.release();
  }
};

const getManifests = async (req, res) => {
  try {
    const { warehouse_id, status, limit = 50 } = req.query;
    const filters = ['1=1'];
    const params = [];
    let p = 1;
    if (warehouse_id) { filters.push(`dm.warehouse_id = $${p++}`); params.push(warehouse_id); }
    if (status) { filters.push(`dm.status = $${p++}`); params.push(status); }
    params.push(limit);

    const result = await pool.query(`
      SELECT dm.*, w.name AS warehouse_name, cp.name AS courier_name, u.name AS created_by_name
      FROM src_dispatch_manifests dm
      LEFT JOIN src_warehouses w ON dm.warehouse_id = w.id
      LEFT JOIN src_courier_partners cp ON dm.courier_partner_id = cp.id
      LEFT JOIN src_users u ON dm.created_by = u.id
      WHERE ${filters.join(' AND ')}
      ORDER BY dm.created_at DESC LIMIT $${p}
    `, params);

    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error('Get manifests error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch manifests', error: error.message });
  }
};

const createManifest = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { warehouse_id, courier_partner_id, shipment_ids, pickup_date, pickup_time_slot, dispatch_notes } = req.body;

    // Generate manifest ID
    const seqResult = await client.query(`SELECT 'MAN' || TO_CHAR(NOW(),'YYMMDD') || LPAD(NEXTVAL('manifest_id_seq')::TEXT,5,'0') AS manifest_id`);
    const manifest_id = seqResult.rows[0].manifest_id;

    const totals = await client.query(`
      SELECT COUNT(*)::int AS total_shipments, SUM(package_count)::int AS total_packages,
        SUM(weight) AS total_weight,
        SUM(CASE WHEN payment_method='cod' THEN cod_amount ELSE 0 END) AS total_cod_amount
      FROM src_shipments WHERE id = ANY($1::int[])
    `, [shipment_ids]);

    const t = totals.rows[0];
    const manifestResult = await client.query(`
      INSERT INTO src_dispatch_manifests (manifest_id, warehouse_id, courier_partner_id, manifest_date,
        pickup_date, total_shipments, total_packages, total_weight, total_cod_amount, status, created_by, created_at)
      VALUES ($1,$2,$3,CURRENT_DATE,$4,$5,$6,$7,$8,'ready',$9,NOW()) RETURNING *
    `, [manifest_id, warehouse_id, courier_partner_id, pickup_date, t.total_shipments, t.total_packages, t.total_weight, t.total_cod_amount, req.user.id]);

    const newManifest = manifestResult.rows[0];

    await client.query(`
      UPDATE src_shipments SET status = 'manifest_created', manifest_id = $1, updated_at = NOW()
      WHERE id = ANY($2::int[])
    `, [newManifest.id, shipment_ids]);

    await client.query('COMMIT');
    res.status(201).json({ success: true, message: 'Manifest created', data: newManifest });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Create manifest error:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to create manifest' });
  } finally {
    client.release();
  }
};

const confirmPickup = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { id } = req.params;
    const { pickup_person_name } = req.body;

    const result = await client.query(`
      UPDATE src_dispatch_manifests SET status = 'picked_up', pickup_scheduled_at = NOW(), updated_at = NOW()
      WHERE id = $1 RETURNING *
    `, [id]);

    if (!result.rows.length) throw new Error('Manifest not found');

    await client.query(`
      UPDATE src_shipments SET status = 'picked_up', shipped_at = NOW(), picked_up_at = NOW(), updated_at = NOW()
      WHERE manifest_id = $1
    `, [id]);

    await client.query(`
      INSERT INTO src_shipment_tracking_events (shipment_id, event_type, event_status, event_description, location, performed_by, event_timestamp, created_at)
      SELECT s.id,'status_update','picked_up',$1,'Warehouse',$2,NOW(),NOW()
      FROM src_shipments s WHERE s.manifest_id = $3
    `, [`Picked up by ${pickup_person_name || 'courier'}`, req.user.id, id]);

    await client.query('COMMIT');

    // Send dispatch email to all customers in this manifest
    const shipments = await pool.query(`
      SELECT s.*, o.email, o.full_name, cp.name AS courier_name
      FROM src_shipments s
      LEFT JOIN src_orders o ON s.order_id = o.id
      LEFT JOIN src_courier_partners cp ON s.courier_partner_id = cp.id
      WHERE s.manifest_id = $1
    `, [id]);

    for (const s of shipments.rows) {
      if (s.email) {
        sendShipmentDispatched(s.email, s.full_name, s).catch(() => {});
      }
    }

    res.json({ success: true, message: 'Pickup confirmed', data: result.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Confirm pickup error:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to confirm pickup' });
  } finally {
    client.release();
  }
};

module.exports = { getWarehouses, getWarehouseDashboard, startPacking, completePacking, getManifests, createManifest, confirmPickup };
