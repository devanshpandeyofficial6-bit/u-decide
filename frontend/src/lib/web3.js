import { API, apiFetch } from './api';

export const SETTLEMENT_ABI = [
  'event OrderSettled(uint256 indexed orderId, uint256 indexed listingId, address indexed buyer, address seller, uint256 amount, bytes32 offerHash)',
  'function usedNonces(address seller, uint256 nonce) view returns (bool)',
  'function settledListings(uint256 listingId) view returns (bool)',
  'function payBatch(tuple(uint256 orderId, uint256 listingId, address buyer, address seller, uint256 amount, uint256 expiry, uint256 nonce)[] offers, bytes[] signatures)',
];

export const ERC20_ABI = [
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function balanceOf(address owner) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function faucet()',
];

const NETWORK_PARAMS = {
  84532: {
    chainId: '0x14a34',
    chainName: 'Base Sepolia',
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    rpcUrls: ['https://sepolia.base.org'],
    blockExplorerUrls: ['https://sepolia.basescan.org'],
  },
  80002: {
    chainId: '0x13882',
    chainName: 'Polygon Amoy',
    nativeCurrency: { name: 'POL', symbol: 'POL', decimals: 18 },
    rpcUrls: ['https://rpc-amoy.polygon.technology'],
    blockExplorerUrls: ['https://amoy.polygonscan.com'],
  },
};

export function shortAddress(addr) {
  if (!addr || addr.length < 12) return addr || '';
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export function getExplorerTxUrl(explorerBase, txHash, chainId) {
  const base = (explorerBase || NETWORK_PARAMS[Number(chainId)]?.blockExplorerUrls?.[0] || '').replace(/\/$/, '');
  if (!base || !txHash) return null;
  return `${base}/tx/${txHash}`;
}

export function hasWalletProvider() {
  return typeof window !== 'undefined' && Boolean(window.ethereum);
}

export async function fetchChainConfig() {
  return apiFetch(`${API.listings}/chain/config`);
}

export async function connectWallet() {
  if (!hasWalletProvider()) {
    throw new Error('No browser wallet detected. Install MetaMask or Coinbase Wallet to continue.');
  }
  const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
  const address = accounts?.[0];
  if (!address) throw new Error('Wallet connection was cancelled.');
  return address;
}

export async function ensureNetwork(targetChainId) {
  if (!hasWalletProvider()) throw new Error('No browser wallet detected.');
  const chainIdHex = `0x${Number(targetChainId).toString(16)}`;
  const current = await window.ethereum.request({ method: 'eth_chainId' });
  if (current?.toLowerCase() === chainIdHex.toLowerCase()) return;

  try {
    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: chainIdHex }],
    });
  } catch (err) {
    if (err?.code === 4902 && NETWORK_PARAMS[Number(targetChainId)]) {
      await window.ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [NETWORK_PARAMS[Number(targetChainId)]],
      });
    } else {
      throw new Error(`Please switch your wallet to chain ${targetChainId} and try again.`);
    }
  }
}

/**
 * Seller signs a typed EIP-712 offer off-chain (ZERO gas fee!).
 * Protects against dishonest buyers paying less than agreed.
 */
export async function signSellerOfferEip712({ domain, types, offer, chainId }) {
  if (!hasWalletProvider()) throw new Error('Install MetaMask or Coinbase Wallet to sign offers.');
  await ensureNetwork(chainId);
  const { BrowserProvider } = await import('ethers');
  const provider = new BrowserProvider(window.ethereum);
  const signer = await provider.getSigner();
  const signerAddress = await signer.getAddress();
  if (signerAddress.toLowerCase() !== offer.seller.toLowerCase()) {
    throw new Error(`Switch wallet to your linked seller address (${shortAddress(offer.seller)}).`);
  }
  const signature = await signer.signTypedData(domain, types, offer);
  return { signature, signerAddress };
}

export async function getTokenStatus({ tokenAddress, spenderAddress, ownerAddress, chainId }) {
  if (!hasWalletProvider() || !tokenAddress || !spenderAddress || !ownerAddress) return null;
  await ensureNetwork(chainId);
  const { BrowserProvider, Contract, formatUnits } = await import('ethers');
  const provider = new BrowserProvider(window.ethereum);
  const token = new Contract(tokenAddress, ERC20_ABI, provider);
  const [balance, allowance, decimals, symbol] = await Promise.all([
    token.balanceOf(ownerAddress),
    token.allowance(ownerAddress, spenderAddress),
    token.decimals().catch(() => 6),
    token.symbol().catch(() => 'mUSDC'),
  ]);
  return {
    balance,
    allowance,
    decimals: Number(decimals),
    symbol,
    balanceFormatted: formatUnits(balance, decimals),
  };
}

export async function claimMockUsdcFaucet({ tokenAddress, chainId }) {
  await ensureNetwork(chainId);
  const { BrowserProvider, Contract } = await import('ethers');
  const provider = new BrowserProvider(window.ethereum);
  const signer = await provider.getSigner();
  const token = new Contract(tokenAddress, ERC20_ABI, signer);
  const tx = await token.faucet();
  await tx.wait(1);
  return tx.hash;
}

/**
 * Atomic multi-seller checkout via UdecideSettlement.payBatch(offers[], signatures[]).
 * Approves exact total mUSDC allowance if needed, then executes ONE atomic transaction.
 */
export async function executePayBatch({ chainConfig, signedOffers }) {
  if (!hasWalletProvider()) throw new Error('Install MetaMask or Coinbase Wallet to pay on-chain.');
  if (!chainConfig?.configured) throw new Error('On-chain settlement contract is not configured yet.');
  if (!Array.isArray(signedOffers) || signedOffers.length === 0) {
    throw new Error('No signed seller offers ready for checkout.');
  }

  await ensureNetwork(chainConfig.chainId);
  const { BrowserProvider, Contract } = await import('ethers');
  const provider = new BrowserProvider(window.ethereum);
  const signer = await provider.getSigner();
  const buyerAddr = await signer.getAddress();

  const offers = signedOffers.map((so) => ({
    orderId: BigInt(so.order_id || 0),
    listingId: BigInt(so.listing_id),
    buyer: so.buyer_wallet,
    seller: so.seller_wallet,
    amount: BigInt(so.token_amount),
    expiry: BigInt(so.expiry),
    nonce: BigInt(so.nonce),
  }));
  const signatures = signedOffers.map((so) => so.signature);

  const wrongBuyer = offers.find((o) => o.buyer.toLowerCase() !== buyerAddr.toLowerCase());
  if (wrongBuyer) {
    throw new Error(`Switch wallet to ${shortAddress(wrongBuyer.buyer)} to settle your signed offers.`);
  }

  const totalAmount = offers.reduce((sum, o) => sum + o.amount, 0n);

  const token = new Contract(chainConfig.tokenAddress, ERC20_ABI, signer);
  const [balance, allowance] = await Promise.all([
    token.balanceOf(buyerAddr),
    token.allowance(buyerAddr, chainConfig.contractAddress),
  ]);
  if (balance < totalAmount) {
    throw new Error('Insufficient mUSDC balance. Use the free faucet button first.');
  }
  if (allowance < totalAmount) {
    const approveTx = await token.approve(chainConfig.contractAddress, totalAmount);
    await approveTx.wait(1);
  }

  const settlement = new Contract(chainConfig.contractAddress, SETTLEMENT_ABI, signer);
  const tx = await settlement.payBatch(offers, signatures);
  return { txHash: tx.hash, offerHashes: signedOffers.map((so) => so.offer_hash) };
}
