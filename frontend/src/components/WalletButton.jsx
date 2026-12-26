import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { connectWallet, shortAddress } from '../lib/web3';

export default function WalletButton({ className = '', size = 'sm', onConnected }) {
  const { auth, isLoggedIn, linkWallet } = useAuth();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);

  if (!isLoggedIn) return null;

  const connected = auth?.wallet_address;

  const handleConnect = async () => {
    setBusy(true);
    try {
      const address = await connectWallet();
      await linkWallet(address);
      showToast(`Wallet linked: ${shortAddress(address)}`);
      onConnected?.(address);
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleConnect}
      disabled={busy}
      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border font-semibold transition disabled:opacity-60 ${
        size === 'xs' ? 'px-2.5 py-1 text-[11px]' : 'px-3.5 py-1.5 text-xs'
      } ${
        connected
          ? 'border-[var(--color-accent)]/35 bg-[var(--color-mint-soft)] text-[var(--color-accent-deep)] hover:border-[var(--color-accent)]'
          : 'border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-fg)] hover:border-[var(--color-accent)]/50'
      } ${className}`}
      title={connected ? `Linked wallet: ${connected} (click to switch)` : 'Connect wallet for gasless offers & on-chain checkout'}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-[var(--color-accent)]' : 'bg-[var(--color-muted)]'}`} />
      {busy ? 'Connecting…' : connected ? shortAddress(connected) : 'Connect wallet'}
    </button>
  );
}
