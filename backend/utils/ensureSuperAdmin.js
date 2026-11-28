/**
 * Ensure Super Admin Auto-Creation
 * Automatically creates the super admin account on server startup
 * if it doesn't exist in the current database.
 *
 * Retries up to 10 times with 3-second intervals so it works even
 * when migrations are still running in the background.
 */

const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');

async function tableExists(tableName) {
    try {
        const result = await pool.query(
            `SELECT EXISTS (
                SELECT 1 FROM information_schema.tables
                WHERE table_schema = 'public'
                AND table_name = $1
            ) AS exists`,
            [tableName]
        );
        return result.rows[0].exists === true;
    } catch {
        return false;
    }
}

async function ensureSuperAdmin(attempt = 1) {
    const MAX_ATTEMPTS = 10;
    const RETRY_DELAY_MS = 5000; // 5 seconds between retries

    try {
        // Wait for src_users table to exist
        const usersTableReady = await tableExists('src_users');
        if (!usersTableReady) {
            if (attempt >= MAX_ATTEMPTS) {
                console.warn('⚠️  Super admin skipped — src_users table never appeared after all retries');
                return;
            }
            console.log(`⏳ Super admin waiting for src_users table... (attempt ${attempt}/${MAX_ATTEMPTS})`);
            setTimeout(() => ensureSuperAdmin(attempt + 1), RETRY_DELAY_MS);
            return;
        }

        const adminEmail    = process.env.ADMIN_EMAIL    || 'admin@norenfashion.in';
        const adminPassword = process.env.ADMIN_PASSWORD || 'Noren@Admin2024';
        const adminName     = process.env.ADMIN_NAME     || 'NOREN Admin';

        // Check if account already exists
        const existing = await pool.query(
            'SELECT id, email, role FROM src_users WHERE email = $1',
            [adminEmail]
        );

        if (existing.rows.length > 0) {
            const admin = existing.rows[0];
            if (admin.role !== 'super_admin') {
                await pool.query(
                    'UPDATE src_users SET role = $1, updated_at = CURRENT_TIMESTAMP WHERE email = $2',
                    ['super_admin', adminEmail]
                );
                console.log(`✅ Upgraded ${adminEmail} → super_admin`);
            } else {
                console.log(`✅ Super admin OK: ${adminEmail}`);
            }
            return;
        }

        // Create the super admin account
        const hashedPassword = await bcrypt.hash(adminPassword, 10);

        const result = await pool.query(
            `INSERT INTO src_users (name, email, password, role, phone)
             VALUES ($1, $2, $3, 'super_admin', '+919999999999')
             ON CONFLICT (email) DO UPDATE
               SET role = 'super_admin',
                   updated_at = CURRENT_TIMESTAMP
             RETURNING id, name, email, role`,
            [adminName, adminEmail, hashedPassword]
        );

        const admin = result.rows[0];
        console.log('═══════════════════════════════════════════════════');
        console.log('🎉 SUPER ADMIN CREATED AUTOMATICALLY');
        console.log('═══════════════════════════════════════════════════');
        console.log(`📧 Email    : ${admin.email}`);
        console.log(`🔑 Password : ${adminPassword}`);
        console.log(`👤 Role     : ${admin.role}`);
        console.log(`🆔 User ID  : ${admin.id}`);
        console.log('═══════════════════════════════════════════════════');

    } catch (error) {
        // Table appeared between our check and the INSERT — retry once
        if (error.message && error.message.includes('src_users') && attempt < MAX_ATTEMPTS) {
            console.log(`⏳ Super admin retry ${attempt + 1}/${MAX_ATTEMPTS} after error: ${error.message}`);
            setTimeout(() => ensureSuperAdmin(attempt + 1), RETRY_DELAY_MS);
            return;
        }
        // Duplicate key — someone else created it simultaneously
        if (error.code === '23505') {
            console.log('✅ Super admin already exists (concurrent creation)');
            return;
        }
        console.error('❌ ensureSuperAdmin error:', error.message);
    }
}

module.exports = { ensureSuperAdmin };
