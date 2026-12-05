// ═══════════════════════════════════════════════════════════════════════════════
// WAREHOUSE PORTAL CONTROLLER - Warehouse Operations & Dispatch APIs
// ═══════════════════════════════════════════════════════════════════════════════

const { pool } = require('../config/db');

// ─── Get Warehouses ────────────────────────────────────────────────────────────
const getWarehouses = async (req, res) => {
  try {
    const query = `
      SELECT 
        w.*,
        (SELECT COUNT(*) FROM src_shipments WHERE warehouse_id = w.id AND is_archived = FALSE) as total_shipments,
        (SELECT COUNT(*) FROM src_shipments WHERE warehouse_id = w.id AND status = 'ready_to_ship' AND is_archived = FALSE) as ready_to_ship
      FROM src_warehouses w
      WHERE w.is_active = TRUE
      ORDER BY w.name ASC
    `;
    
    const result = await pool.query(query);
    
    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error('Get warehouses error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch warehouses',
      error: error.message,
    });
  }
};

// ─── Get Warehouse Dashboard ───────────────────────────────────────────────────
const getWarehouseDashboard = async (req, res) => {
  try {
    const { warehouse_id } = req.query;
    
    // Get shipments pending packing
    const pendingPackingQuery = `
      SELECT COUNT(*) as count
      FROM src_shipments
      WHERE warehouse_id = $1 
        AND status = 'pending'
        AND is_archived = FALSE
    `;
    const pendingPacking = await pool.query(pendingPackingQuery, [warehouse_id]);
    
    // Get shipments in packing
    const inPackingQuery = `
      SELECT COUNT(*) as count
      FROM src_shipments
      WHERE warehouse_id = $1 
        AND status = 'processing'
        AND is_archived = FALSE
    `;
    const inPacking = await pool.query(inPackingQuery, [warehouse_id]);
    
    // Get ready to ship
    const readyToShipQuery = `
      SELECT COUNT(*) as count
      FROM src_shipments
      WHERE warehouse_id = $1 
        AND status = 'ready_to_ship'
        AND is_archived = FALSE
    `;
    const readyToShip = await pool.query(readyToShipQuery, [warehouse_id]);
    
    // Get today's dispatches
    const todayDispatchQuery = `
      SELECT COUNT(*) as count
      FROM src_shipments
      WHERE warehouse_id = $1 
        AND DATE(shipped_at) = CURRENT_DATE
        AND is_archived = FALSE
    `;
    const todayDispatch = await pool.query(todayDispatchQuery, [warehouse_id]);
    
    // Get active tasks
    const activeTasksQuery = `
      SELECT *
      FROM src_warehouse_tasks
      WHERE warehouse_id = $1 
        AND status IN ('pending', 'in_progress')
      ORDER BY priority DESC, created_at ASC
      LIMIT 10
    `;
    const activeTasks = await pool.query(activeTasksQuery, [warehouse_id]);
    
    res.json({
      success: true,
      data: {
        pending_packing: parseInt(pendingPacking.rows[0].count),
        in_packing: parseInt(inPacking.rows[0].count),
        ready_to_ship: parseInt(readyToShip.rows[0].count),
        today_dispatch: parseInt(todayDispatch.rows[0].count),
        active_tasks: activeTasks.rows,
      },
    });
  } catch (error) {
    console.error('Get warehouse dashboard error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch warehouse dashboard',
      error: error.message,
    });
  }
};

// ─── Start Packing ─────────────────────────────────────────────────────────────
const startPacking = async (req, res) => {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    const { shipment_id } = req.body;
    
    // Update shipment status
    const updateQuery = `
      UPDATE src_shipments
      SET 
        status = 'processing',
        assigned_packer_id = $1,
        packing_started_at = NOW(),
        updated_at = NOW()
      WHERE id = $2 AND status = 'pending'
      RETURNING *
    `;
    
    const result = await client.query(updateQuery, [req.user.id, shipment_id]);
    
    if (result.rows.length === 0) {
      throw new Error('Shipment not found or already in process');
    }
    
    // Create packing record
    await client.query(
      `INSERT INTO src_packing_records (
        shipment_id, packer_id, packer_name, status,
        packing_started_at, created_at
      ) VALUES ($1, $2, $3, $4, NOW(), NOW())`,
      [shipment_id, req.user.id, req.user.name, 'in_progress']
    );
    
    // Add tracking event
    await client.query(
      `INSERT INTO src_shipment_tracking_events (
        shipment_id, event_type, event_status, event_description,
        location, performed_by, event_timestamp, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())`,
      [
        shipment_id,
        'status_update',
        'processing',
        'Packing started',
        'Warehouse',
        req.user.id,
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
        'packing_started',
        'warehouse',
        req.user.id,
        req.user.role,
        req.user.name,
        'Packing process started',
      ]
    );
    
    await client.query('COMMIT');
    
    res.json({
      success: true,
      message: 'Packing started successfully',
      data: result.rows[0],
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Start packing error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to start packing',
    });
  } finally {
    client.release();
  }
};

// ─── Complete Packing ──────────────────────────────────────────────────────────
const completePacking = async (req, res) => {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    const { id } = req.params;
    const { 
      actual_weight, 
      actual_length, 
      actual_width, 
      actual_height,
      package_count = 1,
      packing_notes 
    } = req.body;
    
    // Calculate volumetric weight
    const volumetric_weight = actual_length && actual_width && actual_height
      ? (actual_length * actual_width * actual_height) / 5000
      : null;
    
    // Update shipment
    const updateQuery = `
      UPDATE src_shipments
      SET 
        status = 'ready_to_ship',
        weight = COALESCE($1, weight),
        length = COALESCE($2, length),
        width = COALESCE($3, width),
        height = COALESCE($4, height),
        volumetric_weight = $5,
        package_count = $6,
        packing_completed_at = NOW(),
        updated_at = NOW()
      WHERE id = $7
      RETURNING *
    `;
    
    const result = await client.query(updateQuery, [
      actual_weight,
      actual_length,
      actual_width,
      actual_height,
      volumetric_weight,
      package_count,
      id,
    ]);
    
    if (result.rows.length === 0) {
      throw new Error('Shipment not found');
    }
    
    // Update packing record
    await client.query(
      `UPDATE src_packing_records
       SET status = 'completed',
           packing_completed_at = NOW(),
           actual_weight = $1,
           actual_dimensions = jsonb_build_object(
             'length', $2,
             'width', $3,
             'height', $4
           ),
           package_count = $5,
           packing_notes = $6,
           updated_at = NOW()
       WHERE shipment_id = $7`,
      [actual_weight, actual_length, actual_width, actual_height, package_count, packing_notes, id]
    );
    
    // Add tracking event
    await client.query(
      `INSERT INTO src_shipment_tracking_events (
        shipment_id, event_type, event_status, event_description,
        location, performed_by, event_timestamp, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())`,
      [
        id,
        'status_update',
        'ready_to_ship',
        'Packing completed',
        'Warehouse',
        req.user.id,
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
        'packing_completed',
        'warehouse',
        req.user.id,
        req.user.role,
        req.user.name,
        `Packing completed: ${package_count} package(s), ${actual_weight}kg`,
      ]
    );
    
    await client.query('COMMIT');
    
    res.json({
      success: true,
      message: 'Packing completed successfully',
      data: result.rows[0],
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Complete packing error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to complete packing',
    });
  } finally {
    client.release();
  }
};

// ─── Get Manifests ─────────────────────────────────────────────────────────────
const getManifests = async (req, res) => {
  try {
    const { warehouse_id, status, date_from, date_to } = req.query;
    
    const filters = ['1=1'];
    const params = [];
    let paramIndex = 1;
    
    if (warehouse_id) {
      filters.push(`dm.warehouse_id = $${paramIndex}`);
      params.push(warehouse_id);
      paramIndex++;
    }
    
    if (status) {
      filters.push(`dm.status = $${paramIndex}`);
      params.push(status);
      paramIndex++;
    }
    
    if (date_from && date_to) {
      filters.push(`dm.manifest_date BETWEEN $${paramIndex} AND $${paramIndex + 1}`);
      params.push(date_from, date_to);
      paramIndex += 2;
    }
    
    const query = `
      SELECT 
        dm.*,
        w.name as warehouse_name,
        cp.name as courier_name,
        u.name as created_by_name
      FROM src_dispatch_manifests dm
      LEFT JOIN src_warehouses w ON dm.warehouse_id = w.id
      LEFT JOIN src_courier_partners cp ON dm.courier_partner_id = cp.id
      LEFT JOIN src_users u ON dm.created_by = u.id
      WHERE ${filters.join(' AND ')}
      ORDER BY dm.manifest_date DESC, dm.created_at DESC
    `;
    
    const result = await pool.query(query, params);
    
    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error('Get manifests error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch manifests',
      error: error.message,
    });
  }
};

// ─── Create Manifest ───────────────────────────────────────────────────────────
const createManifest = async (req, res) => {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    const {
      warehouse_id,
      courier_partner_id,
      manifest_date,
      pickup_date,
      shipment_ids,
    } = req.body;
    
    // Generate manifest ID
    const manifestIdResult = await client.query(
      `SELECT 'MAN' || TO_CHAR(NOW(), 'YYMMDD') || LPAD(NEXTVAL('manifest_id_seq')::TEXT, 5, '0') as manifest_id`
    );
    const manifest_id = manifestIdResult.rows[0].manifest_id;
    
    // Calculate totals
    const totalsQuery = `
      SELECT 
        COUNT(*) as total_shipments,
        SUM(package_count) as total_packages,
        SUM(weight) as total_weight,
        SUM(CASE WHEN payment_method = 'cod' THEN cod_amount ELSE 0 END) as total_cod_amount
      FROM src_shipments
      WHERE id = ANY($1::int[])
    `;
    const totalsResult = await client.query(totalsQuery, [shipment_ids]);
    const totals = totalsResult.rows[0];
    
    // Create manifest
    const insertQuery = `
      INSERT INTO src_dispatch_manifests (
        manifest_id, warehouse_id, courier_partner_id, manifest_date,
        pickup_date, total_shipments, total_packages, total_weight,
        total_cod_amount, status, created_by, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())
      RETURNING *
    `;
    
    const manifestResult = await client.query(insertQuery, [
      manifest_id,
      warehouse_id,
      courier_partner_id,
      manifest_date,
      pickup_date,
      totals.total_shipments,
      totals.total_packages,
      totals.total_weight,
      totals.total_cod_amount,
      'draft',
      req.user.id,
    ]);
    
    // Update shipments
    await client.query(
      `UPDATE src_shipments
       SET status = 'manifest_created',
           manifest_id = $1,
           updated_at = NOW()
       WHERE id = ANY($2::int[])`,
      [manifestResult.rows[0].id, shipment_ids]
    );
    
    // Add tracking events
    for (const shipment_id of shipment_ids) {
      await client.query(
        `INSERT INTO src_shipment_tracking_events (
          shipment_id, event_type, event_status, event_description,
          location, performed_by, event_timestamp, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())`,
        [
          shipment_id,
          'status_update',
          'manifest_created',
          `Added to manifest ${manifest_id}`,
          'Warehouse',
          req.user.id,
        ]
      );
    }
    
    await client.query('COMMIT');
    
    res.status(201).json({
      success: true,
      message: 'Manifest created successfully',
      data: manifestResult.rows[0],
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Create manifest error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to create manifest',
    });
  } finally {
    client.release();
  }
};

// ─── Confirm Pickup ────────────────────────────────────────────────────────────
const confirmPickup = async (req, res) => {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    const { id } = req.params;
    const { courier_manifest_id, pickup_person_name, pickup_notes } = req.body;
    
    // Update manifest
    const updateQuery = `
      UPDATE src_dispatch_manifests
      SET 
        status = 'picked_up',
        courier_manifest_id = $1,
        pickup_scheduled_at = NOW(),
        updated_at = NOW()
      WHERE id = $2
      RETURNING *
    `;
    
    const result = await client.query(updateQuery, [courier_manifest_id, id]);
    
    if (result.rows.length === 0) {
      throw new Error('Manifest not found');
    }
    
    // Update all shipments in manifest
    await client.query(
      `UPDATE src_shipments
       SET status = 'picked_up',
           shipped_at = NOW(),
           updated_at = NOW()
       WHERE manifest_id = $1`,
      [id]
    );
    
    // Add tracking events for all shipments
    await client.query(
      `INSERT INTO src_shipment_tracking_events (
        shipment_id, event_type, event_status, event_description,
        location, performed_by, event_timestamp, created_at
      )
      SELECT 
        s.id,
        'status_update',
        'picked_up',
        $1,
        'Warehouse',
        $2,
        NOW(),
        NOW()
      FROM src_shipments s
      WHERE s.manifest_id = $3`,
      [`Picked up by ${pickup_person_name || 'courier'}. ${pickup_notes || ''}`, req.user.id, id]
    );
    
    await client.query('COMMIT');
    
    res.json({
      success: true,
      message: 'Pickup confirmed successfully',
      data: result.rows[0],
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Confirm pickup error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to confirm pickup',
    });
  } finally {
    client.release();
  }
};

module.exports = {
  getWarehouses,
  getWarehouseDashboard,
  startPacking,
  completePacking,
  getManifests,
  createManifest,
  confirmPickup,
};
