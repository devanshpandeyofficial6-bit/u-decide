import { useEffect, useState, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { API, apiFetch } from '../lib/api';
import { formatPrice } from '../lib/format';
import { fetchChainConfig, getExplorerTxUrl, shortAddress } from '../lib/web3';
import { PageHeader, StatCard, EmptyState, ListRowSkeleton, Button, Badge, ImageWithFallback, GradWord } from '../components/ui';
import RestrictedNotice, { LoginLink } from '../components/RestrictedNotice';

function StatusBadge({ status }) {
  if (status === 'pending') return <Badge tone="amber">Pending</Badge>;
  if (status === 'failed') return <Badge tone="sale">Failed / Reverted</Badge>;
  return <Badge tone="teal">Confirmed</Badge>;
}

function OrderRow({ order, label, explorerUrl }) {
  const isOnChain = order.payment_method === 'onchain' && order.tx_hash;
  const txUrl = isOnChain ? getExplorerTxUrl(explorerUrl, order.tx_hash, order.chain_id) : null;
  const delivery = label === 'Sold' && order.buyer_name
    ? (order.delivery_method === 'pickup'
        ? `Pickup · ${order.buyer_name} · ${order.buyer_phone || ''} · ${order.pickup_location || ''}`
        : `Ship to · ${order.buyer_name} · ${order.buyer_phone || ''} · ${order.buyer_address || ''}`)
    : null;

  return (
    <div className="glass glass-hover flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:gap-4">
      <Link to={`/listing/${order.listing_id}`} className="flex min-w-0 flex-1 items-center gap-4">
        <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[var(--color-surface-mint)]">
          <ImageWithFallback src={order.image_thumb_url || order.image_url} alt={order.title} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate font-semibold text-[var(--color-fg)]">{order.title}</span>
            <Badge tone={label === 'Sold' ? 'amber' : 'teal'}>{label}</Badge>
            <StatusBadge status={order.status} />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-mono text-sm font-bold grad-text">{formatPrice(order.amount)}</span>
            {isOnChain && (
              <span className="font-mono text-[11px] text-[var(--color-muted)]">
                On-chain{order.confirmations > 0 ? ` · ${order.confirmations} conf` : ''}
              </span>
            )}
          </div>
          {order.status === 'failed' && order.failure_reason && (
            <div className="mt-1 text-xs font-medium text-[var(--color-sale)]">{order.failure_reason}</div>
          )}
          {delivery && <div className="mt-1 truncate text-xs text-[var(--color-muted)]">{delivery}</div>}
        </div>
      </Link>

      <div className="flex shrink-0 items-center justify-end gap-2">
        {txUrl && (
          <a
            href={txUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-full border border-[var(--color-accent)]/30 bg-[var(--color-mint-soft)] px-3 py-1.5 font-mono text-[11px] font-bold text-[var(--color-accent-deep)] transition hover:border-[var(--color-accent)]"
            title={`View transaction ${order.tx_hash}`}
          >
            {shortAddress(order.tx_hash)} ↗
          </a>
        )}
        <Link to={`/listing/${order.listing_id}`} className="grad-text text-lg font-bold">→</Link>
      </div>
    </div>
  );
}

export default function Orders() {
  const { auth, isLoggedIn, mode } = useAuth();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [earnings, setEarnings] = useState(null);
  const [sales, setSales] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [explorerUrl, setExplorerUrl] = useState(import.meta.env.VITE_CHAIN_EXPLORER_URL || '');
  const pollRef = useRef(null);

  const loadOrders = useCallback(async ({ silent = false } = {}) => {
    if (!isLoggedIn || !auth?.id) { setLoading(false); return; }
    if (!silent) setLoading(true);
    try {
      if (mode === 'seller') {
        const [e, s] = await Promise.all([
          apiFetch(`${API.listings}/orders/earnings/${auth.id}`),
          apiFetch(`${API.listings}/orders/selling/${auth.id}`),
        ]);
        setEarnings(e);
        setSales(s || []);
      } else {
        const p = await apiFetch(`${API.listings}/orders/mine/${auth.id}`);
        setPurchases(p || []);
      }
    } catch (err) {
      if (!silent) showToast(err.message, true);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [auth?.id, isLoggedIn, mode, showToast]);

  useEffect(() => {
    loadOrders();
    fetchChainConfig()
      .then((cfg) => { if (cfg?.explorerUrl) setExplorerUrl(cfg.explorerUrl); })
      .catch(() => {});
  }, [loadOrders]);

  // Live poll while any on-chain order is pending (never trusts frontend — asks backend RPC verifier!)
  useEffect(() => {
    const active = mode === 'seller' ? sales : purchases;
    const pendingTxs = [...new Set(
      active
        .filter((o) => o.payment_method === 'onchain' && o.status === 'pending' && o.tx_hash)
        .map((o) => o.tx_hash)
    )];
    if (pendingTxs.length === 0) {
      if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
      return;
    }

    pollRef.current = setInterval(async () => {
      await Promise.allSettled(
        pendingTxs.map((txHash) => apiFetch(`${API.listings}/chain/tx/${txHash}/sync`, { method: 'POST' }))
      );
      await loadOrders({ silent: true });
    }, 6000);

    return () => {
      if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    };
  }, [mode, sales, purchases, loadOrders]);

  if (!isLoggedIn) return <RestrictedNotice>You need to <LoginLink /> to see your orders.</RestrictedNotice>;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-8 sm:py-10">
      <PageHeader
        eyebrow={mode === 'seller' ? 'Sales History' : 'Purchases'}
        title={<>Your <GradWord>{mode === 'seller' ? 'sales' : 'orders'}</GradWord></>}
        sub="Live status synced directly from confirmed payments and on-chain receipts."
      />

      {loading ? (
        <ListRowSkeleton count={3} />
      ) : mode === 'seller' ? (
        <>
          {earnings && (
            <div className="mb-8 grid grid-cols-2 gap-4 sm:max-w-md">
              <StatCard label="Total earned" value={formatPrice(earnings.total)} tone="teal" />
              <StatCard label="Items sold" value={earnings.count} tone="amber" />
            </div>
          )}
          {sales.length === 0 ? (
            <EmptyState
              title="No completed sales yet"
              description="Accepted offers and buyer checkouts will appear here automatically."
              action={<Link to="/sell"><Button variant="amber">Post a listing</Button></Link>}
            />
          ) : (
            <div className="space-y-3">
              {sales.map((o) => <OrderRow key={o.id} order={o} label="Sold" explorerUrl={explorerUrl} />)}
            </div>
          )}
        </>
      ) : purchases.length === 0 ? (
        <EmptyState
          title="No orders yet"
          description="Once you complete checkout on an item, you’ll see full order details and receipts here."
          action={<Link to="/browse"><Button>Browse listings</Button></Link>}
        />
      ) : (
        <div className="space-y-3">
          {purchases.map((o) => <OrderRow key={o.id} order={o} label="Bought" explorerUrl={explorerUrl} />)}
        </div>
      )}
    </div>
  );
}
