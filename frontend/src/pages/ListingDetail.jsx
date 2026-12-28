import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { API, apiFetch } from '../lib/api';
import { formatPrice } from '../lib/format';
import { fetchChainConfig, signSellerOfferEip712, connectWallet } from '../lib/web3';
import WalletButton from '../components/WalletButton';
import {
  Button,
  Badge,
  EmptyState,
  ImageWithFallback,
  ListingDetailSkeleton,
} from '../components/ui';

export default function ListingDetail() {
  const { id } = useParams();
  const [search] = useSearchParams();
  const { auth, mode, role } = useAuth();
  const { isInCart, isInWishlist, addToCart, removeFromCart, addToWishlist, removeFromWishlist } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [listing, setListing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [negotiatedPrice, setNegotiatedPrice] = useState(null);
  const [chatFocused, setChatFocused] = useState(false);
  const [chatInView, setChatInView] = useState(false);
  const chatRef = useRef(null);

  const isOwner = Boolean(auth && listing && String(auth.id) === String(listing.user_id));
  const canManage = isOwner || role === 'admin' || role === 'moderator';

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const l = await apiFetch(`${API.listings}/${id}`);
      setListing(l);
      if (auth && String(auth.id) !== String(l.user_id) && mode !== 'seller') {
        try {
          const negotiated = await apiFetch(`${API.listings}/${id}/negotiated-price/${auth.id}`);
          setNegotiatedPrice(Number(negotiated.price));
        } catch {
          setNegotiatedPrice(null);
        }
      }
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id, auth, mode]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (search.get('focus') === 'chat' && chatRef.current) {
      chatRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [search, listing]);

  useEffect(() => {
    const el = chatRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setChatInView(entry.isIntersecting),
      { threshold: 0.01 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [listing]);

  // Optimistic mark as sold (rolls back on error)
  const markSold = async () => {
    const prev = listing;
    setListing((l) => ({ ...l, is_sold: true }));
    try {
      await apiFetch(`${API.listings}/${id}/sold`, { method: 'PATCH' });
      showToast('Listing marked as sold');
    } catch (err) {
      setListing(prev);
      showToast(err.message, true);
    }
  };

  const deleteListing = async () => {
    if (!confirm('Delete this listing permanently? This cannot be undone.')) return;
    try {
      await apiFetch(`${API.listings}/${id}`, { method: 'DELETE' });
      showToast('Listing deleted');
      navigate('/browse');
    } catch (err) {
      showToast(err.message, true);
    }
  };

  if (loading) return <ListingDetailSkeleton />;
  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-16">
        <EmptyState
          title="Could not load listing"
          description={loadError}
          action={<Link to="/browse"><Button variant="outline">Back to browse</Button></Link>}
        />
      </div>
    );
  }
  if (!listing) return null;

  const inCart = isInCart(id);
  const inWishlist = isInWishlist(id);
  const pickupSpots = [listing.pickup_location_1, listing.pickup_location_2, listing.pickup_location_3].filter(Boolean);
  const canBuy = !canManage && !listing.is_sold && auth && mode === 'buyer';

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: listing.title, url: window.location.href });
      } else {
        await navigator.clipboard.writeText(window.location.href);
        showToast('Listing link copied');
      }
    } catch {
      // user dismissed share dialog
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-0 py-0 sm:px-6 sm:py-8 lg:px-8 pb-24 lg:pb-12">
      <div className="grid gap-6 lg:grid-cols-[1.08fr_0.92fr] lg:items-start">
        {/* Leafora-inspired Listing Showcase: Edge-to-edge hero + ambient photo blur + overlapping frosted glass sheet */}
        <article className="fade-up relative">
          {/* Ambient softly blurred glow echoing the listing photo (Leafora depth!) */}
          {listing.image_url && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-4 -z-10 hidden rounded-[36px] opacity-35 blur-3xl sm:block"
              style={{
                backgroundImage: `url(${listing.image_url})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }}
            />
          )}

          {/* Hero photo with floating circular glass actions */}
          <div className="relative aspect-[4/4.2] w-full overflow-hidden bg-[var(--color-surface-mint)] sm:aspect-[4/3.6] sm:rounded-[24px]">
            <ImageWithFallback src={listing.image_url} alt={listing.title} eager />

            {/* Soft bottom vignette so overlapping frosted glass sheet melts naturally */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/45 via-black/15 to-transparent"
            />

            {/* Floating top-left Back circle */}
            <Link
              to="/browse"
              aria-label="Back to catalog"
              className="absolute left-4 top-4 grid h-10 w-10 place-items-center rounded-full border border-white/30 bg-black/28 text-white backdrop-blur-md transition hover:bg-black/42"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </Link>

            {/* Floating top-right Save (Heart) & Share circles */}
            <div className="absolute right-4 top-4 flex items-center gap-2.5">
              {canBuy && (
                <button
                  type="button"
                  onClick={() => {
                    if (inWishlist) { removeFromWishlist(id); showToast('Removed from saved'); }
                    else { addToWishlist(id); showToast('Saved for later'); }
                  }}
                  aria-label={inWishlist ? 'Remove from saved' : 'Save for later'}
                  className={`grid h-10 w-10 cursor-pointer place-items-center rounded-full border backdrop-blur-md transition ${
                    inWishlist
                      ? 'border-[var(--color-amber)] bg-[var(--color-amber)] text-[#3E272F]'
                      : 'border-white/30 bg-black/28 text-white hover:bg-black/42'
                  }`}
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill={inWishlist ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                  </svg>
                </button>
              )}
              <button
                type="button"
                onClick={handleShare}
                aria-label="Share listing"
                className="grid h-10 w-10 cursor-pointer place-items-center rounded-full border border-white/30 bg-black/28 text-white backdrop-blur-md transition hover:bg-black/42"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" />
                  <polyline points="16 6 12 2 8 6" />
                  <line x1="12" y1="2" x2="12" y2="15" />
                </svg>
              </button>
            </div>
          </div>

          {/* Overlapping Translucent Frosted Detail Sheet (genuine backdrop-filter blur over photo) */}
          <div className="leafora-frost relative z-10 mx-3 -mt-12 rounded-[22px] p-4 sm:mx-4 sm:-mt-20 sm:rounded-[24px] sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div className="min-w-0 flex-1">
                <h1 className="break-words font-display text-2xl sm:text-4xl font-medium leading-[1.08] text-[var(--color-fg)]">
                  {listing.title}
                </h1>
                <p className="mt-1 text-xs font-medium uppercase tracking-[0.14em] text-[var(--color-muted)]">
                  {[listing.category, listing.location].filter(Boolean).join('  ·  ') || 'Local marketplace find'}
                </p>
              </div>
              {listing.is_sold ? (
                <Badge tone="sale">Sold</Badge>
              ) : negotiatedPrice != null ? (
                <Badge tone="solidAmber">Agreed price</Badge>
              ) : (
                <Badge tone="teal">Open to offers</Badge>
              )}
            </div>

            <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-[var(--color-fg)]/82">
              {listing.description || 'No description provided. Message the seller directly for details and condition.'}
            </p>

            {/* Calm, non-technical buyer safety notice (shown only on medium/high signals) */}
            {(listing.safety_level === 'medium' || listing.safety_level === 'high') &&
              Array.isArray(listing.safety_reasons) &&
              listing.safety_reasons.length > 0 && (
                <div
                  role="note"
                  className={`mt-4 flex items-start gap-2.5 rounded-[12px] border px-3.5 py-3 text-xs leading-relaxed ${
                    listing.safety_level === 'high'
                      ? 'border-[var(--color-sale)]/30 bg-[var(--color-sale)]/8 text-[var(--color-fg)]'
                      : 'border-[var(--color-amber)]/35 bg-[var(--color-amber-soft)]/55 text-[var(--color-fg)]'
                  }`}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0 text-[var(--color-amber-deep)]">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    <path d="M12 8v4M12 16h.01" />
                  </svg>
                  <div className="min-w-0">
                    <div className="font-semibold">
                      {listing.safety_level === 'high' ? 'Quick reminder before you buy' : 'Helpful safety tip'}
                    </div>
                    <ul className="mt-1 space-y-0.5 text-[var(--color-fg)]/82">
                      {listing.safety_reasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

            {/* 4-column Leafora icon spec strip */}
            <div className="mt-5 grid grid-cols-2 gap-3 border-y border-[var(--color-border)]/80 py-4 sm:grid-cols-4">
              <div className="flex min-w-0 flex-col items-center text-center">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--color-accent)]">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
                <span className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--color-muted)]">Location</span>
                <span className="mt-0.5 max-w-full truncate text-xs font-medium text-[var(--color-fg)]">
                  {listing.location || 'Flexible'}
                </span>
              </div>

              <div className="flex flex-col items-center text-center">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--color-accent)]">
                  <path d="M6 7h12l1 13H5L6 7z" />
                  <path d="M9 7a3 3 0 0 1 6 0" />
                </svg>
                <span className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--color-muted)]">Handoff</span>
                <span className="mt-0.5 text-xs font-medium text-[var(--color-fg)]">
                  {pickupSpots.length > 0 ? 'Pickup / Ship' : 'Delivery'}
                </span>
              </div>

              <div className="flex flex-col items-center text-center">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--color-accent)]">
                  <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                  <line x1="7" y1="7" x2="7.01" y2="7" />
                </svg>
                <span className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--color-muted)]">Pricing</span>
                <span className="mt-0.5 text-xs font-medium text-[var(--color-fg)]">
                  {negotiatedPrice != null ? 'Agreed' : 'Negotiable'}
                </span>
              </div>

              <div className="flex flex-col items-center text-center">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--color-accent)]">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  <path d="M9 12l2 2 4-4" />
                </svg>
                <span className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--color-muted)]">Checkout</span>
                <span className="mt-0.5 text-xs font-medium text-[var(--color-fg)]">Verified</span>
              </div>
            </div>

            {pickupSpots.length > 0 && (
              <div className="mt-4 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-surface-mint)]/60 p-3.5">
                <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--color-muted)]">
                  Seller pickup spots
                </div>
                <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-[var(--color-fg)]/85">
                  {pickupSpots.map((spot) => (
                    <li key={spot} className="flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent)]" />
                      {spot}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Leafora bottom price + primary CTA bar inside the frosted sheet */}
            {canManage ? (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <div className="font-mono text-2xl font-semibold text-[var(--color-fg)]">
                  {formatPrice(listing.price)}
                </div>
                <div className="flex flex-wrap gap-2">
                  {!listing.is_sold && (
                    <Button variant="outline" size="sm" onClick={markSold}>Mark as sold</Button>
                  )}
                  <Button variant="danger" size="sm" onClick={deleteListing}>Delete listing</Button>
                </div>
              </div>
            ) : !listing.is_sold ? (
              !auth ? (
                <div className="mt-5 flex items-center justify-between gap-4">
                  <span className="font-mono text-2xl font-semibold text-[var(--color-fg)]">
                    {formatPrice(listing.price)}
                  </span>
                  <Link to="/login" className="btn-grad rounded-[10px] px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em]">
                    Log in to buy
                  </Link>
                </div>
              ) : mode === 'seller' ? (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                  <span className="font-mono text-2xl font-semibold text-[var(--color-fg)]">
                    {formatPrice(listing.price)}
                  </span>
                  <span className="text-xs text-[var(--color-muted)]">
                    <Link to="/choose-role" className="font-semibold underline underline-offset-4">Switch to buying</Link> to purchase
                  </span>
                </div>
              ) : (
                <div className="mt-5 flex flex-wrap items-center gap-2.5 sm:gap-3">
                  <div className="shrink-0">
                    {negotiatedPrice != null && (
                      <div className="font-mono text-[11px] text-[var(--color-muted)]/70 line-through leading-none">
                        {formatPrice(listing.price)}
                      </div>
                    )}
                    <div className="font-mono text-xl sm:text-2xl font-semibold text-[var(--color-fg)]">
                      {formatPrice(negotiatedPrice ?? listing.price)}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(`/checkout-details/listing/${id}`)}
                    className="btn-grad flex min-w-[140px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[10px] px-4 py-3 text-xs font-semibold uppercase tracking-[0.14em] sm:px-5 sm:tracking-[0.15em]"
                  >
                    <span>Buy now</span>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M6 7h12l1 13H5L6 7z" />
                      <path d="M9 7a3 3 0 0 1 6 0" />
                    </svg>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (inCart) { removeFromCart(id); showToast('Removed from cart'); }
                      else { addToCart(id); showToast('Added to cart'); }
                    }}
                    aria-label={inCart ? 'Remove from cart' : 'Add to cart'}
                    title={inCart ? 'In cart' : 'Add to cart'}
                    className={`grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-[10px] border transition ${
                      inCart
                        ? 'border-[var(--color-accent)] bg-[var(--color-mint-soft)] text-[var(--color-accent-deep)]'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-fg)] hover:border-[var(--color-fg)]'
                    }`}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      {inCart ? (
                        <polyline points="20 6 9 17 4 12" />
                      ) : (
                        <>
                          <circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" />
                          <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                        </>
                      )}
                    </svg>
                  </button>
                </div>
              )
            ) : null}
          </div>
        </article>

        {/* Chat & Bargaining panel */}
        <div
          ref={chatRef}
          onFocus={(e) => {
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
              setChatFocused(true);
            }
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) {
              setChatFocused(false);
            }
          }}
          className="min-w-0 scroll-mt-24 px-3 sm:px-0"
        >
          <ChatPanel
            listing={listing}
            isOwner={isOwner}
            partnerParam={search.get('partner')}
            auth={auth}
            onOfferAccepted={load}
          />
        </div>
      </div>

      {/* Sticky mobile quick-buy bar matching Leafora bottom action bar (hides whenever chat is visible or focused) */}
      {canBuy && !chatFocused && !chatInView && (
        <div className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-3 border-t border-[var(--color-border)] bg-[var(--color-card)]/96 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xl sm:px-5 lg:hidden">
          <div className="min-w-0">
            <div className="text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--color-muted)]">
              {negotiatedPrice != null ? 'Agreed price' : 'Price'}
            </div>
            <div className="truncate font-mono text-lg sm:text-xl font-semibold text-[var(--color-fg)]">
              {formatPrice(negotiatedPrice ?? listing.price)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate(`/checkout-details/listing/${id}`)}
            className="btn-grad flex flex-1 max-w-[200px] sm:max-w-[220px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[10px] px-4 py-3 text-xs font-semibold uppercase tracking-[0.14em] sm:px-5 sm:tracking-[0.15em]"
          >
            <span>Buy now</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 7h12l1 13H5L6 7z" />
              <path d="M9 7a3 3 0 0 1 6 0" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}

function ChatPanel({ listing, isOwner, partnerParam, auth, onOfferAccepted }) {
  const { showToast } = useToast();
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [offerOpen, setOfferOpen] = useState(false);
  const [offerAmount, setOfferAmount] = useState('');
  const [offerHint, setOfferHint] = useState(null);
  const scrollRef = useRef(null);
  const pollRef = useRef(null);

  const partnerId = isOwner ? partnerParam : listing.user_id;
  const myId = auth ? String(auth.id) : null;

  useEffect(() => {
    let cancelled = false;
    apiFetch(`${API.listings}/${listing.id}/offer-hint`)
      .then((hint) => { if (!cancelled) setOfferHint(hint); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [listing.id]);

  const loadMessages = useCallback(async () => {
    if (!auth || !partnerId) return;
    try {
      const msgs = await apiFetch(`${API.chat}/messages/${listing.id}/${myId}/${partnerId}`);
      setMessages((prev) => {
        const pending = prev.filter((m) => m._optimistic && m._status !== 'failed');
        return pending.length > 0 ? [...msgs, ...pending] : msgs;
      });
    } catch {
      // stay quiet on background poll errors
    }
  }, [auth, partnerId, listing.id, myId]);

  useEffect(() => {
    if (!auth || !partnerId) return;
    loadMessages();
    pollRef.current = setInterval(loadMessages, 5000);
    return () => clearInterval(pollRef.current);
  }, [auth, partnerId, loadMessages]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages]);

  if (!auth) {
    return (
      <div className="leafora-frost fade-up rounded-[24px] p-6 sm:p-8">
        <h2 className="font-display text-2xl font-medium text-[var(--color-fg)]">Bargain with the seller</h2>
        <p className="mt-3 text-sm text-[var(--color-muted)]">
          <Link to="/login" className="font-bold grad-text">Log in</Link> to message the seller and send private price offers.
        </p>
      </div>
    );
  }
  if (isOwner && !partnerParam) {
    return (
      <div className="leafora-frost fade-up rounded-[24px] p-6 sm:p-8">
        <h2 className="font-display text-2xl font-medium text-[var(--color-fg)]">Buyer conversations</h2>
        <p className="mt-3 text-sm text-[var(--color-muted)]">
          Reply to interested buyers and accept offers from your{' '}
          <Link to="/messages" className="font-bold grad-text">Messages</Link> inbox.
        </p>
      </div>
    );
  }

  // Optimistic text message sending with automatic rollback on failure
  const sendMessage = async (e) => {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    const tempId = `temp-${Date.now()}`;
    const optimistic = {
      _id: tempId,
      senderId: myId,
      receiverId: String(partnerId),
      text: value,
      type: 'text',
      _optimistic: true,
    };

    setText('');
    setMessages((prev) => [...prev, optimistic]);

    try {
      const saved = await apiFetch(`${API.chat}/messages`, {
        method: 'POST',
        idempotent: true,
        body: JSON.stringify({
          listingId: String(listing.id),
          receiverId: String(partnerId),
          text: value,
        }),
      });
      setMessages((prev) => prev.map((m) => (m._id === tempId ? saved : m)));
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m._id !== tempId));
      setText(value);
      showToast(err.message, true);
    }
  };

  // Optimistic offer message sending
  const sendOffer = async (e) => {
    e.preventDefault();
    const numeric = Number(offerAmount);
    if (!numeric || numeric <= 0) return;

    const tempId = `temp-offer-${Date.now()}`;
    const optimistic = {
      _id: tempId,
      senderId: myId,
      receiverId: String(partnerId),
      text: `Offered ${formatPrice(numeric)}`,
      type: 'offer',
      amount: numeric,
      status: 'pending',
      _optimistic: true,
    };

    setOfferAmount('');
    setOfferOpen(false);
    setMessages((prev) => [...prev, optimistic]);

    try {
      const saved = await apiFetch(`${API.chat}/messages`, {
        method: 'POST',
        idempotent: true,
        body: JSON.stringify({
          listingId: String(listing.id),
          receiverId: String(partnerId),
          text: `Offered ${formatPrice(numeric)}`,
          type: 'offer',
          amount: numeric,
        }),
      });
      setMessages((prev) => prev.map((m) => (m._id === tempId ? saved : m)));
      showToast('Offer sent to seller');
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m._id !== tempId));
      showToast(err.message, true);
    }
  };

  // Optimistic offer accept / reject with rollback + optional gasless EIP-712 signature
  const respondToOffer = async (messageId, status, buyerId, amount) => {
    const previous = messages;
    setMessages((prev) => prev.map((m) => (m._id === messageId ? { ...m, status } : m)));

    try {
      await apiFetch(`${API.chat}/messages/${messageId}/respond`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (status === 'accepted') {
        await apiFetch(`${API.listings}/${listing.id}/negotiated-price`, {
          method: 'POST',
          idempotent: true,
          body: JSON.stringify({ buyerId, price: amount }),
        });
        showToast(`Offer accepted. Buyer now sees ${formatPrice(amount)}`);
        onOfferAccepted?.();
      } else {
        showToast('Offer declined');
      }
    } catch (err) {
      setMessages(previous);
      showToast(err.message, true);
    }
  };

  // Gasless EIP-712 off-chain signature (zero gas during bargaining!)
  const signAcceptedOffer = async (buyerId, amount) => {
    try {
      const sellerWallet = auth?.wallet_address || await connectWallet();
      const { users } = await apiFetch(`${API.users}/batch`, {
        method: 'POST',
        body: JSON.stringify({ ids: [Number(buyerId)] }),
      });
      const buyerWallet = users?.[0]?.wallet_address;
      if (!buyerWallet) {
        showToast('Ask the buyer to connect their wallet first so you can bind the signed offer.', true);
        return;
      }

      const chainCfg = await fetchChainConfig();
      const prepared = await apiFetch(`${API.listings}/chain/offers/prepare`, {
        method: 'POST',
        body: JSON.stringify({
          listingId: listing.id,
          buyerId: Number(buyerId),
          priceInr: Number(amount),
          buyerWallet,
          sellerWallet,
        }),
      });

      const { signature } = await signSellerOfferEip712({
        domain: prepared.domain,
        types: prepared.types,
        offer: prepared.offer,
        chainId: prepared.chainId,
      });

      await apiFetch(`${API.listings}/chain/offers`, {
        method: 'POST',
        idempotent: true,
        body: JSON.stringify({
          listingId: listing.id,
          buyerId: Number(buyerId),
          priceInr: Number(amount),
          chainId: prepared.chainId,
          contractAddress: prepared.contractAddress,
          offer: prepared.offer,
          signature,
        }),
      });
      showToast('Price confirmed and ready for checkout.');
    } catch (err) {
      showToast(err.message, true);
    }
  };

  // Seller quick counteroffer reply right inside chat
  const sendCounterReply = async (counterPrice) => {
    if (!auth || !partnerId || !counterPrice) return;
    const replyText = `Thanks for the offer! I could do ${formatPrice(counterPrice)} if that works for you.`;
    const tempId = `tmp-${Date.now()}`;
    const optimistic = {
      _id: tempId,
      listingId: String(listing.id),
      senderId: myId,
      receiverId: String(partnerId),
      text: replyText,
      type: 'text',
      createdAt: new Date().toISOString(),
      _optimistic: true,
    };
    setMessages((prev) => [...prev, optimistic]);
    try {
      const saved = await apiFetch(`${API.chat}/messages`, {
        method: 'POST',
        idempotent: true,
        body: JSON.stringify({ listingId: listing.id, receiverId: partnerId, text: replyText }),
      });
      setMessages((prev) => prev.map((m) => (m._id === tempId ? saved : m)));
      showToast('Counteroffer sent');
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m._id !== tempId));
      showToast(err.message, true);
    }
  };

  // Show a calm thread-level safety banner only if any message triggered Scam Guard
  const flaggedMessage = [...messages].reverse().find((m) => m.safetyLevel && m.safetyLevel !== 'none');

  return (
    <div className="leafora-frost fade-up flex h-[65dvh] min-h-[380px] max-h-[540px] flex-col overflow-hidden rounded-[24px] lg:h-[560px]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-surface-mint)]/55 px-4 py-3 sm:px-6 sm:py-4">
        <div className="min-w-0">
          <h2 className="truncate font-display text-lg text-[var(--color-fg)]">
            {isOwner ? 'Reply to buyer' : 'Message & bargain'}
          </h2>
          <p className="text-[11px] font-medium text-[var(--color-muted)]">Private 1-on-1 negotiation</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <WalletButton size="xs" />
          <Badge tone="teal">Live</Badge>
        </div>
      </div>

      {flaggedMessage && (
        <div
          role="note"
          className={`flex items-start gap-2 border-b px-4 py-2.5 text-xs ${
            flaggedMessage.safetyLevel === 'high'
              ? 'border-[var(--color-sale)]/25 bg-[var(--color-sale)]/10 text-[var(--color-fg)]'
              : 'border-[var(--color-amber)]/30 bg-[var(--color-amber-soft)]/70 text-[var(--color-fg)]'
          }`}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="mt-0.5 shrink-0 text-[var(--color-amber-deep)]">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            <path d="M12 8v4M12 16h.01" />
          </svg>
          <div className="min-w-0 leading-snug">
            <span className="font-semibold">Safety reminder: </span>
            {flaggedMessage.safetyReasons?.[0] || 'Keep payments and offer confirmations inside U-decide.'}
          </div>
        </div>
      )}

      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
        {messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <p className="text-sm font-semibold text-[var(--color-fg)]/75">Start the conversation</p>
            <p className="mt-1 max-w-[220px] text-xs text-[var(--color-muted)]">
              Ask about condition, pickup times, or tap Offer to propose a price.
            </p>
          </div>
        )}
        {messages.map((m) =>
          m.type === 'offer' ? (
            <OfferBubble
              key={m._id}
              m={m}
              mine={String(m.senderId) === myId}
              isOwner={isOwner}
              askingPrice={Number(listing.price)}
              onRespond={respondToOffer}
              onCounter={sendCounterReply}
              onSignOffer={signAcceptedOffer}
            />
          ) : (
            <div key={m._id} className="space-y-1">
              <div
                className={`max-w-[85%] break-words rounded-2xl px-4 py-2.5 text-sm shadow-xs transition-opacity sm:max-w-[82%] ${
                  m._optimistic ? 'opacity-70' : 'opacity-100'
                } ${
                  String(m.senderId) === myId
                    ? 'ml-auto rounded-br-sm bg-[var(--color-btn-bg)] text-[var(--color-btn-fg)]'
                    : 'mr-auto rounded-bl-sm border border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-fg)]'
                }`}
              >
                {m.text}
              </div>
              {m.safetyLevel && m.safetyLevel !== 'none' && String(m.senderId) !== myId && (
                <div className="mr-auto max-w-[82%] px-1 text-[11px] font-medium text-[var(--color-amber-deep)]">
                  {m.safetyReasons?.[0] || 'Reminder: inspect in person and keep payments inside U-decide.'}
                </div>
              )}
            </div>
          )
        )}
      </div>

      {offerOpen && (
        <div className="space-y-2 border-t border-[var(--color-border)] bg-[var(--color-amber-soft)]/45 px-4 py-3">
          {offerHint && offerHint.chips?.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--color-muted)]">
                <span className="font-semibold uppercase tracking-[0.1em] text-[var(--color-fg)]/80">
                  Suggested offer
                </span>
                <span className="font-mono">
                  {formatPrice(offerHint.low)} to {formatPrice(offerHint.high)}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {offerHint.chips.map((amt) => {
                  const selected = Number(offerAmount) === amt;
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setOfferAmount(String(amt))}
                      className={`cursor-pointer rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold transition ${
                        selected
                          ? 'border-[var(--color-accent)] bg-[var(--color-btn-bg)] text-[var(--color-btn-fg)]'
                          : 'border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-fg)] hover:border-[var(--color-accent)]'
                      }`}
                    >
                      {formatPrice(amt)}
                    </button>
                  );
                })}
              </div>
              {offerHint.tip && (
                <p className="text-[11px] leading-snug text-[var(--color-muted)]">{offerHint.tip}</p>
              )}
            </div>
          )}
          <form onSubmit={sendOffer} className="flex gap-2">
            <input
              type="number"
              min="1"
              step="1"
              placeholder="Your offer (₹)"
              value={offerAmount}
              onChange={(e) => setOfferAmount(e.target.value)}
              className="flex-1 rounded-xl border border-[var(--color-amber)]/35 bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-fg)] outline-none focus:border-[var(--color-amber)]"
            />
            <Button variant="amber" size="sm" type="submit">Send offer</Button>
          </form>
        </div>
      )}

      <form onSubmit={sendMessage} className="flex items-center gap-2 border-t border-[var(--color-border)] bg-[var(--color-card)]/85 px-3 py-3 sm:px-4 sm:py-3.5">
        <input
          type="text"
          placeholder="Write a message…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="min-w-0 flex-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2.5 text-sm outline-none focus:border-[var(--color-accent)] sm:px-3.5"
        />
        {!isOwner && (
          <Button
            type="button"
            variant={offerOpen ? 'amber' : 'outline'}
            size="sm"
            title="Make an offer"
            className="shrink-0"
            onClick={() => setOfferOpen((v) => !v)}
          >
            Offer
          </Button>
        )}
        <Button type="submit" size="sm" className="shrink-0">Send</Button>
      </form>
    </div>
  );
}

function OfferBubble({ m, mine, isOwner, askingPrice, onRespond, onCounter, onSignOffer }) {
  const [counterOpen, setCounterOpen] = useState(false);
  const canRespond = isOwner && !mine && m.status === 'pending';
  const canSign = isOwner && !mine && m.status === 'accepted' && onSignOffer;

  // Smart seller counteroffer chips (midpoint and ~5% below asking)
  const counterChips = (() => {
    if (!canRespond || !askingPrice || m.amount >= askingPrice) return [];
    const roundNice = (n) => (n < 500 ? Math.round(n / 10) * 10 : n < 5000 ? Math.round(n / 50) * 50 : Math.round(n / 100) * 100);
    const mid = roundNice((m.amount + askingPrice) / 2);
    const firm = roundNice(askingPrice * 0.95);
    return [...new Set([mid, firm].filter((v) => v > m.amount && v <= askingPrice))];
  })();

  return (
    <div
      className={`max-w-[82%] rounded-2xl border p-3.5 text-sm ${
        m._optimistic ? 'opacity-70' : 'opacity-100'
      } ${
        mine
          ? 'ml-auto border-[var(--color-amber)]/35 bg-[var(--color-amber-soft)]/80'
          : 'mr-auto border-[var(--color-mint)]/80 bg-[var(--color-surface-mint)]'
      }`}
    >
      <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--color-muted)]">
        {mine ? 'Your offer' : 'Buyer offer'}
      </div>
      <div className="mt-0.5 font-mono text-lg font-bold text-[var(--color-amber-deep)]">
        {formatPrice(m.amount)}
      </div>
      {canRespond ? (
        <div className="mt-2.5 space-y-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onRespond(m._id, 'accepted', m.senderId, m.amount)}
              className="cursor-pointer rounded-full bg-[var(--color-btn-bg)] px-3 py-1 text-xs font-semibold text-[var(--color-btn-fg)] transition hover:opacity-90"
            >
              Accept
            </button>
            {counterChips.length > 0 && onCounter && (
              <button
                type="button"
                onClick={() => setCounterOpen((v) => !v)}
                className="cursor-pointer rounded-full border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-1 text-xs font-semibold text-[var(--color-fg)] transition hover:border-[var(--color-accent)]"
              >
                Counter
              </button>
            )}
            <button
              type="button"
              onClick={() => onRespond(m._id, 'rejected', m.senderId, m.amount)}
              className="cursor-pointer rounded-full border border-[var(--color-sale)]/30 bg-[var(--color-card)] px-3 py-1 text-xs font-semibold text-[var(--color-sale)] transition hover:bg-[var(--color-sale)]/10"
            >
              Decline
            </button>
          </div>
          {counterOpen && counterChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[11px] text-[var(--color-muted)]">Reply with:</span>
              {counterChips.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => { setCounterOpen(false); onCounter(amt); }}
                  className="cursor-pointer rounded-full border border-[var(--color-accent)]/35 bg-[var(--color-card)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--color-accent-deep)] transition hover:border-[var(--color-accent)]"
                >
                  {formatPrice(amt)}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <span className="inline-block text-xs font-semibold capitalize text-[var(--color-muted)]">
            {m._optimistic ? 'Sending…' : m.status}
          </span>
          {canSign && (
            <button
              type="button"
              onClick={() => onSignOffer(m.senderId, m.amount)}
              className="cursor-pointer rounded-full border border-[var(--color-accent)]/35 bg-[var(--color-card)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--color-accent-deep)] transition hover:border-[var(--color-accent)]"
              title="Confirm this agreed price for checkout at no fee"
            >
              Confirm offer
            </button>
          )}
        </div>
      )}
    </div>
  );
}
