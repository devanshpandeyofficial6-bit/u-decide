import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { API, apiFetch } from '../lib/api';
import { formatPrice } from '../lib/format';
import { PageHeader, StatCard, EmptyState, ListRowSkeleton, Button, Badge, ImageWithFallback, GradWord } from '../components/ui';
import RestrictedNotice, { LoginLink } from '../components/RestrictedNotice';

function OrderRow({ order, label }) {
  const delivery = label === 'Sold' && order.buyer_name
    ? (order.delivery_method === 'pickup'
        ? `Pickup · ${order.buyer_name} · ${order.buyer_phone || ''} · ${order.pickup_location || ''}`
        : `Ship to · ${order.buyer_name} · ${order.buyer_phone || ''} · ${order.buyer_address || ''}`)
    : null;

  return (
    <Link to={`/listing/${order.listing_id}`} className="glass glass-hover flex items-center gap-4 rounded-2xl p-4">
      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[var(--color-surface-mint)]">
        <ImageWithFallback src={order.image_thumb_url || order.image_url} alt={order.title} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate font-semibold text-[var(--color-fg)]">{order.title}</span>
          <Badge tone={label === 'Sold' ? 'amber' : 'teal'}>{label}</Badge>
        </div>
        <div className="mt-1 font-mono text-sm font-bold grad-text">{formatPrice(order.amount)}</div>
        {delivery && <div className="mt-1 truncate text-xs text-[var(--color-muted)]">{delivery}</div>}
      </div>
      <span className="grad-text shrink-0 text-lg font-bold">→</span>
    </Link>
  );
}

export default function Orders() {
  const { auth, isLoggedIn, mode } = useAuth();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [earnings, setEarnings] = useState(null);
  const [sales, setSales] = useState([]);
  const [purchases, setPurchases] = useState([]);

  useEffect(() => {
    if (!isLoggedIn) { setLoading(false); return; }
    (async () => {
      setLoading(true);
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
        showToast(err.message, true);
      } finally {
        setLoading(false);
      }
    })();
  }, [auth?.id, isLoggedIn, mode, showToast]);

  if (!isLoggedIn) return <RestrictedNotice>You need to <LoginLink /> to see your orders.</RestrictedNotice>;

  return (
    <div className="mx-auto max-w-3xl px-5 py-8 sm:px-8 sm:py-10">
      <PageHeader
        eyebrow={mode === 'seller' ? 'Sales History' : 'Purchases'}
        title={<>Your <GradWord>{mode === 'seller' ? 'sales' : 'orders'}</GradWord></>}
        sub="Complete history of confirmed deals."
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
            <div className="space-y-3">{sales.map((o) => <OrderRow key={o.id} order={o} label="Sold" />)}</div>
          )}
        </>
      ) : purchases.length === 0 ? (
        <EmptyState
          title="No orders yet"
          description="Once you complete checkout on an item, you’ll see full order details here."
          action={<Link to="/browse"><Button>Browse listings</Button></Link>}
        />
      ) : (
        <div className="space-y-3">{purchases.map((o) => <OrderRow key={o.id} order={o} label="Bought" />)}</div>
      )}
    </div>
  );
}
