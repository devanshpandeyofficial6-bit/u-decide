import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { formatPrice, isNewListing } from '../lib/format';
import { ImageWithFallback, Badge } from './ui';

/**
 * Editorial listing card with mathematically nested border radius:
 * Outer radius (18px) = Inner image radius (8px) + Card padding (10px).
 */
export default function ListingCard({ listing }) {
  const { auth, mode } = useAuth();
  const { isInCart, isInWishlist, addToCart, removeFromCart, addToWishlist, removeFromWishlist } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const canQuickAct =
    auth && mode === 'buyer' && !listing.is_sold && String(auth.id) !== String(listing.user_id);

  const inCart = canQuickAct && isInCart(listing.id);
  const inWishlist = canQuickAct && isInWishlist(listing.id);

  const onCart = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (isInCart(listing.id)) {
      removeFromCart(listing.id);
      showToast('Removed from cart');
    } else {
      addToCart(listing.id);
      showToast('Added to cart');
    }
  };

  const onWishlist = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (isInWishlist(listing.id)) {
      removeFromWishlist(listing.id);
      showToast('Removed from saved items');
    } else {
      addToWishlist(listing.id);
      showToast('Saved for later');
    }
  };

  const onMessage = (e) => {
    e.preventDefault();
    e.stopPropagation();
    navigate(`/listing/${listing.id}?focus=chat`);
  };

  return (
    <article className="editorial-card group relative flex h-full flex-col">
      <Link to={`/listing/${listing.id}`} className="flex flex-1 flex-col">
        <div className="editorial-card-media relative aspect-[4/5] w-full bg-[var(--color-surface-mint)]">
          <ImageWithFallback
            src={listing.image_thumb_url || listing.image_url}
            alt={listing.title}
            imgClassName="transition-transform duration-500 ease-out group-hover:scale-[1.04]"
          />

          {/* Top badges & minimal heart (NORA / VELVETIQUE) */}
          <div className="absolute inset-x-2.5 top-2.5 flex items-start justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {listing.is_sold ? (
                <Badge tone="sale" className="bg-[var(--color-card)]/95">Sold</Badge>
              ) : listing.safety_level === 'high' ? (
                <Badge tone="amber" className="bg-[var(--color-card)]/95">Inspect first</Badge>
              ) : isNewListing(listing) ? (
                <Badge tone="solidTeal">New</Badge>
              ) : listing.category ? (
                <Badge tone="neutral">{listing.category}</Badge>
              ) : null}
            </div>

            {canQuickAct && (
              <button
                type="button"
                onClick={onWishlist}
                aria-label={inWishlist ? 'Remove from saved items' : 'Save for later'}
                title={inWishlist ? 'Saved' : 'Save'}
                className={`grid h-7 w-7 cursor-pointer place-items-center rounded-full border transition ${
                  inWishlist
                    ? 'border-[var(--color-amber)] bg-[var(--color-amber)] text-[#FAF7F2]'
                    : 'border-[var(--color-border)] bg-[var(--color-card)]/90 text-[var(--color-fg)]/80 hover:border-[var(--color-fg)]'
                }`}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill={inWishlist ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                </svg>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-1 flex-col justify-between px-1 pt-3 pb-1">
          <div>
            <h3 className="truncate text-sm font-medium text-[var(--color-fg)] transition-colors group-hover:text-[var(--color-accent)]">
              {listing.title}
            </h3>
            <p className="mt-0.5 truncate text-[11px] text-[var(--color-muted)]">
              {listing.location || 'Local pickup or shipping'}
            </p>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--color-border)]/70 pt-2.5">
            <span className="font-mono text-sm font-semibold text-[var(--color-fg)]">
              {formatPrice(listing.price)}
            </span>
            {!listing.is_sold && (
              <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--color-muted)]">
                Make offer
              </span>
            )}
          </div>
        </div>
      </Link>

      {canQuickAct && (
        <div className="mt-1 grid grid-cols-[1fr_auto] gap-1.5 px-0.5 pb-0.5">
          <button
            type="button"
            onClick={onCart}
            className={`cursor-pointer rounded-[4px] py-2 text-[10px] font-semibold uppercase tracking-[0.14em] transition ${
              inCart
                ? 'border border-[var(--color-accent)] bg-[var(--color-mint-soft)] text-[var(--color-accent-deep)]'
                : 'btn-grad'
            }`}
          >
            {inCart ? 'In cart' : 'Add to cart'}
          </button>
          <button
            type="button"
            onClick={onMessage}
            aria-label="Message seller"
            title="Chat & negotiate"
            className="grid w-9 cursor-pointer place-items-center rounded-[4px] border border-[var(--color-border)] text-[var(--color-fg)]/80 transition hover:border-[var(--color-fg)]"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
          </button>
        </div>
      )}
    </article>
  );
}
