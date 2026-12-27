const { Pool } = require('pg');
const { logger } = require('./platform/logger');

const poolConfig = process.env.DATABASE_URL
  ? {
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DB_SSL === 'false' ? false : { rejectUnauthorized: false },
    }
  : {
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT || 5432),
      user: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || 'postgres',
      database: process.env.DB_NAME || 'listings_db',
      ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
    };

const pool = new Pool({
  ...poolConfig,
  max: Number(process.env.DB_POOL_MAX || 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: Number(process.env.DB_CONNECT_TIMEOUT_MS || 10000),
  query_timeout: Number(process.env.DB_QUERY_TIMEOUT_MS || 8000),
});

pool.on('error', (err) => {
  logger.error('pg_pool_error', { error: err.message });
});

async function init() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS listings (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      title VARCHAR(255) NOT NULL,
      description TEXT,
      price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
      category VARCHAR(100),
      location VARCHAR(255),
      image_url TEXT,
      image_thumb_url TEXT,
      pickup_location_1 VARCHAR(255),
      pickup_location_2 VARCHAR(255),
      pickup_location_3 VARCHAR(255),
      is_sold BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS orders (
      id SERIAL PRIMARY KEY,
      listing_id INTEGER NOT NULL REFERENCES listings(id),
      buyer_id INTEGER NOT NULL,
      seller_id INTEGER NOT NULL,
      amount NUMERIC(10, 2) NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'pending',
      stripe_session_id VARCHAR(255) NOT NULL,
      buyer_name VARCHAR(255),
      buyer_phone VARCHAR(30),
      buyer_address TEXT,
      delivery_method VARCHAR(20) NOT NULL DEFAULT 'delivery',
      pickup_location VARCHAR(255),
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  // Safe additive migrations for existing databases
  await pool.query(`ALTER TABLE listings ADD COLUMN IF NOT EXISTS image_thumb_url TEXT;`);
  await pool.query(`ALTER TABLE listings ADD COLUMN IF NOT EXISTS pickup_location_1 VARCHAR(255);`);
  await pool.query(`ALTER TABLE listings ADD COLUMN IF NOT EXISTS pickup_location_2 VARCHAR(255);`);
  await pool.query(`ALTER TABLE listings ADD COLUMN IF NOT EXISTS pickup_location_3 VARCHAR(255);`);
  // Listing safety signals (price outlier, text lures, perceptual image hash, optional vision check)
  await pool.query(`ALTER TABLE listings ADD COLUMN IF NOT EXISTS image_hash VARCHAR(16);`);
  await pool.query(`ALTER TABLE listings ADD COLUMN IF NOT EXISTS safety_level VARCHAR(16) NOT NULL DEFAULT 'low';`);
  await pool.query(`ALTER TABLE listings ADD COLUMN IF NOT EXISTS safety_reasons JSONB NOT NULL DEFAULT '[]'::jsonb;`);
  await pool.query(`ALTER TABLE listings ADD COLUMN IF NOT EXISTS safety_checked_at TIMESTAMP;`);
  await pool.query(`CREATE INDEX IF NOT EXISTS listings_image_hash_idx ON listings (image_hash) WHERE image_hash IS NOT NULL;`);
  await pool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS buyer_name VARCHAR(255);`);
  await pool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS buyer_phone VARCHAR(30);`);
  await pool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS buyer_address TEXT;`);
  await pool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_method VARCHAR(20) NOT NULL DEFAULT 'delivery';`);
  await pool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS pickup_location VARCHAR(255);`);

  // Drop old single-item UNIQUE constraint on stripe_session_id if present
  await pool.query(`
    DO $$
    DECLARE
      constraint_name text;
    BEGIN
      SELECT tc.constraint_name INTO constraint_name
      FROM information_schema.table_constraints tc
      JOIN information_schema.constraint_column_usage ccu
        ON tc.constraint_name = ccu.constraint_name
      WHERE tc.table_name = 'orders'
        AND tc.constraint_type = 'UNIQUE'
        AND ccu.column_name = 'stripe_session_id';

      IF constraint_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE orders DROP CONSTRAINT %I', constraint_name);
      END IF;
    END $$;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS negotiated_prices (
      id SERIAL PRIMARY KEY,
      listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
      buyer_id INTEGER NOT NULL,
      price NUMERIC(10, 2) NOT NULL CHECK (price > 0),
      created_at TIMESTAMP DEFAULT NOW(),
      UNIQUE(listing_id, buyer_id)
    );
  `);

  // Blockchain settlement columns (EIP-712 signed offers + atomic payBatch + idempotent indexer)
  await pool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method VARCHAR(20) NOT NULL DEFAULT 'stripe';`);
  await pool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS chain_id INTEGER;`);
  await pool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS tx_hash VARCHAR(66);`);
  await pool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS log_index INTEGER;`);
  await pool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS block_number BIGINT;`);
  await pool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS confirmations INTEGER NOT NULL DEFAULT 0;`);
  await pool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS offer_hash VARCHAR(66);`);
  await pool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS buyer_wallet VARCHAR(42);`);
  await pool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS seller_wallet VARCHAR(42);`);
  await pool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS token_amount VARCHAR(78);`);
  await pool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS failure_reason TEXT;`);
  await pool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMP;`);

  // Guarantee idempotency: duplicate OrderSettled events never create duplicate orders
  await pool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS orders_tx_hash_log_index_uidx
      ON orders (tx_hash, log_index)
      WHERE tx_hash IS NOT NULL AND log_index IS NOT NULL;
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS orders_tx_hash_idx ON orders (tx_hash) WHERE tx_hash IS NOT NULL;
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS orders_offer_hash_idx ON orders (offer_hash) WHERE offer_hash IS NOT NULL;
  `);

  // Store gasless EIP-712 signed seller offers off-chain (no gas spent during bargaining!)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS signed_offers (
      id SERIAL PRIMARY KEY,
      order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
      listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
      buyer_id INTEGER NOT NULL,
      seller_id INTEGER NOT NULL,
      buyer_wallet VARCHAR(42) NOT NULL,
      seller_wallet VARCHAR(42) NOT NULL,
      price_inr NUMERIC(10, 2) NOT NULL CHECK (price_inr > 0),
      token_amount VARCHAR(78) NOT NULL,
      expiry BIGINT NOT NULL,
      nonce VARCHAR(78) NOT NULL,
      chain_id INTEGER NOT NULL,
      contract_address VARCHAR(42) NOT NULL,
      offer_hash VARCHAR(66) UNIQUE NOT NULL,
      signature TEXT NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'signed',
      created_at TIMESTAMP DEFAULT NOW(),
      UNIQUE(seller_wallet, nonce)
    );
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS signed_offers_lookup_idx ON signed_offers (buyer_id, listing_id, status);
  `);

  // Persistent block cursor for reliable crash-safe event indexing
  await pool.query(`
    CREATE TABLE IF NOT EXISTS chain_indexer_state (
      id INTEGER PRIMARY KEY,
      chain_id INTEGER NOT NULL,
      contract_address VARCHAR(42) NOT NULL,
      last_block BIGINT NOT NULL DEFAULT 0,
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `);

  // Performance indexes for pagination, filtering, and avoiding full table scans
  await pool.query(`CREATE INDEX IF NOT EXISTS listings_active_created_idx ON listings (is_sold, created_at DESC);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS listings_category_idx ON listings (category) WHERE is_sold = FALSE;`);
  await pool.query(`CREATE INDEX IF NOT EXISTS listings_price_idx ON listings (price) WHERE is_sold = FALSE;`);
  await pool.query(`CREATE INDEX IF NOT EXISTS listings_user_id_idx ON listings (user_id, created_at DESC);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS orders_stripe_session_id_idx ON orders (stripe_session_id);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS orders_buyer_status_idx ON orders (buyer_id, status, created_at DESC);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS orders_seller_status_idx ON orders (seller_id, status, created_at DESC);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS negotiated_prices_lookup_idx ON negotiated_prices (buyer_id, listing_id);`);
}

async function ping() {
  const res = await pool.query('SELECT 1 AS ok');
  return res.rows[0]?.ok === 1;
}

module.exports = { pool, init, ping };
