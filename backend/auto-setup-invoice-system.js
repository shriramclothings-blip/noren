/**
 * AUTOMATIC INVOICE SYSTEM SETUP
 * This runs automatically on server startup to ensure invoice system is ready
 * No manual intervention needed
 */

const { Pool } = require('pg');

const databases = [
  { name: 'DATABASE_URL_1', url: process.env.DATABASE_URL_1 },
  { name: 'DATABASE_URL_2', url: process.env.DATABASE_URL_2 },
  { name: 'DATABASE_URL_3', url: process.env.DATABASE_URL_3 }
];

async function ensureInvoiceSystem(dbName, dbUrl) {
  if (!dbUrl) return { success: false, skipped: true };

  const pool = new Pool({
    connectionString: dbUrl,
    ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : false
  });

  const client = await pool.connect();

  try {
    // Check if invoice columns exist
    const columnCheck = await client.query(`
      SELECT COUNT(*) as count
      FROM information_schema.columns 
      WHERE table_name = 'src_orders' 
      AND column_name IN ('invoice_number', 'invoice_token', 'invoice_generated_at', 'invoice_qr_data')
    `);

    const columnsExist = parseInt(columnCheck.rows[0].count) === 4;

    if (columnsExist) {
      // Columns already exist, verify trigger
      const triggerCheck = await client.query(`
        SELECT COUNT(*) as count
        FROM information_schema.triggers 
        WHERE trigger_name = 'trigger_auto_generate_invoice'
      `);
      
      if (parseInt(triggerCheck.rows[0].count) > 0) {
        return { success: true, alreadySetup: true };
      }
    }

    console.log(`⚙️  Setting up invoice system on ${dbName}...`);

    // Add columns if missing
    if (!columnsExist) {
      await client.query(`
        ALTER TABLE src_orders 
        ADD COLUMN IF NOT EXISTS invoice_number VARCHAR(20) UNIQUE,
        ADD COLUMN IF NOT EXISTS invoice_generated_at TIMESTAMP,
        ADD COLUMN IF NOT EXISTS invoice_token VARCHAR(255) UNIQUE,
        ADD COLUMN IF NOT EXISTS invoice_qr_data TEXT;
      `);
    }

    // Create tracking tables
    await client.query(`
      CREATE TABLE IF NOT EXISTS src_invoice_downloads (
        id SERIAL PRIMARY KEY,
        order_id INTEGER REFERENCES src_orders(id) ON DELETE CASCADE,
        invoice_number VARCHAR(20) NOT NULL,
        downloaded_by INTEGER REFERENCES src_users(id) ON DELETE SET NULL,
        download_type VARCHAR(20) NOT NULL,
        ip_address VARCHAR(60),
        user_agent TEXT,
        downloaded_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS src_invoice_admin_logs (
        id SERIAL PRIMARY KEY,
        admin_id INTEGER REFERENCES src_users(id) ON DELETE SET NULL,
        invoice_number VARCHAR(20) NOT NULL,
        order_id INTEGER REFERENCES src_orders(id) ON DELETE CASCADE,
        action VARCHAR(50) NOT NULL,
        details JSONB,
        ip_address VARCHAR(60),
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS src_company_settings (
        id SERIAL PRIMARY KEY,
        company_name VARCHAR(255) DEFAULT 'NOREN Fashion',
        company_tagline VARCHAR(255) DEFAULT 'Premium Fashion & Lifestyle',
        logo_url TEXT,
        signature_url TEXT,
        address TEXT DEFAULT 'SURAT, GUJARAT - 395001, INDIA',
        phone VARCHAR(20) DEFAULT '+91 798 462 6447',
        email VARCHAR(100) DEFAULT 'supportnoren1@gmail.com',
        website VARCHAR(255) DEFAULT 'www.norenfastion.shop',
        gstin VARCHAR(20),
        pan VARCHAR(20),
        invoice_footer TEXT DEFAULT 'Thank you for shopping with us!',
        invoice_prefix VARCHAR(10) DEFAULT 'INV',
        updated_at TIMESTAMP DEFAULT NOW()
      );

      INSERT INTO src_company_settings (company_name)
      SELECT 'NOREN Fashion'
      WHERE NOT EXISTS (SELECT 1 FROM src_company_settings LIMIT 1);
    `);

    // Create invoice generation function
    await client.query(`
      CREATE OR REPLACE FUNCTION generate_invoice_number()
      RETURNS VARCHAR(20) AS $$
      DECLARE
        prefix VARCHAR(10) := 'INV';
        timestamp_part VARCHAR(10);
        random_part VARCHAR(5);
        new_invoice_number VARCHAR(20);
        attempt INTEGER := 0;
      BEGIN
        LOOP
          timestamp_part := TO_CHAR(NOW(), 'YYMMDDHH24');
          random_part := LPAD(FLOOR(RANDOM() * 10000)::TEXT, 4, '0');
          new_invoice_number := prefix || '-' || timestamp_part || random_part;
          
          IF NOT EXISTS (SELECT 1 FROM src_orders WHERE invoice_number = new_invoice_number) THEN
            RETURN new_invoice_number;
          END IF;
          
          attempt := attempt + 1;
          IF attempt >= 10 THEN
            RAISE EXCEPTION 'Failed to generate unique invoice number';
          END IF;
        END LOOP;
      END;
      $$ LANGUAGE plpgsql;
    `);

    // Create trigger function
    await client.query(`
      CREATE OR REPLACE FUNCTION auto_generate_invoice()
      RETURNS TRIGGER AS $$
      BEGIN
        IF NEW.invoice_number IS NULL THEN
          NEW.invoice_number := generate_invoice_number();
          NEW.invoice_generated_at := NOW();
        END IF;
        
        IF OLD.payment_status IS NOT NULL 
           AND OLD.payment_status != NEW.payment_status THEN
          NEW.invoice_generated_at := NOW();
        END IF;
        
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);

    // Create trigger
    await client.query(`DROP TRIGGER IF EXISTS trigger_auto_generate_invoice ON src_orders`);
    await client.query(`
      CREATE TRIGGER trigger_auto_generate_invoice
        BEFORE INSERT OR UPDATE ON src_orders
        FOR EACH ROW
        EXECUTE FUNCTION auto_generate_invoice();
    `);

    // Generate invoices for existing orders without invoices
    await client.query(`
      DO $$
      DECLARE
        order_record RECORD;
        new_invoice_num VARCHAR(20);
      BEGIN
        FOR order_record IN 
          SELECT id, created_at FROM src_orders 
          WHERE invoice_number IS NULL 
          ORDER BY created_at
        LOOP
          new_invoice_num := generate_invoice_number();
          UPDATE src_orders 
          SET invoice_number = new_invoice_num,
              invoice_generated_at = created_at
          WHERE id = order_record.id;
        END LOOP;
      END $$;
    `);

    console.log(`✅ Invoice system ready on ${dbName}`);
    return { success: true, setupCompleted: true };

  } catch (error) {
    console.error(`❌ Failed to setup invoice system on ${dbName}:`, error.message);
    return { success: false, error: error.message };
  } finally {
    client.release();
    await pool.end();
  }
}

async function autoSetup() {
  console.log('\n🔧 Auto-checking invoice system...');

  for (const db of databases) {
    if (!db.url) continue;
    
    const result = await ensureInvoiceSystem(db.name, db.url);
    
    if (result.alreadySetup) {
      console.log(`✅ ${db.name}: Already setup`);
    } else if (result.setupCompleted) {
      console.log(`✅ ${db.name}: Setup completed`);
    }
  }

  console.log('✅ Invoice system ready\n');
}

// Export for use in server startup
module.exports = { autoSetup, ensureInvoiceSystem };

// Allow running directly
if (require.main === module) {
  autoSetup().then(() => process.exit(0)).catch(err => {
    console.error('Setup failed:', err);
    process.exit(1);
  });
}
