const { pool } = require('./db');
const { cacheDelPattern, cacheDel } = require('./platform/redis');
const { CircuitBreaker } = require('./platform/circuitBreaker');
const { logger } = require('./platform/logger');

const SETTLEMENT_ABI = [
  'event OrderSettled(uint256 indexed orderId, uint256 indexed listingId, address indexed buyer, address seller, uint256 amount, bytes32 offerHash)',
  'function usedNonces(address seller, uint256 nonce) view returns (bool)',
  'function settledListings(uint256 listingId) view returns (bool)',
  'function verifyOffer(tuple(uint256 orderId, uint256 listingId, address buyer, address seller, uint256 amount, uint256 expiry, uint256 nonce) offer, bytes signature) view returns (bool)',
];

const EIP712_TYPES = {
  Offer: [
    { name: 'orderId', type: 'uint256' },
    { name: 'listingId', type: 'uint256' },
    { name: 'buyer', type: 'address' },
    { name: 'seller', type: 'address' },
    { name: 'amount', type: 'uint256' },
    { name: 'expiry', type: 'uint256' },
    { name: 'nonce', type: 'uint256' },
  ],
};

const clean = (v) => {
  const s = (v || '').trim();
  return !s || /^(none|unused|disabled|null)$/i.test(s) ? '' : s;
};

const DEFAULT_EXPLORERS = {
  84532: 'https://sepolia.basescan.org',
  80002: 'https://amoy.polygonscan.com',
  11155111: 'https://sepolia.etherscan.io',
};

const CHAIN_NAMES = {
  84532: 'Base Sepolia',
  80002: 'Polygon Amoy',
  11155111: 'Ethereum Sepolia',
};

const rpcBreaker = new CircuitBreaker('blockchain-rpc', {
  failureThreshold: 3,
  cooldownMs: 30000,
  timeoutMs: Number(process.env.CHAIN_RPC_TIMEOUT_MS || 10000),
});

function getChainConfig() {
  const chainId = Number(clean(process.env.CHAIN_ID) || 84532);
  const rpcUrl = clean(process.env.CHAIN_RPC_URL);
  const contractAddress = clean(process.env.SETTLEMENT_CONTRACT_ADDRESS);
  const tokenAddress = clean(process.env.USDC_TOKEN_ADDRESS);
  const explorerUrl = (clean(process.env.CHAIN_EXPLORER_URL) || DEFAULT_EXPLORERS[chainId] || '').replace(/\/$/, '');
  const confirmations = Math.max(1, Number(process.env.CHAIN_CONFIRMATIONS || 2));
  const pollIntervalMs = Math.max(5000, Number(process.env.CHAIN_POLL_INTERVAL_MS || 15000));
  const inrPerUsdc = Math.max(1, Number(process.env.INR_PER_USDC || 100));
  const indexerEnabled = clean(process.env.CHAIN_INDEXER_ENABLED) !== 'false' && Boolean(rpcUrl && contractAddress);
  const isConfigured = Boolean(rpcUrl && contractAddress && tokenAddress);

  return {
    chainId,
    chainName: CHAIN_NAMES[chainId] || `Chain ${chainId}`,
    rpcUrl,
    contractAddress,
    tokenAddress,
    explorerUrl,
    confirmations,
    pollIntervalMs,
    inrPerUsdc,
    indexerEnabled,
    isConfigured,
  };
}

function getDomain(chainId, verifyingContract) {
  return {
    name: 'U-decide Settlement',
    version: '1',
    chainId: Number(chainId),
    verifyingContract,
  };
}

function inrToTokenUnits(priceInr, inrPerUsdc = Number(process.env.INR_PER_USDC || 100), decimals = 6) {
  const num = Number(priceInr);
  if (!Number.isFinite(num) || num <= 0) throw new Error('Invalid INR price');
  const scale = 10 ** decimals;
  const units = BigInt(Math.max(1, Math.round((num / inrPerUsdc) * scale)));
  return units.toString();
}

function normalizeOffer(offer) {
  const { getAddress } = require('ethers');
  return {
    orderId: String(offer.orderId),
    listingId: String(offer.listingId),
    buyer: getAddress(offer.buyer),
    seller: getAddress(offer.seller),
    amount: String(offer.amount),
    expiry: String(offer.expiry),
    nonce: String(offer.nonce),
  };
}

function verifyOfferSignature({ offer, signature, chainId, verifyingContract }) {
  const { verifyTypedData, TypedDataEncoder, getAddress } = require('ethers');
  const domain = getDomain(chainId, getAddress(verifyingContract));
  const normalized = normalizeOffer(offer);
  const recovered = verifyTypedData(domain, EIP712_TYPES, normalized, signature);
  const offerHash = TypedDataEncoder.hashStruct('Offer', EIP712_TYPES, normalized);
  return {
    valid: recovered.toLowerCase() === normalized.seller.toLowerCase(),
    recovered: recovered.toLowerCase(),
    offerHash: offerHash.toLowerCase(),
    normalized,
    domain,
  };
}

/**
 * Idempotently record a confirmed OrderSettled event in PostgreSQL.
 * Enforces UNIQUE (tx_hash, log_index) so duplicate events or restarts never duplicate orders.
 */
async function recordOrderSettledEvent({
  orderId,
  listingId,
  buyer,
  seller,
  amount,
  offerHash,
  txHash,
  logIndex,
  blockNumber,
  confirmations = 1,
  chainId,
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const normalizedTx = String(txHash).toLowerCase();
    const normalizedOfferHash = offerHash ? String(offerHash).toLowerCase() : null;
    const normalizedBuyer = String(buyer).toLowerCase();
    const normalizedSeller = String(seller).toLowerCase();
    const numericOrderId = Number(orderId);
    const numericListingId = Number(listingId);

    // 1. If this exact (tx_hash, log_index) was already indexed, exit cleanly (idempotent replay)
    const dup = await client.query(
      'SELECT id, status FROM orders WHERE tx_hash = $1 AND log_index = $2 LIMIT 1',
      [normalizedTx, Number(logIndex)]
    );
    if (dup.rows[0]) {
      await client.query(
        'UPDATE orders SET confirmations = GREATEST(confirmations, $1) WHERE id = $2',
        [Number(confirmations), dup.rows[0].id]
      );
      await client.query('COMMIT');
      return { action: 'duplicate_ignored', orderId: dup.rows[0].id };
    }

    // 2. Match existing pending order by order_id or offer_hash
    let orderRow = null;
    if (Number.isSafeInteger(numericOrderId) && numericOrderId > 0) {
      const r = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [numericOrderId]);
      orderRow = r.rows[0] || null;
    }
    if (!orderRow && normalizedOfferHash) {
      const r = await client.query('SELECT * FROM orders WHERE offer_hash = $1 FOR UPDATE', [normalizedOfferHash]);
      orderRow = r.rows[0] || null;
    }

    if (orderRow) {
      await client.query(
        `UPDATE orders
         SET status = 'paid',
             payment_method = 'onchain',
             chain_id = $1,
             tx_hash = $2,
             log_index = $3,
             block_number = $4,
             confirmations = $5,
             offer_hash = COALESCE($6, offer_hash),
             buyer_wallet = $7,
             seller_wallet = $8,
             token_amount = $9,
             failure_reason = NULL,
             confirmed_at = NOW()
         WHERE id = $10`,
        [
          Number(chainId),
          normalizedTx,
          Number(logIndex),
          Number(blockNumber),
          Number(confirmations),
          normalizedOfferHash,
          normalizedBuyer,
          normalizedSeller,
          String(amount),
          orderRow.id,
        ]
      );
    } else {
      // Event arrived before/without a pre-created pending order row: reconstruct safely from signed_offers/listings
      const signed = normalizedOfferHash
        ? (await client.query('SELECT * FROM signed_offers WHERE offer_hash = $1 LIMIT 1', [normalizedOfferHash])).rows[0]
        : null;
      const listing = (await client.query('SELECT id, user_id, price FROM listings WHERE id = $1 LIMIT 1', [numericListingId])).rows[0];
      if (!listing) {
        await client.query('ROLLBACK');
        logger.warn('chain_event_listing_missing', { listingId: numericListingId, txHash: normalizedTx });
        return { action: 'skipped_missing_listing', orderId: null };
      }

      const buyerId = signed?.buyer_id || 0;
      const sellerId = signed?.seller_id || listing.user_id;
      const priceInr = signed?.price_inr || listing.price;

      const ins = await client.query(
        `INSERT INTO orders (
           listing_id, buyer_id, seller_id, amount, status, stripe_session_id,
           payment_method, chain_id, tx_hash, log_index, block_number, confirmations,
           offer_hash, buyer_wallet, seller_wallet, token_amount, confirmed_at
         )
         VALUES ($1, $2, $3, $4, 'paid', $5, 'onchain', $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW())
         ON CONFLICT (tx_hash, log_index) WHERE tx_hash IS NOT NULL AND log_index IS NOT NULL
         DO NOTHING
         RETURNING id`,
        [
          listing.id,
          buyerId,
          sellerId,
          priceInr,
          `onchain:${normalizedTx}`,
          Number(chainId),
          normalizedTx,
          Number(logIndex),
          Number(blockNumber),
          Number(confirmations),
          normalizedOfferHash,
          normalizedBuyer,
          normalizedSeller,
          String(amount),
        ]
      );
      orderRow = ins.rows[0] || null;
    }

    // 3. Mark listing sold & signed offer settled
    await client.query('UPDATE listings SET is_sold = TRUE WHERE id = $1', [numericListingId]);
    if (normalizedOfferHash) {
      await client.query(
        `UPDATE signed_offers SET status = 'settled', order_id = COALESCE(order_id, $1) WHERE offer_hash = $2`,
        [orderRow?.id || null, normalizedOfferHash]
      );
    }

    await client.query('COMMIT');
    await Promise.allSettled([
      cacheDelPattern('listings:list:*'),
      cacheDel(`listings:item:${numericListingId}`),
    ]);

    logger.info('chain_order_settled_indexed', {
      orderId: orderRow?.id || numericOrderId,
      listingId: numericListingId,
      txHash: normalizedTx,
      logIndex: Number(logIndex),
      blockNumber: Number(blockNumber),
    });

    return { action: 'settled', orderId: orderRow?.id || numericOrderId };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

let indexerTimer = null;
let indexerRunning = false;

async function pollChainOnce() {
  const cfg = getChainConfig();
  if (!cfg.indexerEnabled || indexerRunning) return { skipped: true };
  indexerRunning = true;

  try {
    const { JsonRpcProvider, Contract } = require('ethers');
    const provider = new JsonRpcProvider(cfg.rpcUrl, cfg.chainId);
    const contract = new Contract(cfg.contractAddress, SETTLEMENT_ABI, provider);

    const latestBlock = await rpcBreaker.exec(() => provider.getBlockNumber());
    const safeToBlock = latestBlock - cfg.confirmations;
    if (safeToBlock <= 0) return { skipped: true, reason: 'awaiting_confirmations' };

    const stateRes = await pool.query(
      'SELECT last_block FROM chain_indexer_state WHERE id = 1 LIMIT 1'
    );
    let fromBlock = stateRes.rows[0] ? Number(stateRes.rows[0].last_block) + 1 : Math.max(0, safeToBlock - 500);
    if (fromBlock > safeToBlock) return { scanned: 0, latestBlock };

    // Cap each scan chunk to avoid RPC provider block-range limits
    const toBlock = Math.min(safeToBlock, fromBlock + 1000);
    const logs = await rpcBreaker.exec(() => contract.queryFilter(contract.filters.OrderSettled(), fromBlock, toBlock));

    let settledCount = 0;
    for (const log of logs) {
      const args = log.args;
      if (!args) continue;
      const result = await recordOrderSettledEvent({
        orderId: args.orderId,
        listingId: args.listingId,
        buyer: args.buyer,
        seller: args.seller,
        amount: args.amount,
        offerHash: args.offerHash,
        txHash: log.transactionHash,
        logIndex: log.index,
        blockNumber: log.blockNumber,
        confirmations: Math.max(1, latestBlock - log.blockNumber + 1),
        chainId: cfg.chainId,
      });
      if (result.action === 'settled') settledCount += 1;
    }

    await pool.query(
      `INSERT INTO chain_indexer_state (id, chain_id, contract_address, last_block, updated_at)
       VALUES (1, $1, $2, $3, NOW())
       ON CONFLICT (id)
       DO UPDATE SET chain_id = EXCLUDED.chain_id,
                     contract_address = EXCLUDED.contract_address,
                     last_block = EXCLUDED.last_block,
                     updated_at = NOW()`,
      [cfg.chainId, cfg.contractAddress.toLowerCase(), toBlock]
    );

    return { fromBlock, toBlock, logs: logs.length, settledCount };
  } catch (err) {
    logger.warn('chain_indexer_poll_failed', { error: err.message });
    return { error: err.message };
  } finally {
    indexerRunning = false;
  }
}

/**
 * Verify a specific transaction directly from the chain RPC (never trusts frontend status!).
 */
async function verifyTransactionByHash(txHash) {
  const cfg = getChainConfig();
  if (!cfg.isConfigured) {
    return { status: 'unconfigured', message: 'Blockchain RPC is not configured yet' };
  }
  const { JsonRpcProvider, Interface } = require('ethers');
  const provider = new JsonRpcProvider(cfg.rpcUrl, cfg.chainId);
  const iface = new Interface(SETTLEMENT_ABI);

  const [receipt, latestBlock] = await rpcBreaker.exec(() =>
    Promise.all([provider.getTransactionReceipt(txHash), provider.getBlockNumber()])
  );

  if (!receipt) {
    return { status: 'pending', confirmations: 0, txHash };
  }

  const confirmations = Math.max(0, latestBlock - receipt.blockNumber + 1);
  if (receipt.status === 0) {
    await pool.query(
      `UPDATE orders SET status = 'failed', failure_reason = 'Transaction reverted on-chain'
       WHERE tx_hash = $1 AND status != 'paid'`,
      [txHash.toLowerCase()]
    );
    return { status: 'failed', confirmations, txHash, blockNumber: receipt.blockNumber };
  }

  let indexed = 0;
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== cfg.contractAddress.toLowerCase()) continue;
    let parsed;
    try { parsed = iface.parseLog({ topics: log.topics, data: log.data }); } catch { continue; }
    if (parsed?.name !== 'OrderSettled') continue;

    if (confirmations >= cfg.confirmations) {
      await recordOrderSettledEvent({
        orderId: parsed.args.orderId,
        listingId: parsed.args.listingId,
        buyer: parsed.args.buyer,
        seller: parsed.args.seller,
        amount: parsed.args.amount,
        offerHash: parsed.args.offerHash,
        txHash: receipt.hash,
        logIndex: log.index,
        blockNumber: receipt.blockNumber,
        confirmations,
        chainId: cfg.chainId,
      });
      indexed += 1;
    } else {
      await pool.query(
        `UPDATE orders SET confirmations = GREATEST(confirmations, $1), block_number = $2
         WHERE tx_hash = $3 AND status = 'pending'`,
        [confirmations, receipt.blockNumber, txHash.toLowerCase()]
      );
    }
  }

  return {
    status: confirmations >= cfg.confirmations ? 'confirmed' : 'confirming',
    confirmations,
    requiredConfirmations: cfg.confirmations,
    blockNumber: receipt.blockNumber,
    txHash: receipt.hash,
    indexed,
  };
}

function startChainIndexer() {
  const cfg = getChainConfig();
  if (!cfg.indexerEnabled) {
    logger.info('chain_indexer_disabled', {
      note: 'Set CHAIN_RPC_URL and SETTLEMENT_CONTRACT_ADDRESS to enable automatic OrderSettled indexing.',
    });
    return;
  }
  if (indexerTimer) return;
  logger.info('chain_indexer_started', {
    chainId: cfg.chainId,
    contractAddress: cfg.contractAddress,
    confirmations: cfg.confirmations,
    pollIntervalMs: cfg.pollIntervalMs,
  });
  pollChainOnce().catch(() => {});
  indexerTimer = setInterval(() => {
    pollChainOnce().catch(() => {});
  }, cfg.pollIntervalMs);
  if (indexerTimer.unref) indexerTimer.unref();
}

function stopChainIndexer() {
  if (indexerTimer) {
    clearInterval(indexerTimer);
    indexerTimer = null;
  }
}

module.exports = {
  SETTLEMENT_ABI,
  EIP712_TYPES,
  rpcBreaker,
  getChainConfig,
  getDomain,
  inrToTokenUnits,
  verifyOfferSignature,
  recordOrderSettledEvent,
  verifyTransactionByHash,
  pollChainOnce,
  startChainIndexer,
  stopChainIndexer,
};
