import { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { API, apiFetch } from '../lib/api';
import { formatPrice } from '../lib/format';
import { Button, Spinner, Badge, ImageWithFallback } from '../components/ui';

export default function CheckoutSuccess() {
  const [search] = useSearchParams();
  const { cartIds, wishlistIds, setCartIds, setWishlistIds } = useCart();
  const [status, setStatus] = useState('loading');
  const [listings, setListings] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');
  const sessionId = search.get('session_id');
  const listingId = search.get('listingId');

  useEffect(() => {
    if (!sessionId) { setStatus('missing'); return; }
    (async () => {
      try {
        const { listings: ls } = await apiFetch(`${API.listings}/orders/confirm?session_id=${encodeURIComponent(sessionId)}`);
        setListings(ls || []);
        const paidIds = (ls || []).map((l) => String(l.id));
        setCartIds(cartIds.filter((id) => !paidIds.includes(id)));
        setWishlistIds(wishlistIds.filter((id) => !paidIds.includes(id)));
        setStatus('ok');
      } catch (err) {
        setErrorMsg(err.message);
        setStatus('error');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  return (
    <div className="mx-auto max-w-lg px-5 py-16">
      <div className="glass fade-up rounded-3xl p-8 text-center">
        {status === 'loading' && (
          <>
            <h1 className="font-display text-2xl text-[var(--color-fg)]">Confirming your payment…</h1>
            <p className="mt-2 text-sm text-[var(--color-muted)]">Hold on while we finalize your order.</p>
            <Spinner />
          </>
        )}
        {status === 'missing' && (
          <>
            <Badge tone="amber" className="mb-3">Missing session</Badge>
            <h1 className="font-display text-2xl text-[var(--color-fg)]">No checkout session found</h1>
            <p className="mt-2 text-sm text-[var(--color-muted)]">If you already paid, check your Orders page for confirmation.</p>
            <Link to="/browse" className="mt-6 inline-block"><Button variant="outline">Back to browse</Button></Link>
          </>
        )}
        {status === 'error' && (
          <>
            <Badge tone="sale" className="mb-3">Verification issue</Badge>
            <h1 className="font-display text-2xl text-[var(--color-fg)]">Couldn’t confirm payment</h1>
            <p className="mt-2 text-sm text-[var(--color-muted)]">{errorMsg}</p>
            <Link to={`/listing/${listingId || ''}`} className="mt-6 inline-block"><Button variant="outline">Back to listing</Button></Link>
          </>
        )}
        {status === 'ok' && (
          <>
            <Badge tone="teal" className="mb-3">Confirmed</Badge>
            <h1 className="font-display text-2xl sm:text-3xl text-[var(--color-fg)]">Payment successful</h1>
            <p className="mt-2 text-sm text-[var(--color-muted)]">
              Order confirmed for {listings.length} {listings.length === 1 ? 'item' : 'items'}.
            </p>
            <div className="mt-6 space-y-2.5 text-left">
              {listings.map((l) => (
                <div key={l.id} className="flex items-center gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-mint)]/50 p-2.5">
                  <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-white">
                    <ImageWithFallback src={l.image_thumb_url || l.image_url} alt={l.title} />
                  </div>
                  <Link to={`/listing/${l.id}`} className="flex-1 truncate text-sm font-semibold text-[var(--color-fg)]">{l.title}</Link>
                  <span className="font-mono text-sm font-bold grad-text">{formatPrice(l.price)}</span>
                </div>
              ))}
            </div>
            <Link to="/orders" className="mt-7 inline-block"><Button size="lg">View my orders →</Button></Link>
          </>
        )}
      </div>
    </div>
  );
}
