import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { formatPrice, isNewListing } from '../lib/format';
import { ImageWithFallback, Badge } from './ui';
import TiltCard from './TiltCard';

export default function ListingCard({ listing }) {
  const { auth, mode } = useAuth();
  const { isInCart, isInWishlist, addToCart, removeFromCart, addToWishlist, removeFromWishlist } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const canQuickAct =
    auth && mode === 'buyer' && !listing.is_sold && String(auth.id) !== String(listing.user_id);

  const inCart = canQuickAct && isInCart(listing.id);
  const inWishlist = canQuickAct && isInWishlist(listing.id);

  // Optimistic instant cart & wishlist updates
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
    <TiltCard maxTilt={6} scale={1.015} className="h-full rounded-2xl">
      <article className="glass group relative flex h-full flex-col overflow-hidden rounded-2xl">
      <Link to={`/listing/${listing.id}`} className="flex flex-1 flex-col">
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--color-surface-mint)]">
          <ImageWithFallback
            src={listing.image_thumb_url || listing.image_url}
            alt={listing.title}
            imgClassName="transition-transform duration-500 ease-out group-hover:scale-105"
          />

          <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
            {listing.category ? (
              <Badge tone="neutral" className="shadow-sm backdrop-blur-sm">
                {listing.category}
              </Badge>
            ) : <span />}

            {listing.is_sold ? (
              <Badge tone="sale" className="bg-white/95 shadow-sm">Sold</Badge>
            ) : isNewListing(listing) ? (
              <Badge tone="solidAmber" className="shadow-sm">New</Badge>
            ) : null}
          </div>
        </div>

        <div className="flex flex-1 flex-col justify-between p-4">
          <div>
            <h3 className="truncate text-[15px] font-bold text-[var(--color-fg)] group-hover:text-[var(--color-accent-deep)] transition-colors">
              {listing.title}
            </h3>
            <p className="mt-1 flex items-center gap-1 truncate text-xs font-medium text-[var(--color-muted)]">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0 text-[var(--color-accent)]/70">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              <span className="truncate">{listing.location || 'Location flexible'}</span>
            </p>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--color-border)]/70 pt-3">
            <span className="font-mono text-base font-semibold text-[var(--color-accent-deep)]">
              {formatPrice(listing.price)}
            </span>
            {!listing.is_sold && (
              <span className="rounded-full bg-[var(--color-amber-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-amber-deep)]">
                Negotiable
              </span>
            )}
          </div>
        </div>
      </Link>

      {canQuickAct && (
        <div className="absolute right-3 bottom-14 flex gap-1.5 opacity-100 sm:opacity-0 transition-opacity duration-200 sm:group-hover:opacity-100">
          <button
            type="button"
            onClick={onCart}
            aria-label={inCart ? 'Remove from cart' : 'Add to cart'}
            title={inCart ? 'In cart' : 'Add to cart'}
            className={`grid h-8 w-8 cursor-pointer place-items-center rounded-full border shadow-sm backdrop-blur transition ${
              inCart
                ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-white'
                : 'border-[var(--color-border)] bg-white/95 text-[var(--color-fg)] hover:border-[var(--color-accent)]'
            }`}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" />
              <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
            </svg>
          </button>
          <button
            type="button"
            onClick={onWishlist}
            aria-label={inWishlist ? 'Remove from saved items' : 'Save for later'}
            title={inWishlist ? 'Saved' : 'Save for later'}
            className={`grid h-8 w-8 cursor-pointer place-items-center rounded-full border shadow-sm backdrop-blur transition ${
              inWishlist
                ? 'border-[var(--color-amber)] bg-[var(--color-amber)] text-white'
                : 'border-[var(--color-border)] bg-white/95 text-[var(--color-fg)] hover:border-[var(--color-amber)]'
            }`}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill={inWishlist ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
            </svg>
          </button>
          <button
            type="button"
            onClick={onMessage}
            aria-label="Message seller"
            title="Bargain & chat"
            className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-[var(--color-border)] bg-white/95 text-[var(--color-accent-deep)] shadow-sm backdrop-blur transition hover:border-[var(--color-accent)]"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
          </button>
        </div>
      )}
      </article>
    </TiltCard>
  );
}
