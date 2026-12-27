const express = require('express');
const crypto = require('crypto');
const { pool } = require('./db');
const {
  getChainConfig,
  getDomain,
  EIP712_TYPES,
  inrToTokenUnits,
  verifyOfferSignature,
  verifyTransactionByHash,
} = require('./blockchain');
const { authenticate, parsePositiveInt, parseNonNegativeNumber, sanitizeText } = require('./platform/security');
const { writeLimiter } = require('./platform/rateLimiter');
const { idempotency } = require('./platform/idempotency');
const { logger } = require('./platform/logger');

const router = express.Router();
const WALLET_RE = /^0x[a-fA-F0-9]{40}$/;
const TX_HASH_RE = /^0x[a-fA-F0-9]{64}$/;

// Public chain config (contract addresses, chainId, EIP-712 domain, explorer URL — NO secrets!)
router.get('/config', (_req, res) => {
  const cfg = getChainConfig();
  res.json({
    chainId: cfg.chainId,
    chainName: cfg.chainName,
    contractAddress: cfg.contractAddress || null,
    tokenAddress: cfg.tokenAddress || null,
    explorerUrl: cfg.explorerUrl || null,
    confirmations: cfg.confirmations,
    inrPerUsdc: cfg.inrPerUsdc,
    configured: cfg.isConfigured,
    indexerEnabled: cfg.indexerEnabled,
    domain: getDomain(cfg.chainId, cfg.contractAddress || '0x0000000000000000000000000000000000000000'),
    types: EIP712_TYPES,
  });
});

// Step 1 of gasless offer signing: prepare typed EIP-712 payload for seller to sign (zero gas!)
router.post('/offers/prepare', authenticate, writeLimiter, async (req, res) => {
  try {
    const listingId = parsePositiveInt(req.body?.listingId);
    const buyerId = parsePositiveInt(req.body?.buyerId);
    const priceInr = parseNonNegativeNumber(req.body?.priceInr);
    const buyerWallet = sanitizeText(req.body?.buyerWallet, 42);
    const sellerWallet = sanitizeText(req.body?.sellerWallet, 42);
    const ttlSeconds = Math.min(Math.max(300, Number(req.body?.ttlSeconds || 86400)), 7 * 86400);

    if (!listingId || !buyerId || !priceInr || priceInr <= 0) {
      return res.status(400).json({ error: 'Valid listingId, buyerId, and positive priceInr are required' });
    }
    if (!WALLET_RE.test(buyerWallet) || !WALLET_RE.test(sellerWallet)) {
      return res.status(400).json({ error: 'Valid buyerWallet and sellerWallet addresses are required' });
    }
    if (buyerWallet.toLowerCase() === sellerWallet.toLowerCase()) {
      return res.status(400).json({ error: 'Buyer and seller wallets must be different' });
    }

    const listingRes = await pool.query('SELECT id, user_id, is_sold FROM listings WHERE id = $1', [listingId]);
    const listing = listingRes.rows[0];
    if (!listing) return res.status(404).json({ error: 'Listing not found' });
    if (listing.is_sold) return res.status(409).json({ error: 'Listing is already sold' });
    if (listing.user_id !== req.user.userId && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only the seller can sign an offer for this listing' });
    }

    const cfg = getChainConfig();
    const verifyingContract = cfg.contractAddress || '0x0000000000000000000000000000000000000000';
    const expiry = Math.floor(Date.now() / 1000) + ttlSeconds;
    const nonce = BigInt(`0x${crypto.randomBytes(12).toString('hex')}`).toString();
    const tokenAmount = inrToTokenUnits(priceInr, cfg.inrPerUsdc);

    const offer = {
      orderId: '0',
      listingId: String(listingId),
      buyer: buyerWallet,
      seller: sellerWallet,
      amount: tokenAmount,
      expiry: String(expiry),
      nonce,
    };

    res.json({
      chainId: cfg.chainId,
      contractAddress: verifyingContract,
      domain: getDomain(cfg.chainId, verifyingContract),
      types: EIP712_TYPES,
      offer,
      priceInr,
      inrPerUsdc: cfg.inrPerUsdc,
    });
  } catch (err) {
    logger.error('prepare_offer_failed', { error: err.message });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Step 2: Seller submits gasless EIP-712 signature -> backend cryptographically verifies & stores it
router.post('/offers', authenticate, writeLimiter, idempotency('chain-signed-offer'), async (req, res) => {
  try {
    const listingId = parsePositiveInt(req.body?.listingId);
    const buyerId = parsePositiveInt(req.body?.buyerId);
    const priceInr = parseNonNegativeNumber(req.body?.priceInr);
    const offer = req.body?.offer;
    const signature = typeof req.body?.signature === 'string' ? req.body.signature.trim() : '';

    if (!listingId || !buyerId || !priceInr || priceInr <= 0 || !offer || !/^0x[a-fA-F0-9]{130}$/.test(signature)) {
      return res.status(400).json({ error: 'Valid offer payload and 65-byte EIP-712 signature are required' });
    }

    const listingRes = await pool.query('SELECT id, user_id, is_sold FROM listings WHERE id = $1', [listingId]);
    const listing = listingRes.rows[0];
    if (!listing) return res.status(404).json({ error: 'Listing not found' });
    if (listing.is_sold) return res.status(409).json({ error: 'Listing is already sold' });
    if (listing.user_id !== req.user.userId && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only the seller can save a signed offer' });
    }

    const cfg = getChainConfig();
    const verifyingContract = req.body?.contractAddress || cfg.contractAddress || '0x0000000000000000000000000000000000000000';
    const chainId = Number(req.body?.chainId || cfg.chainId);

    // Cryptographically verify EIP-712 signature recovered address === offer.seller
    const check = verifyOfferSignature({ offer, signature, chainId, verifyingContract });
    if (!check.valid) {
      return res.status(400).json({ error: 'Signature does not match seller wallet address' });
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (Number(check.normalized.expiry) <= nowSec) {
      return res.status(400).json({ error: 'Offer expiry must be in the future' });
    }

    const saved = await pool.query(
      `INSERT INTO signed_offers (
         listing_id, buyer_id, seller_id, buyer_wallet, seller_wallet,
         price_inr, token_amount, expiry, nonce, chain_id, contract_address,
         offer_hash, signature, status
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'signed')
       RETURNING *`,
      [
        listingId,
        buyerId,
        listing.user_id,
        check.normalized.buyer.toLowerCase(),
        check.normalized.seller.toLowerCase(),
        priceInr,
        check.normalized.amount,
        Number(check.normalized.expiry),
        check.normalized.nonce,
        chainId,
        verifyingContract.toLowerCase(),
        check.offerHash,
        signature,
      ]
    );

    // Also update negotiated_prices so cart/detail UI immediately reflects the agreed price
    await pool.query(
      `INSERT INTO negotiated_prices (listing_id, buyer_id, price)
       VALUES ($1, $2, $3)
       ON CONFLICT (listing_id, buyer_id)
       DO UPDATE SET price = EXCLUDED.price, created_at = NOW()`,
      [listingId, buyerId, priceInr]
    );

    logger.info('signed_offer_saved', { listingId, buyerId, sellerId: listing.user_id, offerHash: check.offerHash });
    res.status(201).json({ signedOffer: saved.rows[0], verifiedSigner: check.recovered });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Offer with this nonce or hash already exists' });
    }
    logger.error('save_signed_offer_failed', { error: err.message });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Buyer fetches active signed offers for their cart items (used to build atomic payBatch!)
router.post('/offers/batch', authenticate, async (req, res) => {
  try {
    const rawIds = Array.isArray(req.body?.listingIds) ? req.body.listingIds : [];
    const listingIds = [...new Set(rawIds.map((v) => parsePositiveInt(v)).filter(Boolean))].slice(0, 20);
    if (listingIds.length === 0) return res.json({ offers: [] });

    const nowSec = Math.floor(Date.now() / 1000);
    const result = await pool.query(
      `SELECT DISTINCT ON (so.listing_id) so.*, l.title, l.is_sold
       FROM signed_offers so
       JOIN listings l ON l.id = so.listing_id
       WHERE so.buyer_id = $1
         AND so.listing_id = ANY($2::int[])
         AND so.status = 'signed'
         AND so.expiry > $3
         AND l.is_sold = FALSE
       ORDER BY so.listing_id, so.created_at DESC`,
      [req.user.userId, listingIds, nowSec]
    );

    res.json({ offers: result.rows });
  } catch (err) {
    logger.error('batch_signed_offers_failed', { error: err.message });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Buyer records pending on-chain txHash right after broadcasting payBatch()
// NOTE: NEVER marks orders as paid! Only the backend event indexer / RPC receipt verifier marks paid.
router.post('/orders/pending', authenticate, writeLimiter, async (req, res) => {
  try {
    const txHash = sanitizeText(req.body?.txHash, 66).toLowerCase();
    const offerHashes = Array.isArray(req.body?.offerHashes)
      ? req.body.offerHashes.map((h) => String(h).toLowerCase()).filter((h) => TX_HASH_RE.test(h)).slice(0, 20)
      : [];
    const buyerName = sanitizeText(req.body?.buyerName, 120) || null;
    const buyerPhone = sanitizeText(req.body?.buyerPhone, 30) || null;
    const buyerAddress = sanitizeText(req.body?.buyerAddress, 500) || null;
    const deliveryMethod = req.body?.deliveryMethod === 'pickup' ? 'pickup' : 'delivery';
    const pickupLocation = sanitizeText(req.body?.pickupLocation, 255) || null;

    if (!TX_HASH_RE.test(txHash) || offerHashes.length === 0) {
      return res.status(400).json({ error: 'Valid txHash and non-empty offerHashes are required' });
    }

    const offersRes = await pool.query(
      `SELECT * FROM signed_offers WHERE offer_hash = ANY($1::text[]) AND buyer_id = $2`,
      [offerHashes, req.user.userId]
    );
    if (offersRes.rows.length === 0) {
      return res.status(404).json({ error: 'No matching signed offers found for buyer' });
    }

    const cfg = getChainConfig();
    const created = [];
    for (const so of offersRes.rows) {
      const existing = await pool.query(
        'SELECT * FROM orders WHERE offer_hash = $1 LIMIT 1',
        [so.offer_hash]
      );
      if (existing.rows[0]) {
        created.push(existing.rows[0]);
        continue;
      }

      const ins = await pool.query(
        `INSERT INTO orders (
           listing_id, buyer_id, seller_id, amount, status, stripe_session_id,
           buyer_name, buyer_phone, buyer_address, delivery_method, pickup_location,
           payment_method, chain_id, tx_hash, offer_hash, buyer_wallet, seller_wallet, token_amount
         )
         VALUES ($1, $2, $3, $4, 'pending', $5, $6, $7, $8, $9, $10, 'onchain', $11, $12, $13, $14, $15, $16)
         RETURNING *`,
        [
          so.listing_id,
          so.buyer_id,
          so.seller_id,
          so.price_inr,
          `onchain:${txHash}`,
          buyerName,
          buyerPhone,
          buyerAddress,
          deliveryMethod,
          pickupLocation,
          so.chain_id || cfg.chainId,
          txHash,
          so.offer_hash,
          so.buyer_wallet,
          so.seller_wallet,
          so.token_amount,
        ]
      );
      created.push(ins.rows[0]);
    }

    res.status(201).json({ orders: created, status: 'pending' });
  } catch (err) {
    logger.error('record_pending_chain_orders_failed', { error: err.message });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Trigger backend-verified RPC receipt sync for a transaction hash
router.post('/tx/:txHash/sync', authenticate, async (req, res) => {
  const txHash = sanitizeText(req.params.txHash, 66);
  if (!TX_HASH_RE.test(txHash)) return res.status(400).json({ error: 'Invalid transaction hash' });

  try {
    const result = await verifyTransactionByHash(txHash);
    res.json(result);
  } catch (err) {
    logger.warn('tx_sync_failed', { txHash, error: err.message });
    res.status(502).json({ error: 'Unable to verify transaction on RPC right now' });
  }
});

module.exports = router;
