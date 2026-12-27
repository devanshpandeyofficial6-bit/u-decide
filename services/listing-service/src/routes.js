const express = require('express');
const crypto = require('crypto');
const path = require('path');
const { pool } = require('./db');
const { upload } = require('./s3');
const { stripe, stripeBreaker, FRONTEND_URL } = require('./stripe');
const { processAndStoreImage, LOCAL_UPLOAD_DIR } = require('./imageProcessor');
const { enqueueJob } = require('./queue');
const { analyzeListingPhoto } = require('./listingAi');
const { parseSmartQuery, buildOfferHint } = require('./smartSearch');
const { evaluateListingSafety, verifyPhotoMatchesListing } = require('./listingGuard');
const { cacheGet, cacheSet, cacheDel, cacheDelPattern } = require('./platform/redis');
const { writeLimiter } = require('./platform/rateLimiter');
const { idempotency } = require('./platform/idempotency');
const { logger } = require('./platform/logger');
const {
  authenticate,
  optionalAuthenticate,
  requireRole,
  parsePositiveInt,
  parseNonNegativeNumber,
  escapeLike,
  sanitizeText,
  parsePagination,
} = require('./platform/security');

const router = express.Router();

const SORT_ALLOWLIST = new Map([
  ['newest', 'created_at DESC'],
  ['oldest', 'created_at ASC'],
  ['price_asc', 'price ASC, created_at DESC'],
  ['price_desc', 'price DESC, created_at DESC'],
]);

const VALID_CATEGORIES = new Set([
  'electronics',
  'vehicles',
  'furniture',
  'fashion',
  'books',
  'home',
  'sports',
  'other',
]);

async function invalidateListingCaches(listingId = null) {
  await Promise.allSettled([
    cacheDelPattern('listings:list:*'),
    listingId ? cacheDel(`listings:item:${listingId}`) : Promise.resolve(),
  ]);
}

// Serve locally stored WebP fallback images (when S3 isn't configured)
router.use('/media', express.static(LOCAL_UPLOAD_DIR, {
  maxAge: '365d',
  immutable: true,
  fallthrough: false,
}));

// RBAC Admin marketplace stats
router.get('/admin/stats', authenticate, requireRole('admin', 'moderator'), async (_req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM listings WHERE is_sold = FALSE) AS active_listings,
        (SELECT COUNT(*)::int FROM listings WHERE is_sold = TRUE) AS sold_listings,
        (SELECT COUNT(*)::int FROM orders WHERE status = 'paid') AS paid_orders,
        (SELECT COALESCE(SUM(amount), 0)::numeric FROM orders WHERE status = 'paid') AS gmv
    `);
    const row = result.rows[0];
    res.json({
      activeListings: row.active_listings,
      soldListings: row.sold_listings,
      paidOrders: row.paid_orders,
      gmv: Number(row.gmv),
    });
  } catch (err) {
    logger.error('admin_stats_failed', { error: err.message });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Photo to auto-fill listing suggestion (tries Gemini Flash vision, falls back to smart rule-based)
router.post(
  '/analyze-photo',
  authenticate,
  writeLimiter,
  upload.single('image'),
  async (req, res) => {
    try {
      if (!req.file?.buffer) {
        return res.status(400).json({ error: 'Please upload a photo first' });
      }
      const hint = sanitizeText(req.body?.hint || '', 120);
      const suggestion = await analyzeListingPhoto({
        buffer: req.file.buffer,
        fileName: req.file.originalname || '',
        hint,
      });
      res.json(suggestion);
    } catch (err) {
      logger.error('analyze_photo_failed', { error: err.message, requestId: req.requestId });
      res.status(500).json({ error: 'Could not analyze photo right now. Please enter details manually.' });
    }
  }
);

// List / search / filter listings — paginated, SQLi-safe, Redis cached
router.get('/', async (req, res) => {
  try {
    const { category, location, minPrice, maxPrice, q, sort = 'newest' } = req.query;
    const { page, limit, offset } = parsePagination(req.query, 12, 48);
    const orderBy = SORT_ALLOWLIST.get(String(sort)) || SORT_ALLOWLIST.get('newest');

    const conditions = ['is_sold = FALSE'];
    const values = [];

    if (category) {
      const cat = sanitizeText(category, 60).toLowerCase();
      if (VALID_CATEGORIES.has(cat)) {
        values.push(cat);
        conditions.push(`category = $${values.length}`);
      }
    }
    if (location) {
      const loc = escapeLike(sanitizeText(location, 120));
      if (loc) {
        values.push(`%${loc}%`);
        conditions.push(`location ILIKE $${values.length} ESCAPE '\\'`);
      }
    }
    let smart = null;
    if (minPrice !== undefined && minPrice !== '') {
      const minP = parseNonNegativeNumber(minPrice);
      if (minP === null) return res.status(400).json({ error: 'Invalid minPrice' });
      values.push(minP);
      conditions.push(`price >= $${values.length}`);
    }
    if (maxPrice !== undefined && maxPrice !== '') {
      const maxP = parseNonNegativeNumber(maxPrice);
      if (maxP === null) return res.status(400).json({ error: 'Invalid maxPrice' });
      values.push(maxP);
      conditions.push(`price <= $${values.length}`);
    }
    let rankExpr = null;
    if (q) {
      smart = parseSmartQuery(q);
      // Apply natural-language price hints ("under 3000") when explicit filter isn't set
      if ((minPrice === undefined || minPrice === '') && smart.inferredMinPrice !== null) {
        values.push(smart.inferredMinPrice);
        conditions.push(`price >= $${values.length}`);
      }
      if ((maxPrice === undefined || maxPrice === '') && smart.inferredMaxPrice !== null) {
        values.push(smart.inferredMaxPrice);
        conditions.push(`price <= $${values.length}`);
      }

      if (smart.expandedTerms.length > 0) {
        const orClauses = [];
        const scoreParts = [];

        // Exact phrase bonus
        const fullPhrase = escapeLike(smart.raw);
        if (fullPhrase) {
          values.push(`%${fullPhrase}%`);
          const pIdx = values.length;
          orClauses.push(`title ILIKE $${pIdx} ESCAPE '\\' OR description ILIKE $${pIdx} ESCAPE '\\'`);
          scoreParts.push(`CASE WHEN title ILIKE $${pIdx} ESCAPE '\\' THEN 50 ELSE 0 END`);
        }

        // Core terms + synonym expansion (parameterized, SQLi-safe, valid Postgres ESCAPE syntax)
        const patterns = smart.expandedTerms.map((t) => `%${t}%`);
        values.push(patterns);
        const arrIdx = values.length;
        orClauses.push(`EXISTS (SELECT 1 FROM unnest($${arrIdx}::text[]) AS p WHERE title ILIKE p ESCAPE '\\' OR description ILIKE p ESCAPE '\\')`);
        scoreParts.push(`CASE WHEN EXISTS (SELECT 1 FROM unnest($${arrIdx}::text[]) AS p WHERE title ILIKE p ESCAPE '\\') THEN 20 ELSE 0 END`);

        if (smart.inferredCategory && (!category || !VALID_CATEGORIES.has(String(category).toLowerCase()))) {
          values.push(smart.inferredCategory);
          const catIdx = values.length;
          orClauses.push(`category = $${catIdx}`);
          scoreParts.push(`CASE WHEN category = $${catIdx} THEN 10 ELSE 0 END`);
        }

        conditions.push(`(${orClauses.join(' OR ')})`);
        rankExpr = scoreParts;
      } else {
        const term = escapeLike(smart.raw);
        if (term) {
          values.push(`%${term}%`);
          conditions.push(`(title ILIKE $${values.length} ESCAPE '\\' OR description ILIKE $${values.length} ESCAPE '\\')`);
        }
      }
    }

    const cacheFingerprint = crypto
      .createHash('sha1')
      .update(JSON.stringify({ category, location, minPrice, maxPrice, q, sort, page, limit }))
      .digest('hex');
    const cacheKey = `listings:list:${cacheFingerprint}`;

    const cached = await cacheGet(cacheKey);
    if (cached) {
      res.setHeader('X-Cache', 'HIT');
      return res.json(cached);
    }

    const whereClause = conditions.join(' AND ');
    const countQuery = `SELECT COUNT(*)::int AS total FROM listings WHERE ${whereClause}`;

    // Keep countQuery parameters strictly matched to whereClause; attach core-term boost ONLY to dataQuery
    const dataValues = [...values];
    let finalOrderBy = orderBy;
    if (Array.isArray(rankExpr) && rankExpr.length > 0 && String(sort) === 'newest') {
      const scoreParts = [...rankExpr];
      if (smart?.coreTerms?.length > 0) {
        dataValues.push(smart.coreTerms.map((t) => `%${t}%`));
        const coreIdx = dataValues.length;
        scoreParts.push(`CASE WHEN EXISTS (SELECT 1 FROM unnest($${coreIdx}::text[]) AS p WHERE title ILIKE p ESCAPE '\\') THEN 30 ELSE 0 END`);
      }
      finalOrderBy = `(${scoreParts.join(' + ')}) DESC, ${orderBy}`;
    }

    dataValues.push(limit, offset);
    const dataQuery = `
      SELECT id, user_id, title, description, price, category, location,
             image_url, image_thumb_url, pickup_location_1, pickup_location_2,
             pickup_location_3, is_sold, safety_level, safety_reasons, created_at
      FROM listings
      WHERE ${whereClause}
      ORDER BY ${finalOrderBy}
      LIMIT $${dataValues.length - 1} OFFSET $${dataValues.length}
    `;

    const [countRes, rowsRes] = await Promise.all([
      pool.query(countQuery, values),
      pool.query(dataQuery, dataValues),
    ]);

    const total = countRes.rows[0].total;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const payload = {
      listings: rowsRes.rows,
      page,
      limit,
      total,
      ...(smart && smart.isExpanded
        ? {
            searchHint: {
              inferredMaxPrice: smart.inferredMaxPrice,
              inferredMinPrice: smart.inferredMinPrice,
              inferredCategory: smart.inferredCategory,
              expanded: true,
            },
          }
        : {}),
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
    };

    await cacheSet(cacheKey, payload, 30);
    res.setHeader('X-Cache', 'MISS');
    res.json(payload);
  } catch (err) {
    logger.error('list_listings_failed', { error: err.message, requestId: req.requestId });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Batch fetch listings + caller's negotiated prices in ONE SQL query (fixes N+1!)
router.post('/batch', optionalAuthenticate, async (req, res) => {
  try {
    const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const ids = [...new Set(rawIds.map((v) => parsePositiveInt(v)).filter(Boolean))].slice(0, 50);
    if (ids.length === 0) return res.json({ listings: [] });

    const buyerId = req.user?.userId || null;
    const result = buyerId
      ? await pool.query(
          `SELECT l.id, l.user_id, l.title, l.description, l.price, l.category, l.location,
                  l.image_url, l.image_thumb_url, l.pickup_location_1, l.pickup_location_2,
                  l.pickup_location_3, l.is_sold, l.safety_level, l.safety_reasons, l.created_at,
                  np.price AS negotiated_price
           FROM listings l
           LEFT JOIN negotiated_prices np
             ON np.listing_id = l.id AND np.buyer_id = $2
           WHERE l.id = ANY($1::int[])`,
          [ids, buyerId]
        )
      : await pool.query(
          `SELECT id, user_id, title, description, price, category, location,
                  image_url, image_thumb_url, pickup_location_1, pickup_location_2,
                  pickup_location_3, is_sold, safety_level, safety_reasons, created_at, NULL::numeric AS negotiated_price
           FROM listings
           WHERE id = ANY($1::int[])`,
          [ids]
        );

    const byId = new Map(result.rows.map((r) => [
      r.id,
      {
        ...r,
        effectivePrice: r.negotiated_price != null ? Number(r.negotiated_price) : Number(r.price),
      },
    ]));
    const ordered = ids.map((id) => byId.get(id)).filter(Boolean);
    res.json({ listings: ordered });
  } catch (err) {
    logger.error('batch_listings_failed', { error: err.message });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// All listings posted by a user (paginated, protected owner/admin)
router.get('/mine/:userId', authenticate, async (req, res) => {
  const userId = parsePositiveInt(req.params.userId);
  if (!userId) return res.status(400).json({ error: 'Invalid user id' });
  if (req.user.userId !== userId && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const { page, limit, offset } = parsePagination(req.query, 24, 60);
  try {
    const [rowsRes, countRes] = await Promise.all([
      pool.query(
        `SELECT id, user_id, title, description, price, category, location,
                image_url, image_thumb_url, pickup_location_1, pickup_location_2,
                pickup_location_3, is_sold, safety_level, safety_reasons, created_at
         FROM listings
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT $2 OFFSET $3`,
        [userId, limit, offset]
      ),
      pool.query('SELECT COUNT(*)::int AS total FROM listings WHERE user_id = $1', [userId]),
    ]);
    // Keep returning array shape if caller passed ?format=legacy, else include pagination header + body
    const total = countRes.rows[0].total;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    res.setHeader('X-Total-Count', String(total));
    res.setHeader('X-Total-Pages', String(totalPages));
    res.json(rowsRes.rows);
  } catch (err) {
    logger.error('my_listings_failed', { error: err.message });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Total lifetime earnings for a seller (protected owner/admin)
router.get('/orders/earnings/:userId', authenticate, async (req, res) => {
  const userId = parsePositiveInt(req.params.userId);
  if (!userId) return res.status(400).json({ error: 'Invalid user id' });
  if (req.user.userId !== userId && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden' });
  }

  try {
    const result = await pool.query(
      `SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*)::int AS count
       FROM orders WHERE seller_id = $1 AND status = 'paid'`,
      [userId]
    );
    res.json({
      total: Number(result.rows[0].total),
      count: Number(result.rows[0].count),
    });
  } catch (err) {
    logger.error('earnings_failed', { error: err.message });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Confirm a checkout session after Stripe redirects back (atomic transaction + CB)
router.get('/orders/confirm', authenticate, async (req, res) => {
  try {
    const sessionId = sanitizeText(req.query.session_id, 255);
    if (!sessionId) return res.status(400).json({ error: 'session_id is required' });

    const orderResult = await pool.query(
      'SELECT * FROM orders WHERE stripe_session_id = $1',
      [sessionId]
    );
    const orders = orderResult.rows;
    if (orders.length === 0) return res.status(404).json({ error: 'Order not found' });

    const isBuyerOrAdmin = orders.every((o) => o.buyer_id === req.user.userId) || req.user.role === 'admin';
    if (!isBuyerOrAdmin) return res.status(403).json({ error: 'Forbidden' });

    if (orders.every((o) => o.status === 'paid')) {
      const listingsResult = await pool.query(
        'SELECT * FROM listings WHERE id = ANY($1::int[])',
        [orders.map((o) => o.listing_id)]
      );
      return res.json({ orders, listings: listingsResult.rows });
    }

    if (!stripe) {
      return res.status(503).json({ error: 'Online checkout is not configured yet' });
    }

    const session = await stripeBreaker.exec(() =>
      stripe.checkout.sessions.retrieve(sessionId)
    );
    if (session.payment_status !== 'paid') {
      return res.status(402).json({ error: 'Payment not completed', status: session.payment_status });
    }

    const pendingIds = orders.filter((o) => o.status !== 'paid').map((o) => o.id);
    const listingIds = orders.map((o) => o.listing_id);

    const client = await pool.connect();
    let updatedOrders;
    let listings;
    try {
      await client.query('BEGIN');
      updatedOrders = (await client.query(
        `UPDATE orders SET status = 'paid' WHERE id = ANY($1::int[]) RETURNING *`,
        [pendingIds]
      )).rows;
      listings = (await client.query(
        `UPDATE listings SET is_sold = TRUE WHERE id = ANY($1::int[]) RETURNING *`,
        [listingIds]
      )).rows;
      await client.query('COMMIT');
    } catch (txErr) {
      await client.query('ROLLBACK');
      throw txErr;
    } finally {
      client.release();
    }

    await invalidateListingCaches();
    await enqueueJob('order-confirmation-notification', {
      sessionId,
      buyerId: req.user.userId,
      orderCount: updatedOrders.length,
      totalAmount: updatedOrders.reduce((s, o) => s + Number(o.amount), 0),
    });

    res.json({ orders: updatedOrders, listings });
  } catch (err) {
    logger.error('confirm_order_failed', { error: err.message });
    res.status(err.status || 500).json({ error: err.status === 503 ? 'Payment provider temporarily unavailable' : 'Internal server error' });
  }
});

// Orders where the given user was the buyer (paginated, protected owner/admin)
router.get('/orders/mine/:userId', authenticate, async (req, res) => {
  const userId = parsePositiveInt(req.params.userId);
  if (!userId) return res.status(400).json({ error: 'Invalid user id' });
  if (req.user.userId !== userId && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const { limit, offset } = parsePagination(req.query, 25, 100);
  try {
    const result = await pool.query(
      `SELECT o.*, l.title, l.image_url, l.image_thumb_url
       FROM orders o
       JOIN listings l ON l.id = o.listing_id
       WHERE o.buyer_id = $1 AND (o.status = 'paid' OR o.payment_method = 'onchain')
       ORDER BY o.created_at DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );
    res.json(result.rows);
  } catch (err) {
    logger.error('buyer_orders_failed', { error: err.message });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Orders where the given user was the seller (paginated, protected owner/admin)
router.get('/orders/selling/:userId', authenticate, async (req, res) => {
  const userId = parsePositiveInt(req.params.userId);
  if (!userId) return res.status(400).json({ error: 'Invalid user id' });
  if (req.user.userId !== userId && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const { limit, offset } = parsePagination(req.query, 25, 100);
  try {
    const result = await pool.query(
      `SELECT o.*, l.title, l.image_url, l.image_thumb_url
       FROM orders o
       JOIN listings l ON l.id = o.listing_id
       WHERE o.seller_id = $1 AND (o.status = 'paid' OR o.payment_method = 'onchain')
       ORDER BY o.created_at DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );
    res.json(result.rows);
  } catch (err) {
    logger.error('seller_orders_failed', { error: err.message });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Cart checkout — single bulk negotiated-price query + multi-row INSERT (fixes N+1!)
router.post('/checkout/cart', authenticate, writeLimiter, idempotency('checkout-cart'), async (req, res) => {
  try {
    const buyerId = req.user.userId;
    const buyerName = sanitizeText(req.body?.buyerName, 120);
    const buyerPhone = sanitizeText(req.body?.buyerPhone, 30);
    const buyerAddress = sanitizeText(req.body?.buyerAddress, 500);
    const ids = [...new Set((Array.isArray(req.body?.listingIds) ? req.body.listingIds : [])
      .map((v) => parsePositiveInt(v))
      .filter(Boolean))];

    if (!buyerName || !buyerPhone || !buyerAddress) {
      return res.status(400).json({ error: 'buyerName, buyerPhone, and buyerAddress are required' });
    }
    if (ids.length === 0 || ids.length > 25) {
      return res.status(400).json({ error: 'listingIds must contain between 1 and 25 items' });
    }

    // Single LEFT JOIN fetches all listings AND this buyer's negotiated prices (no N+1 loop!)
    const listingsResult = await pool.query(
      `SELECT l.*, np.price AS negotiated_price
       FROM listings l
       LEFT JOIN negotiated_prices np
         ON np.listing_id = l.id AND np.buyer_id = $2
       WHERE l.id = ANY($1::int[])`,
      [ids, buyerId]
    );
    const listings = listingsResult.rows;

    if (listings.length !== ids.length) {
      return res.status(404).json({ error: 'One or more cart items could not be found' });
    }
    const alreadySold = listings.find((l) => l.is_sold);
    if (alreadySold) {
      return res.status(409).json({ error: `"${alreadySold.title}" was already sold — remove it from your cart` });
    }
    const ownListing = listings.find((l) => l.user_id === buyerId);
    if (ownListing) {
      return res.status(400).json({ error: `"${ownListing.title}" is your own listing — you can't buy it` });
    }

    const pricedListings = listings.map((l) => ({
      ...l,
      effectivePrice: l.negotiated_price != null ? Number(l.negotiated_price) : Number(l.price),
    }));

    if (!stripe) {
      return res.status(503).json({ error: 'Online checkout is not configured yet' });
    }

    const session = await stripeBreaker.exec(() =>
      stripe.checkout.sessions.create({
        mode: 'payment',
        payment_method_types: ['card'],
        line_items: pricedListings.map((listing) => ({
          price_data: {
            currency: 'inr',
            unit_amount: Math.round(listing.effectivePrice * 100),
            product_data: {
              name: listing.title,
              description: listing.description || undefined,
            },
          },
          quantity: 1,
        })),
        success_url: `${FRONTEND_URL}/checkout-success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${FRONTEND_URL}/cart`,
      })
    );

    // Single bulk multi-row INSERT (eliminates N sequential inserts!)
    const placeholders = [];
    const params = [];
    pricedListings.forEach((listing, i) => {
      const base = i * 8;
      placeholders.push(`($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, 'pending', $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8})`);
      params.push(
        listing.id,
        buyerId,
        listing.user_id,
        listing.effectivePrice,
        session.id,
        buyerName,
        buyerPhone,
        buyerAddress
      );
    });

    await pool.query(
      `INSERT INTO orders (listing_id, buyer_id, seller_id, amount, status, stripe_session_id, buyer_name, buyer_phone, buyer_address)
       VALUES ${placeholders.join(', ')}`,
      params
    );

    res.json({ url: session.url, sessionId: session.id });
  } catch (err) {
    logger.error('cart_checkout_failed', { error: err.message });
    res.status(err.status || 500).json({
      error: err.status === 503 ? 'Payment service temporarily unavailable — please retry shortly' : err.message || 'Internal server error',
    });
  }
});

// Smart bargaining assistant: returns suggested offer range & polite tip (public, cached 60s)
router.get('/:id/offer-hint', async (req, res) => {
  try {
    const listingId = parsePositiveInt(req.params.id);
    if (!listingId) return res.status(400).json({ error: 'Invalid listing id' });

    const cacheKey = `listings:offer-hint:${listingId}`;
    const cached = await cacheGet(cacheKey);
    if (cached) return res.json(cached);

    const lRes = await pool.query(
      'SELECT id, price, category, created_at FROM listings WHERE id = $1',
      [listingId]
    );
    const listing = lRes.rows[0];
    if (!listing) return res.status(404).json({ error: 'Listing not found' });

    let categoryMedian = null;
    if (listing.category) {
      const mRes = await pool.query(
        `SELECT COUNT(*)::int AS cnt,
                percentile_cont(0.5) WITHIN GROUP (ORDER BY price) AS median_price
         FROM listings
         WHERE is_sold = FALSE AND category = $1 AND price > 0`,
        [listing.category]
      );
      if (mRes.rows[0]?.cnt >= 3 && Number(mRes.rows[0]?.median_price) > 0) {
        categoryMedian = Number(mRes.rows[0].median_price);
      }
    }

    const hint = buildOfferHint({
      askingPrice: listing.price,
      categoryMedian,
      createdAt: listing.created_at,
    });
    if (!hint) return res.status(404).json({ error: 'Offer hint unavailable' });

    await cacheSet(cacheKey, hint, 60);
    res.json(hint);
  } catch (err) {
    logger.error('offer_hint_failed', { error: err.message });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Seller accepts a bargain — records private negotiated price (RBAC: listing owner or admin)
router.post('/:id/negotiated-price', authenticate, writeLimiter, idempotency('negotiated-price'), async (req, res) => {
  try {
    const listingId = parsePositiveInt(req.params.id);
    const buyerId = parsePositiveInt(req.body?.buyerId);
    const price = parseNonNegativeNumber(req.body?.price);

    if (!listingId || !buyerId || price === null || price <= 0) {
      return res.status(400).json({ error: 'Valid listing id, buyerId, and positive price are required' });
    }

    const listingResult = await pool.query('SELECT id, user_id FROM listings WHERE id = $1', [listingId]);
    const listing = listingResult.rows[0];
    if (!listing) return res.status(404).json({ error: 'Listing not found' });

    if (listing.user_id !== req.user.userId && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only the seller can set a negotiated price' });
    }

    const result = await pool.query(
      `INSERT INTO negotiated_prices (listing_id, buyer_id, price)
       VALUES ($1, $2, $3)
       ON CONFLICT (listing_id, buyer_id)
       DO UPDATE SET price = EXCLUDED.price, created_at = NOW()
       RETURNING *`,
      [listing.id, buyerId, price]
    );
    await cacheDel(`listings:neg:${listing.id}:${buyerId}`);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    logger.error('negotiated_price_failed', { error: err.message });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Look up buyer's negotiated price (protected: buyer, seller, or admin)
router.get('/:id/negotiated-price/:buyerId', authenticate, async (req, res) => {
  try {
    const listingId = parsePositiveInt(req.params.id);
    const buyerId = parsePositiveInt(req.params.buyerId);
    if (!listingId || !buyerId) return res.status(400).json({ error: 'Invalid id' });

    const cacheKey = `listings:neg:${listingId}:${buyerId}`;
    const cached = await cacheGet(cacheKey);
    if (cached && (req.user.userId === buyerId || req.user.role === 'admin' || req.user.userId === cached.seller_id)) {
      res.setHeader('X-Cache', 'HIT');
      return res.json(cached);
    }

    const result = await pool.query(
      `SELECT np.*, l.user_id AS seller_id
       FROM negotiated_prices np
       JOIN listings l ON l.id = np.listing_id
       WHERE np.listing_id = $1 AND np.buyer_id = $2`,
      [listingId, buyerId]
    );
    const row = result.rows[0];
    if (!row) return res.status(404).json({ error: 'No negotiated price for this buyer' });

    if (req.user.userId !== buyerId && req.user.userId !== row.seller_id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    await cacheSet(cacheKey, row, 60);
    res.setHeader('X-Cache', 'MISS');
    res.json(row);
  } catch (err) {
    logger.error('get_negotiated_price_failed', { error: err.message });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get single listing (Redis cached)
router.get('/:id', async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid listing id' });

  const cacheKey = `listings:item:${id}`;
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) {
      res.setHeader('X-Cache', 'HIT');
      return res.json(cached);
    }

    const result = await pool.query(
      `SELECT id, user_id, title, description, price, category, location,
              image_url, image_thumb_url, pickup_location_1, pickup_location_2,
              pickup_location_3, is_sold, safety_level, safety_reasons, created_at
       FROM listings WHERE id = $1`,
      [id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Listing not found' });

    await cacheSet(cacheKey, result.rows[0], 60);
    res.setHeader('X-Cache', 'MISS');
    res.json(result.rows[0]);
  } catch (err) {
    logger.error('get_listing_failed', { error: err.message });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create listing with WebP image optimization (sync or queued via BullMQ)
router.post('/', authenticate, writeLimiter, upload.single('image'), idempotency('create-listing'), async (req, res) => {
  try {
    const userId = req.user.userId;
    const title = sanitizeText(req.body?.title, 140);
    const description = sanitizeText(req.body?.description, 2500) || null;
    const price = parseNonNegativeNumber(req.body?.price);
    const rawCat = sanitizeText(req.body?.category, 60).toLowerCase();
    const category = VALID_CATEGORIES.has(rawCat) ? rawCat : (rawCat ? 'other' : null);
    const location = sanitizeText(req.body?.location, 140) || null;
    const pickupLocation1 = sanitizeText(req.body?.pickupLocation1, 255) || null;
    const pickupLocation2 = sanitizeText(req.body?.pickupLocation2, 255) || null;
    const pickupLocation3 = sanitizeText(req.body?.pickupLocation3, 255) || null;

    if (!title || price === null) {
      return res.status(400).json({ error: 'Title and a valid non-negative price are required' });
    }

    let imageUrl = null;
    let imageThumbUrl = null;
    let asyncImageJob = false;

    if (req.file) {
      const useAsyncQueue = process.env.ASYNC_IMAGE_JOBS === 'true' && req.file.size > 1_500_000;
      if (useAsyncQueue) {
        asyncImageJob = true;
      } else {
        const processed = await processAndStoreImage(req.file.buffer, path.basename(req.file.originalname));
        imageUrl = processed.imageUrl;
        imageThumbUrl = processed.thumbUrl;
      }
    }

    // Fast Layer 1 safety check (price outliers, text lures, perceptual duplicate photo hash)
    const safety = await evaluateListingSafety({
      userId,
      title,
      description,
      price,
      category,
      imageBuffer: req.file?.buffer || null,
    });

    const result = await pool.query(
      `INSERT INTO listings (user_id, title, description, price, category, location,
                             image_url, image_thumb_url, pickup_location_1, pickup_location_2, pickup_location_3,
                             image_hash, safety_level, safety_reasons, safety_checked_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::jsonb, NOW())
       RETURNING id, user_id, title, description, price, category, location,
                 image_url, image_thumb_url, pickup_location_1, pickup_location_2, pickup_location_3,
                 is_sold, safety_level, safety_reasons, created_at`,
      [
        userId, title, description, price, category, location,
        imageUrl, imageThumbUrl, pickupLocation1, pickupLocation2, pickupLocation3,
        safety.imageHash, safety.safetyLevel, JSON.stringify(safety.safetyReasons),
      ]
    );
    const listing = result.rows[0];

    if (asyncImageJob && req.file) {
      await enqueueJob('process-listing-image', {
        listingId: listing.id,
        base64Buffer: req.file.buffer.toString('base64'),
        originalName: path.basename(req.file.originalname),
      });
    }

    // Non-blocking Layer 2 photo-vs-title check (runs right after response so posting stays instant)
    if (req.file?.buffer) {
      const photoBuf = Buffer.from(req.file.buffer);
      setImmediate(() => {
        verifyPhotoMatchesListing({
          listingId: listing.id,
          imageBuffer: photoBuf,
          title,
          category,
          currentPoints: safety.points,
          currentReasons: safety.safetyReasons,
          onUpdated: invalidateListingCaches,
        }).catch(() => {});
      });
    }

    await invalidateListingCaches(listing.id);
    res.status(201).json({ ...listing, imageProcessing: asyncImageJob ? 'queued' : 'done' });
  } catch (err) {
    logger.error('create_listing_failed', { error: err.message });
    res.status(500).json({ error: err.message || 'Internal server error' });
  }
});

// Mark listing as sold (RBAC: owner or admin)
router.patch('/:id/sold', authenticate, writeLimiter, async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid listing id' });

  try {
    const existing = await pool.query('SELECT id, user_id FROM listings WHERE id = $1', [id]);
    if (!existing.rows[0]) return res.status(404).json({ error: 'Listing not found' });
    if (existing.rows[0].user_id !== req.user.userId && req.user.role !== 'admin' && req.user.role !== 'moderator') {
      return res.status(403).json({ error: 'Only the seller can mark this listing as sold' });
    }

    const result = await pool.query(
      'UPDATE listings SET is_sold = TRUE WHERE id = $1 RETURNING *',
      [id]
    );
    await invalidateListingCaches(id);
    res.json(result.rows[0]);
  } catch (err) {
    logger.error('mark_sold_failed', { error: err.message });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete listing (RBAC: owner, moderator, or admin)
router.delete('/:id', authenticate, writeLimiter, async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid listing id' });

  try {
    const existing = await pool.query('SELECT id, user_id FROM listings WHERE id = $1', [id]);
    if (!existing.rows[0]) return res.status(404).json({ error: 'Listing not found' });
    if (existing.rows[0].user_id !== req.user.userId && req.user.role !== 'admin' && req.user.role !== 'moderator') {
      return res.status(403).json({ error: 'Only the seller can delete this listing' });
    }

    await pool.query('DELETE FROM listings WHERE id = $1', [id]);
    await invalidateListingCaches(id);
    res.status(204).send();
  } catch (err) {
    logger.error('delete_listing_failed', { error: err.message });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Single listing checkout (auth + idempotency + Stripe CB + LEFT JOIN price lookup)
router.post('/:id/checkout', authenticate, writeLimiter, idempotency('checkout-single'), async (req, res) => {
  try {
    const listingId = parsePositiveInt(req.params.id);
    if (!listingId) return res.status(400).json({ error: 'Invalid listing id' });

    const buyerId = req.user.userId;
    const buyerName = sanitizeText(req.body?.buyerName, 120);
    const buyerPhone = sanitizeText(req.body?.buyerPhone, 30);
    const buyerAddress = sanitizeText(req.body?.buyerAddress, 500);
    const method = req.body?.deliveryMethod === 'pickup' ? 'pickup' : 'delivery';
    const pickupLocation = sanitizeText(req.body?.pickupLocation, 255);

    if (!buyerName || !buyerPhone) {
      return res.status(400).json({ error: 'buyerName and buyerPhone are required' });
    }
    if (method === 'delivery' && !buyerAddress) {
      return res.status(400).json({ error: 'buyerAddress is required for delivery' });
    }
    if (method === 'pickup' && !pickupLocation) {
      return res.status(400).json({ error: 'pickupLocation is required when picking up yourself' });
    }

    // Single LEFT JOIN eliminates second round-trip for negotiated_prices
    const listingResult = await pool.query(
      `SELECT l.*, np.price AS negotiated_price
       FROM listings l
       LEFT JOIN negotiated_prices np
         ON np.listing_id = l.id AND np.buyer_id = $2
       WHERE l.id = $1`,
      [listingId, buyerId]
    );
    const listing = listingResult.rows[0];
    if (!listing) return res.status(404).json({ error: 'Listing not found' });
    if (listing.is_sold) return res.status(409).json({ error: 'Listing is already sold' });
    if (listing.user_id === buyerId) {
      return res.status(400).json({ error: "You can't buy your own listing" });
    }

    if (method === 'pickup') {
      const offered = [listing.pickup_location_1, listing.pickup_location_2, listing.pickup_location_3].filter(Boolean);
      if (!offered.includes(pickupLocation)) {
        return res.status(400).json({ error: "pickupLocation must match one of the seller's pickup spots" });
      }
    }

    const effectivePrice = listing.negotiated_price != null ? Number(listing.negotiated_price) : Number(listing.price);

    if (!stripe) {
      return res.status(503).json({ error: 'Online checkout is not configured yet' });
    }

    const session = await stripeBreaker.exec(() =>
      stripe.checkout.sessions.create({
        mode: 'payment',
        payment_method_types: ['card'],
        line_items: [{
          price_data: {
            currency: 'inr',
            unit_amount: Math.round(effectivePrice * 100),
            product_data: {
              name: listing.title,
              description: listing.description || undefined,
            },
          },
          quantity: 1,
        }],
        success_url: `${FRONTEND_URL}/checkout-success?session_id={CHECKOUT_SESSION_ID}&listingId=${listing.id}`,
        cancel_url: `${FRONTEND_URL}/listing/${listing.id}`,
      })
    );

    await pool.query(
      `INSERT INTO orders (listing_id, buyer_id, seller_id, amount, status, stripe_session_id, buyer_name, buyer_phone, buyer_address, delivery_method, pickup_location)
       VALUES ($1, $2, $3, $4, 'pending', $5, $6, $7, $8, $9, $10)`,
      [
        listing.id, buyerId, listing.user_id, effectivePrice, session.id, buyerName, buyerPhone,
        method === 'delivery' ? buyerAddress : null,
        method,
        method === 'pickup' ? pickupLocation : null,
      ]
    );

    res.json({ url: session.url, sessionId: session.id });
  } catch (err) {
    logger.error('single_checkout_failed', { error: err.message });
    res.status(err.status || 500).json({
      error: err.status === 503 ? 'Payment service temporarily unavailable — please retry shortly' : err.message || 'Internal server error',
    });
  }
});

module.exports = router;
