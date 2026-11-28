/**
 * Ensure Super Admin Auto-Creation
 * Automatically creates the super admin account on server startup
 * if it doesn't exist in the current database.
 * 
 * This ensures seamless access across database switches.
 */

const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');

/**
 * Ensure super admin exists in database
 * Reads credentials from environment variables
 */
async function ensureSuperAdmin() {
    try {
        const adminEmail = process.env.ADMIN_EMAIL || 'admin@norenfashion.in';
        const adminPassword = process.env.ADMIN_PASSWORD || 'Noren@Admin2024';
        const adminName = process.env.ADMIN_NAME || 'NOREN Admin';

        // Check if super admin already exists
        const existingAdmin = await pool.query(
            'SELECT id, email, role FROM src_users WHERE email = $1',
            [adminEmail]
        );

        if (existingAdmin.rows.length > 0) {
            const admin = existingAdmin.rows[0];
            
            // Verify role is super_admin
            if (admin.role !== 'super_admin') {
                await pool.query(
                    'UPDATE src_users SET role = $1, updated_at = CURRENT_TIMESTAMP WHERE email = $2',
                    ['super_admin', adminEmail]
                );
                console.log(`✅ Updated ${adminEmail} to super_admin role`);
            } else {
                console.log(`✅ Super admin already exists: ${adminEmail}`);
            }
            return;
        }

        // Super admin doesn't exist - create it
        const hashedPassword = await bcrypt.hash(adminPassword, 10);

        const result = await pool.query(
            `INSERT INTO src_users (name, email, password, role, phone)
             VALUES ($1, $2, $3, 'super_admin', '+919999999999')
             RETURNING id, name, email, role`,
            [adminName, adminEmail, hashedPassword]
        );

        const newAdmin = result.rows[0];
        
        console.log('═══════════════════════════════════════════════════════════');
        console.log('🎉 SUPER ADMIN CREATED AUTOMATICALLY');
        console.log('═══════════════════════════════════════════════════════════');
        console.log(`📧 Email:    ${newAdmin.email}`);
        console.log(`🔑 Password: ${adminPassword}`);
        console.log(`👤 Name:     ${newAdmin.name}`);
        console.log(`🆔 Role:     ${newAdmin.role}`);
        console.log(`💾 User ID:  ${newAdmin.id}`);
        console.log('═══════════════════════════════════════════════════════════');
        console.log('✅ You can now login with these credentials');
        console.log('═══════════════════════════════════════════════════════════');

    } catch (error) {
        // Check if it's a table not found error (migrations not run yet)
        if (error.message && error.message.includes('relation "src_users" does not exist')) {
            console.log('⚠️  Super admin creation skipped - migrations not yet run');
            return;
        }

        // Check for duplicate key error (race condition)
        if (error.code === '23505') {
            console.log('✅ Super admin already exists (created by another process)');
            return;
        }

        console.error('❌ Error ensuring super admin:', error.message);
        // Don't throw - allow server to continue starting
    }
}

module.exports = { ensureSuperAdmin };
