import { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { API, apiFetch } from '../lib/api';
import { formatPrice } from '../lib/format';
import {
  PageHeader,
  Button,
  Badge,
  EmptyState,
  ListRowSkeleton,
  ImageWithFallback,
  GradWord,
} from '../components/ui';
import RestrictedNotice, { LoginLink } from '../components/RestrictedNotice';

function CartRow({ listing, forWishlist, onMove, onRemove }) {
  const hasDiscount = Number(listing.effectivePrice) !== Number(listing.price);

  return (
    <div className="glass flex flex-col gap-3 rounded-[18px] p-2.5 sm:flex-row sm:items-center sm:gap-4">
      <Link to={`/listing/${listing.id}`} className="h-16 w-16 shrink-0 overflow-hidden rounded-[8px] bg-[var(--color-surface-mint)]">
        <ImageWithFallback src={listing.image_thumb_url || listing.image_url} alt={listing.title} />
      </Link>
      <div className="min-w-0 flex-1">
        <Link to={`/listing/${listing.id}`} className="block truncate font-semibold text-[var(--color-fg)] hover:text-[var(--color-accent-deep)]">
          {listing.title}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
          {hasDiscount && (
            <span className="font-mono text-xs text-[var(--color-muted)]/65 line-through">
              {formatPrice(listing.price)}
            </span>
          )}
          <span className="font-mono font-bold grad-text">{formatPrice(listing.effectivePrice)}</span>
          {hasDiscount && <Badge tone="amber">Negotiated</Badge>}
        </div>
      </div>
      <div className="flex w-full shrink-0 flex-wrap gap-2 sm:w-auto sm:justify-end">
        <Button variant="outline" size="sm" onClick={() => onMove(listing, forWishlist)}>
          {forWishlist ? 'Move to cart' : 'Save for later'}
        </Button>
        <Button variant="danger" size="sm" onClick={() => onRemove(listing.id, forWishlist)}>
          Remove
        </Button>
      </div>
    </div>
  );
}

export default function Cart() {
  const { isLoggedIn, mode } = useAuth();
  const { cartIds, wishlistIds, setCartIds, setWishlistIds, addToCart, removeFromCart, addToWishlist, removeFromWishlist } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [cartListings, setCartListings] = useState([]);
  const [wishlistListings, setWishlistListings] = useState([]);

  // Single batch endpoint eliminates N+1 requests!
  const loadAll = useCallback(async () => {
    if (!isLoggedIn || mode !== 'buyer') { setLoading(false); return; }
    const combinedIds = [...new Set([...cartIds, ...wishlistIds])];
    if (combinedIds.length === 0) {
      setCartListings([]);
      setWishlistListings([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { listings } = await apiFetch(`${API.listings}/batch`, {
        method: 'POST',
        body: JSON.stringify({ ids: combinedIds }),
      });
      const activeById = new Map(
        (listings || []).filter((l) => !l.is_sold).map((l) => [String(l.id), l])
      );
      const nextCart = cartIds.map((id) => activeById.get(String(id))).filter(Boolean);
      const nextWish = wishlistIds.map((id) => activeById.get(String(id))).filter(Boolean);

      setCartListings(nextCart);
      setWishlistListings(nextWish);
      if (nextCart.length !== cartIds.length) setCartIds(nextCart.map((l) => l.id));
      if (nextWish.length !== wishlistIds.length) setWishlistIds(nextWish.map((l) => l.id));
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn, mode]);

  useEffect(() => { loadAll(); }, [loadAll]);

  // Optimistic move between cart and wishlist
  const handleMove = (listing, fromWishlist) => {
    if (fromWishlist) {
      removeFromWishlist(listing.id);
      addToCart(listing.id);
      setWishlistListings((prev) => prev.filter((l) => l.id !== listing.id));
      setCartListings((prev) => [...prev, listing]);
      showToast('Moved to cart');
    } else {
      removeFromCart(listing.id);
      addToWishlist(listing.id);
      setCartListings((prev) => prev.filter((l) => l.id !== listing.id));
      setWishlistListings((prev) => [...prev, listing]);
      showToast('Saved for later');
    }
  };

  // Optimistic remove
  const handleRemove = (id, fromWishlist) => {
    if (fromWishlist) {
      removeFromWishlist(id);
      setWishlistListings((prev) => prev.filter((l) => l.id !== id));
    } else {
      removeFromCart(id);
      setCartListings((prev) => prev.filter((l) => l.id !== id));
    }
    showToast('Removed');
  };

  if (!isLoggedIn) return <RestrictedNotice>You need to <LoginLink /> to see your cart.</RestrictedNotice>;
  if (mode !== 'buyer') {
    return (
      <RestrictedNotice>
        You’re currently in selling mode. <Link to="/choose-role" className="grad-text font-semibold">Switch to buying</Link> to use your cart.
      </RestrictedNotice>
    );
  }

  const total = cartListings.reduce((sum, l) => sum + Number(l.effectivePrice), 0);

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
      <PageHeader
        eyebrow="Buyer Bag"
        title={<>Your <GradWord>cart</GradWord></>}
        sub="Negotiated prices are automatically applied whenever a seller accepts your offer."
      />

      {loading ? (
        <div className="grid gap-8 lg:grid-cols-2">
          <ListRowSkeleton count={3} />
          <ListRowSkeleton count={2} />
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-2">
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-xl text-[var(--color-fg)]">Cart</h2>
              <Badge tone="teal">{cartListings.length} items</Badge>
            </div>
            {cartListings.length === 0 ? (
              <EmptyState
                title="Your cart is empty"
                description="Add listings you’re ready to buy or negotiate on them first."
                action={<Link to="/browse"><Button>Browse listings</Button></Link>}
              />
            ) : (
              <>
                <div className="space-y-3">
                  {cartListings.map((l) => (
                    <CartRow key={l.id} listing={l} forWishlist={false} onMove={handleMove} onRemove={handleRemove} />
                  ))}
                </div>
                <div className="glass mt-5 rounded-2xl p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <span className="text-sm font-medium text-[var(--color-muted)]">Subtotal</span>
                    <span className="font-mono text-2xl font-bold grad-text">{formatPrice(total)}</span>
                  </div>
                  <Button size="lg" className="w-full" onClick={() => navigate('/checkout-details/cart')}>
                    Proceed to checkout →
                  </Button>
                </div>
              </>
            )}
          </section>

          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-xl text-[var(--color-fg)]">Saved for later</h2>
              <Badge tone="amber">{wishlistListings.length} saved</Badge>
            </div>
            {wishlistListings.length === 0 ? (
              <EmptyState
                title="Nothing saved yet"
                description="Tap the heart icon on any listing to keep track of items you’re watching."
              />
            ) : (
              <div className="space-y-3">
                {wishlistListings.map((l) => (
                  <CartRow key={l.id} listing={l} forWishlist onMove={handleMove} onRemove={handleRemove} />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
