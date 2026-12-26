import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { API, apiFetch } from '../lib/api';
import { formatPrice } from '../lib/format';
import {
  fetchChainConfig,
  getTokenStatus,
  claimMockUsdcFaucet,
  executePayBatch,
} from '../lib/web3';
import WalletButton from '../components/WalletButton';
import {
  Field,
  Input,
  Textarea,
  Select,
  Button,
  ErrorText,
  EmptyState,
  ListRowSkeleton,
  ImageWithFallback,
  GradWord,
  Badge,
} from '../components/ui';
import RestrictedNotice, { LoginLink } from '../components/RestrictedNotice';

function getSavedShipping() {
  try {
    return JSON.parse(
      localStorage.getItem('udecide_shipping') ||
      localStorage.getItem('molbhaav_shipping') ||
      localStorage.getItem('tagg_shipping') ||
      'null'
    );
  } catch { return null; }
}
function saveShipping(phone, address) {
  localStorage.setItem('udecide_shipping', JSON.stringify({ phone, address }));
}

export default function CheckoutDetails({ mode: checkoutMode }) {
  const { id: listingId } = useParams();
  const { auth, isLoggedIn, mode } = useAuth();
  const { cartIds, setCartIds } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [items, setItems] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState({ buyerName: '', buyerPhone: '', buyerAddress: '', deliveryMethod: 'delivery', pickupLocation: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // On-chain EIP-712 / payBatch state
  const [chainConfig, setChainConfig] = useState(null);
  const [signedOffers, setSignedOffers] = useState([]);
  const [tokenStatus, setTokenStatus] = useState(null);
  const [faucetBusy, setFaucetBusy] = useState(false);
  const [chainBusy, setChainBusy] = useState(false);

  // Uses POST /batch so cart checkout resolves all items + negotiated prices in 1 query!
  useEffect(() => {
    if (!isLoggedIn || mode === 'seller') return;
    (async () => {
      try {
        const ids = checkoutMode === 'listing' ? [listingId] : cartIds;
        if (!ids || ids.length === 0) { setLoadError('EMPTY_CART'); return; }
        const { listings } = await apiFetch(`${API.listings}/batch`, {
          method: 'POST',
          body: JSON.stringify({ ids }),
        });

        if (checkoutMode === 'listing') {
          const item = listings?.[0];
          if (!item) { setLoadError('Listing not found.'); return; }
          if (item.is_sold) { setLoadError('Sorry, that listing was just sold.'); return; }
          if (String(item.user_id) === String(auth.id)) { setLoadError("That's your own listing, so you can't buy it."); return; }
          setItems([item]);
        } else {
          const filtered = (listings || []).filter((l) => !l.is_sold);
          if (filtered.length === 0) { setLoadError('EMPTY_CART'); return; }
          setItems(filtered);
        }
      } catch (err) {
        setLoadError(err.message);
      }
    })();
  }, [checkoutMode, listingId, isLoggedIn, mode, auth?.id, cartIds]);

  useEffect(() => {
    if (!auth) return;
    const saved = getSavedShipping();
    setForm((f) => ({ ...f, buyerName: auth.name || '', buyerPhone: saved?.phone || '', buyerAddress: saved?.address || '' }));
  }, [auth]);

  // Load blockchain config + active signed EIP-712 seller offers for these items
  useEffect(() => {
    if (!items || items.length === 0 || !isLoggedIn) return;
    let cancelled = false;
    (async () => {
      try {
        const [cfg, batch] = await Promise.all([
          fetchChainConfig(),
          apiFetch(`${API.listings}/chain/offers/batch`, {
            method: 'POST',
            body: JSON.stringify({ listingIds: items.map((i) => i.id) }),
          }),
        ]);
        if (cancelled) return;
        setChainConfig(cfg);
        setSignedOffers(batch?.offers || []);
      } catch {
        // non-blocking
      }
    })();
    return () => { cancelled = true; };
  }, [items, isLoggedIn]);

  const refreshTokenBalance = useCallback(async (walletOverride) => {
    const owner = walletOverride || auth?.wallet_address;
    if (!chainConfig?.configured || !owner) return;
    try {
      const status = await getTokenStatus({
        tokenAddress: chainConfig.tokenAddress,
        spenderAddress: chainConfig.contractAddress,
        ownerAddress: owner,
        chainId: chainConfig.chainId,
      });
      setTokenStatus(status);
    } catch {
      // ignore if user hasn't added/switched network yet
    }
  }, [chainConfig, auth?.wallet_address]);

  useEffect(() => { refreshTokenBalance(); }, [refreshTokenBalance]);

  if (!isLoggedIn) return <RestrictedNotice>You need to <LoginLink /> before checking out.</RestrictedNotice>;
  if (mode === 'seller') {
    return (
      <RestrictedNotice>
        You’re currently in selling mode. <Link to="/choose-role" className="grad-text font-semibold">Switch to buying</Link> to check out.
      </RestrictedNotice>
    );
  }
  if (loadError === 'EMPTY_CART') {
    return (
      <div className="mx-auto max-w-2xl px-5 py-16">
        <EmptyState
          title="Your cart is empty"
          description="Add an item to your cart before checking out."
          action={<Link to="/cart"><Button variant="outline">Back to cart</Button></Link>}
        />
      </div>
    );
  }
  if (loadError) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-16">
        <EmptyState
          title="Checkout unavailable"
          description={loadError}
          action={<Link to="/browse"><Button variant="outline">Back to browse</Button></Link>}
        />
      </div>
    );
  }
  if (!items) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-10">
        <ListRowSkeleton count={3} />
      </div>
    );
  }

  const total = items.reduce((sum, l) => sum + Number(l.effectivePrice), 0);
  const pickupLocations = checkoutMode === 'listing'
    ? [items[0].pickup_location_1, items[0].pickup_location_2, items[0].pickup_location_3].filter(Boolean)
    : [];
  const isPickup = pickupLocations.length > 0 && form.deliveryMethod === 'pickup';

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const buyerName = form.buyerName.trim();
    const buyerPhone = form.buyerPhone.trim();
    const buyerAddress = form.buyerAddress.trim();

    if (!buyerName || !buyerPhone) { setError('Please fill in your name and phone number.'); return; }
    if (isPickup && !form.pickupLocation) { setError('Please choose a pickup spot.'); return; }
    if (!isPickup && !buyerAddress) { setError('Please fill in your delivery address.'); return; }

    setBusy(true);
    try {
      const deliveryMethod = isPickup ? 'pickup' : 'delivery';
      const body = checkoutMode === 'listing'
        ? { buyerName, buyerPhone, buyerAddress, deliveryMethod, pickupLocation: isPickup ? form.pickupLocation : undefined }
        : { listingIds: items.map((i) => i.id), buyerName, buyerPhone, buyerAddress };
      const endpoint = checkoutMode === 'listing'
        ? `${API.listings}/${listingId}/checkout`
        : `${API.listings}/checkout/cart`;

      const { url } = await apiFetch(endpoint, {
        method: 'POST',
        idempotent: true,
        body: JSON.stringify(body),
      });
      if (!isPickup) saveShipping(buyerPhone, buyerAddress);
      window.location.href = url;
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const signedByListing = new Map(signedOffers.map((so) => [Number(so.listing_id), so]));
  const allItemsSigned = items.length > 0 && items.every((item) => signedByListing.has(Number(item.id)));
  const totalUsdc = chainConfig
    ? (signedOffers.length > 0
        ? signedOffers.reduce((s, o) => s + Number(o.token_amount) / 1e6, 0)
        : total / (chainConfig.inrPerUsdc || 100))
    : null;

  const handleFaucet = async () => {
    if (!chainConfig?.tokenAddress) return;
    setFaucetBusy(true);
    try {
      await claimMockUsdcFaucet({ tokenAddress: chainConfig.tokenAddress, chainId: chainConfig.chainId });
      showToast('10,000 test mUSDC minted to your wallet!');
      await refreshTokenBalance();
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setFaucetBusy(false);
    }
  };

  const handlePayBatch = async () => {
    setError('');
    const buyerName = form.buyerName.trim();
    const buyerPhone = form.buyerPhone.trim();
    const buyerAddress = form.buyerAddress.trim();

    if (!buyerName || !buyerPhone) { setError('Please fill in your name and phone number.'); return; }
    if (isPickup && !form.pickupLocation) { setError('Please choose a pickup spot.'); return; }
    if (!isPickup && !buyerAddress) { setError('Please fill in your delivery address.'); return; }

    setChainBusy(true);
    try {
      const batchOffers = items.map((i) => signedByListing.get(Number(i.id))).filter(Boolean);
      const { txHash, offerHashes } = await executePayBatch({ chainConfig, signedOffers: batchOffers });

      // Never trust the frontend saying "paid" — record pending and let the backend indexer confirm!
      await apiFetch(`${API.listings}/chain/orders/pending`, {
        method: 'POST',
        body: JSON.stringify({
          txHash,
          offerHashes,
          buyerName,
          buyerPhone,
          buyerAddress,
          deliveryMethod: isPickup ? 'pickup' : 'delivery',
          pickupLocation: isPickup ? form.pickupLocation : undefined,
        }),
      });
      if (!isPickup) saveShipping(buyerPhone, buyerAddress);
      // Kick an immediate backend receipt check (still verified directly from chain RPC)
      apiFetch(`${API.listings}/chain/tx/${txHash}/sync`, { method: 'POST' }).catch(() => {});
      if (checkoutMode === 'cart') setCartIds([]);
      showToast('Transaction broadcast! Confirming on-chain…');
      navigate('/orders');
    } catch (err) {
      setError(err.message);
    } finally {
      setChainBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-8 sm:py-10">
      <div className="glass fade-up relative overflow-hidden rounded-3xl p-5 sm:p-9">
        <Badge tone="teal" className="mb-3">Protected Checkout</Badge>
        <h1 className="font-display text-2xl sm:text-3xl text-[var(--color-fg)]">
          Delivery &amp; <GradWord>contact</GradWord> details
        </h1>
        <p className="mt-1.5 text-sm text-[var(--color-muted)]">
          Share where your item should go. Pay atomically with signed seller offers or standard checkout.
        </p>

        <div className="mt-6 space-y-2.5 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-mint)]/50 p-4">
          {items.map((item) => {
            const hasSig = signedByListing.has(Number(item.id));
            return (
              <div key={item.id} className="flex items-center gap-3">
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-[var(--color-card)]">
                  <ImageWithFallback src={item.image_thumb_url || item.image_url} alt={item.title} />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-[var(--color-fg)]">{item.title}</span>
                  {hasSig ? (
                    <span className="text-[11px] font-semibold text-[var(--color-accent)]">✓ EIP-712 signed offer</span>
                  ) : (
                    <span className="text-[11px] text-[var(--color-muted)]">Awaiting seller signature for wallet pay</span>
                  )}
                </div>
                <span className="font-mono text-sm font-bold grad-text">{formatPrice(item.effectivePrice)}</span>
              </div>
            );
          })}
          <div className="mt-2 flex items-center justify-between border-t border-[var(--color-border)] pt-3 text-sm font-bold">
            <span>Total</span>
            <div className="text-right">
              <div className="font-mono text-lg grad-text">{formatPrice(total)}</div>
              {totalUsdc != null && (
                <div className="font-mono text-[11px] font-medium text-[var(--color-muted)]">
                  ≈ {totalUsdc.toFixed(2)} mUSDC ({chainConfig?.chainName || 'L2 testnet'})
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Atomic multi-seller wallet checkout panel */}
        <div className="mt-5 rounded-2xl border border-[var(--color-accent)]/25 bg-[var(--color-surface-mint)]/35 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--color-accent-deep)]">
                Wallet Checkout (Atomic Batch)
              </div>
              <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                {items.length > 1
                  ? `Settles all ${items.length} sellers in one transaction or reverts completely.`
                  : 'Pays seller directly using their signed off-chain offer.'}
              </p>
            </div>
            <WalletButton size="xs" onConnected={refreshTokenBalance} />
          </div>

          {chainConfig?.configured && (
            <div className="mt-3 space-y-1.5 border-t border-[var(--color-border)]/70 pt-3 text-xs">
              <div className="flex items-center gap-2">
                <span className={auth?.wallet_address ? 'font-bold text-[var(--color-accent)]' : 'text-[var(--color-muted)]'}>
                  {auth?.wallet_address ? '✓' : '1.'}
                </span>
                <span className="text-[var(--color-fg)]">
                  {auth?.wallet_address ? 'Wallet connected' : 'Connect your wallet above'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className={allItemsSigned ? 'font-bold text-[var(--color-accent)]' : 'text-[var(--color-muted)]'}>
                  {allItemsSigned ? '✓' : '2.'}
                </span>
                <span className="text-[var(--color-fg)]">
                  {allItemsSigned
                    ? 'Seller signed off-chain EIP-712 offer (0 gas)'
                    : 'Waiting for seller to accept & click "Sign offer (0 gas)" in chat'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[var(--color-muted)]">3.</span>
                <span className="text-[var(--color-fg)]">
                  Pay atomically with {tokenStatus?.symbol || 'mUSDC'} in one transaction
                </span>
              </div>
            </div>
          )}

          {chainConfig?.configured && auth?.wallet_address && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)]/70 pt-3 text-xs">
              <span className="font-mono text-[var(--color-muted)]">
                Balance: {tokenStatus ? `${Number(tokenStatus.balanceFormatted).toLocaleString()} ${tokenStatus.symbol}` : '—'}
              </span>
              <button
                type="button"
                onClick={handleFaucet}
                disabled={faucetBusy}
                className="cursor-pointer rounded-full border border-[var(--color-accent)]/30 bg-[var(--color-card)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-accent-deep)] transition hover:border-[var(--color-accent)] disabled:opacity-60"
              >
                {faucetBusy ? 'Minting…' : 'Get test mUSDC'}
              </button>
            </div>
          )}

          {!chainConfig?.configured && (
            <p className="mt-2.5 text-[11px] text-[var(--color-muted)]">
              Settlement contract not deployed on this environment yet. Deploy <code>UdecideSettlement.sol</code> and set the contract env vars to activate live on-chain payments.
            </p>
          )}
        </div>

        <form onSubmit={submit} className="mt-6 space-y-5">
          <Field label="Full name">
            <Input required maxLength={120} value={form.buyerName} onChange={(e) => setForm((f) => ({ ...f, buyerName: e.target.value }))} />
          </Field>
          <Field label="Phone number">
            <Input type="tel" required maxLength={20} placeholder="e.g. 98765 43210" value={form.buyerPhone} onChange={(e) => setForm((f) => ({ ...f, buyerPhone: e.target.value }))} />
          </Field>

          {pickupLocations.length > 0 && (
            <div className="flex flex-wrap gap-3 text-sm">
              <label className="flex cursor-pointer items-center gap-2 rounded-full border border-[var(--color-border)] bg-white px-4 py-2 font-medium">
                <input type="radio" checked={!isPickup} onChange={() => setForm((f) => ({ ...f, deliveryMethod: 'delivery' }))} />
                Deliver to my address
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-full border border-[var(--color-border)] bg-white px-4 py-2 font-medium">
                <input type="radio" checked={isPickup} onChange={() => setForm((f) => ({ ...f, deliveryMethod: 'pickup' }))} />
                Pick up myself
              </label>
            </div>
          )}

          {!isPickup ? (
            <Field label="Delivery address">
              <Textarea rows={3} maxLength={500} placeholder="House / street, area, city, PIN code" value={form.buyerAddress} onChange={(e) => setForm((f) => ({ ...f, buyerAddress: e.target.value }))} />
            </Field>
          ) : (
            <div>
              <Field label="Pickup spot">
                <Select value={form.pickupLocation} onChange={(e) => setForm((f) => ({ ...f, pickupLocation: e.target.value }))}>
                  <option value="">Choose a seller pickup spot</option>
                  {pickupLocations.map((loc) => <option key={loc} value={loc}>{loc}</option>)}
                </Select>
              </Field>
              <p className="mt-2 text-xs text-[var(--color-muted)]">Coordinate the exact time directly with the seller in chat.</p>
            </div>
          )}

          <div className="space-y-3">
            {chainConfig?.configured && allItemsSigned ? (
              <Button type="button" size="lg" disabled={chainBusy} onClick={handlePayBatch} className="w-full">
                {chainBusy
                  ? 'Confirming wallet transaction…'
                  : `Pay ${items.length > 1 ? `all ${items.length} sellers ` : ''}with wallet (${totalUsdc?.toFixed(2)} mUSDC)`}
              </Button>
            ) : chainConfig?.configured && items.length === 1 ? (
              <Link to={`/listing/${items[0].id}?focus=chat`} className="block">
                <Button type="button" size="lg" className="w-full">
                  Message seller to get signed offer (0 gas) →
                </Button>
              </Link>
            ) : chainConfig?.configured ? (
              <Link to="/messages" className="block">
                <Button type="button" size="lg" className="w-full">
                  Open messages to collect seller signatures →
                </Button>
              </Link>
            ) : (
              <Button type="submit" size="lg" disabled={busy} className="w-full">
                {busy ? 'Redirecting to payment…' : 'Continue to payment →'}
              </Button>
            )}
          </div>
          <ErrorText>{error}</ErrorText>
        </form>
      </div>
    </div>
  );
}
