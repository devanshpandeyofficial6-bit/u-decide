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

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8 pb-28 lg:pb-10">
      <div className="mb-5">
        <Link
          to="/browse"
          className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-[var(--color-muted)] transition hover:text-[var(--color-accent)]"
        >
          ← Back to browse
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr] lg:items-start">
        {/* Listing detail card */}
        <div className="glass fade-up relative overflow-hidden rounded-3xl p-5 sm:p-8">
          <div className="relative mb-6 aspect-[16/10] w-full overflow-hidden rounded-2xl bg-[var(--color-surface-mint)]">
            <ImageWithFallback src={listing.image_url} alt={listing.title} eager />
          </div>

          <div className="flex flex-wrap items-center gap-2 mb-3">
            {listing.category && <Badge tone="teal">{listing.category}</Badge>}
            {listing.is_sold ? (
              <Badge tone="sale">Sold</Badge>
            ) : (
              <Badge tone="amber">Open to offers</Badge>
            )}
          </div>

          <h1 className="font-display text-2xl sm:text-3xl text-[var(--color-fg)] leading-tight">
            {listing.title}
          </h1>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            {negotiatedPrice != null ? (
              <>
                <span className="font-mono text-lg text-[var(--color-muted)]/60 line-through sm:text-xl">
                  {formatPrice(listing.price)}
                </span>
                <span className="font-mono text-2xl font-bold amber-text sm:text-3xl">
                  {formatPrice(negotiatedPrice)}
                </span>
                <Badge tone="solidAmber">Your agreed price</Badge>
              </>
            ) : (
              <span className="font-mono text-2xl font-bold grad-text sm:text-3xl">
                {formatPrice(listing.price)}
              </span>
            )}
          </div>

          <p className="mt-2.5 flex items-center gap-1.5 text-sm font-medium text-[var(--color-muted)]">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-[var(--color-accent)]">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
            {listing.location || 'Location not specified'}
          </p>

          <div className="mt-5 border-t border-[var(--color-border)] pt-5">
            <h2 className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-[var(--color-muted)]">Description</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--color-fg)]/85 sm:text-base">
              {listing.description || 'No description provided.'}
            </p>
          </div>

          {pickupSpots.length > 0 && (
            <div className="mt-5 rounded-2xl border border-[var(--color-mint)]/70 bg-[var(--color-surface-mint)]/75 p-4">
              <div className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--color-accent-deep)]">
                Seller pickup spots
              </div>
              <ul className="mt-2 space-y-1 text-sm text-[var(--color-fg)]/85">
                {pickupSpots.map((spot) => (
                  <li key={spot} className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-amber)]" />
                    {spot}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {canManage ? (
            <div className="mt-6 border-t border-[var(--color-border)] pt-5">
              <p className="mb-4 text-xs text-[var(--color-muted)]">
                {isOwner
                  ? 'You own this listing, so seller management tools stay available in either mode.'
                  : 'Moderator / admin management tools.'}
              </p>
              <div className="flex flex-wrap gap-3">
                {!listing.is_sold && (
                  <Button variant="outline" onClick={markSold}>Mark as sold</Button>
                )}
                <Button variant="danger" onClick={deleteListing}>Delete listing</Button>
              </div>
            </div>
          ) : !listing.is_sold ? (
            !auth ? (
              <p className="mt-6 text-sm text-[var(--color-muted)]">
                <Link to="/login" className="font-bold grad-text">Log in</Link> to buy or negotiate on this listing.
              </p>
            ) : mode === 'seller' ? (
              <p className="mt-6 text-sm text-[var(--color-muted)]">
                You’re in selling mode. <Link to="/choose-role" className="font-bold grad-text">Switch to buying</Link> to purchase this item.
              </p>
            ) : (
              <div className="mt-6 flex flex-wrap gap-3">
                <Button onClick={() => navigate(`/checkout-details/listing/${id}`)}>Buy now</Button>
                <Button
                  variant={inCart ? 'mint' : 'outline'}
                  onClick={() => {
                    if (inCart) { removeFromCart(id); showToast('Removed from cart'); }
                    else { addToCart(id); showToast('Added to cart'); }
                  }}
                >
                  {inCart ? '✓ In cart' : 'Add to cart'}
                </Button>
                <Button
                  variant={inWishlist ? 'amber' : 'outline'}
                  onClick={() => {
                    if (inWishlist) { removeFromWishlist(id); showToast('Removed from saved'); }
                    else { addToWishlist(id); showToast('Saved for later'); }
                  }}
                >
                  {inWishlist ? '★ Saved' : '☆ Save'}
                </Button>
              </div>
            )
          ) : null}
        </div>

        {/* Chat & Bargaining panel */}
        <div ref={chatRef}>
          <ChatPanel
            listing={listing}
            isOwner={isOwner}
            partnerParam={search.get('partner')}
            auth={auth}
            onOfferAccepted={load}
          />
        </div>
      </div>

      {/* Sticky mobile quick-buy bar with iPhone safe-area inset */}
      {!canManage && !listing.is_sold && auth && mode === 'buyer' && (
        <div className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-3 border-t border-[var(--color-border)] bg-[var(--color-card)]/96 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
              {negotiatedPrice != null ? 'Your offer' : 'Price'}
            </div>
            <div className="font-mono text-lg font-bold grad-text">
              {formatPrice(negotiatedPrice ?? listing.price)}
            </div>
          </div>
          <Button onClick={() => navigate(`/checkout-details/listing/${id}`)}>Buy now</Button>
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
  const scrollRef = useRef(null);
  const pollRef = useRef(null);

  const partnerId = isOwner ? partnerParam : listing.user_id;
  const myId = auth ? String(auth.id) : null;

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
      <div className="glass fade-up rounded-3xl p-6 sm:p-8">
        <h2 className="font-display text-lg text-[var(--color-fg)]">Bargain with the seller</h2>
        <p className="mt-3 text-sm text-[var(--color-muted)]">
          <Link to="/login" className="font-bold grad-text">Log in</Link> to message the seller and send private price offers.
        </p>
      </div>
    );
  }
  if (isOwner && !partnerParam) {
    return (
      <div className="glass fade-up rounded-3xl p-6 sm:p-8">
        <h2 className="font-display text-lg text-[var(--color-fg)]">Buyer conversations</h2>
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
      showToast(`Signed offer ready (${chainCfg.chainName}, zero gas paid)`);
    } catch (err) {
      showToast(err.message, true);
    }
  };

  return (
    <div className="glass fade-up flex h-[65dvh] min-h-[380px] max-h-[540px] flex-col overflow-hidden rounded-3xl lg:h-[540px]">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-surface-mint)]/55 px-4 py-3.5 sm:px-6 sm:py-4">
        <div className="min-w-0">
          <h2 className="font-display text-lg text-[var(--color-fg)]">
            {isOwner ? 'Reply to buyer' : 'Message & bargain'}
          </h2>
          <p className="text-[11px] font-medium text-[var(--color-muted)]">Private 1-on-1 negotiation</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <WalletButton size="xs" />
          <Badge tone="teal">Live</Badge>
        </div>
      </div>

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
              onRespond={respondToOffer}
              onSignOffer={signAcceptedOffer}
            />
          ) : (
            <div
              key={m._id}
              className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm shadow-xs transition-opacity ${
                m._optimistic ? 'opacity-70' : 'opacity-100'
              } ${
                String(m.senderId) === myId
                  ? 'ml-auto rounded-br-sm bg-[var(--color-accent)] text-white'
                  : 'mr-auto rounded-bl-sm border border-[var(--color-border)] bg-white text-[var(--color-fg)]'
              }`}
            >
              {m.text}
            </div>
          )
        )}
      </div>

      {offerOpen && (
        <form onSubmit={sendOffer} className="flex gap-2 border-t border-[var(--color-border)] bg-[var(--color-amber-soft)]/50 px-4 py-3">
          <input
            type="number"
            min="1"
            step="1"
            placeholder="Your offer (₹)"
            value={offerAmount}
            onChange={(e) => setOfferAmount(e.target.value)}
            className="flex-1 rounded-xl border border-[var(--color-amber)]/35 bg-white px-3 py-2 text-sm text-[var(--color-fg)] outline-none focus:border-[var(--color-amber)]"
          />
          <Button variant="amber" size="sm" type="submit">Send offer</Button>
        </form>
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

function OfferBubble({ m, mine, isOwner, onRespond, onSignOffer }) {
  const canRespond = isOwner && !mine && m.status === 'pending';
  const canSign = isOwner && !mine && m.status === 'accepted' && onSignOffer;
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
        <div className="mt-2.5 flex gap-2">
          <button
            type="button"
            onClick={() => onRespond(m._id, 'accepted', m.senderId, m.amount)}
            className="cursor-pointer rounded-full bg-[var(--color-accent)] px-3 py-1 text-xs font-semibold text-white transition hover:bg-[var(--color-accent-deep)]"
          >
            Accept
          </button>
          <button
            type="button"
            onClick={() => onRespond(m._id, 'rejected', m.senderId, m.amount)}
            className="cursor-pointer rounded-full border border-[var(--color-sale)]/30 bg-white px-3 py-1 text-xs font-semibold text-[var(--color-sale)] transition hover:bg-[var(--color-sale)]/10"
          >
            Decline
          </button>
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
              title="Sign a typed EIP-712 offer off-chain (zero gas fee)"
            >
              Sign offer (0 gas)
            </button>
          )}
        </div>
      )}
    </div>
  );
}
