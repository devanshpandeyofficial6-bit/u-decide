# U-decide Minimal Blockchain Settlement Contracts

Zero-bloat on-chain settlement using **gasless EIP-712 seller signatures** and **atomic multi-seller `payBatch()`** checkout on a cheap L2 testnet (**Base Sepolia `84532`** or **Polygon Amoy `80002`**).

## Contracts
- `MockUSDC.sol` — 6-decimal test ERC-20 stablecoin with a public `faucet()` (`10,000 mUSDC` per call).
- `UdecideSettlement.sol` — Verifies seller EIP-712 signatures, prevents replay (`usedNonces`) and double-selling (`settledListings`), transfers exact agreed amounts directly to each seller, and emits `OrderSettled`.

## Deploy in 2 Minutes (Remix — zero local setup)
1. Open https://remix.ethereum.org and paste `MockUSDC.sol` and `UdecideSettlement.sol`.
2. Compiler: `0.8.24` (default optimization on).
3. Switch MetaMask to **Base Sepolia** (`chainId: 84532`) or **Polygon Amoy** (`chainId: 80002`) with a small amount of free testnet gas.
4. Deploy `MockUSDC` first (no constructor args) and copy its address.
5. Deploy `UdecideSettlement` with the `MockUSDC` address as `tokenAddress` and copy its address.
6. Set these environment variables on **`udecide-listing-service`** and **`udecide-frontend`**:

### Backend (`udecide-listing-service`)
- `CHAIN_ID=84532` (Base Sepolia) or `80002` (Polygon Amoy)
- `CHAIN_RPC_URL=https://sepolia.base.org` (or your Alchemy/Infura RPC URL)
- `SETTLEMENT_CONTRACT_ADDRESS=0x...`
- `USDC_TOKEN_ADDRESS=0x...`
- `CHAIN_CONFIRMATIONS=2`
- `CHAIN_INDEXER_ENABLED=true`
- `CHAIN_EXPLORER_URL=https://sepolia.basescan.org` (or `https://amoy.polygonscan.com`)

### Frontend (`udecide-frontend`)
- `VITE_CHAIN_ID=84532`
- `VITE_SETTLEMENT_CONTRACT_ADDRESS=0x...`
- `VITE_USDC_TOKEN_ADDRESS=0x...`
- `VITE_CHAIN_EXPLORER_URL=https://sepolia.basescan.org`

*(Even before deploying contracts, EIP-712 typed offer creation, signature verification, and UI flows remain ready and degrade cleanly without crashing Render.)*

## Architecture Trade-offs (Interview Notes)
1. **Disputes / scams:** Pure direct pay works best for verified/local handoff. For shipped orders, add an escrow contract with a timelock so funds stay held until delivery confirmation or dispute deadline expiry.
2. **Trade-offs vs fiat:** On-chain removes card processors but introduces wallet UX, gas fees, RPC reliability, and INR↔stablecoin on/off-ramps (plus tax/regulatory compliance). For fiat INR, the Web2 equivalent is split settlement via Razorpay Route or Stripe Connect.
3. **Preventing double-selling:** `usedNonces[seller][nonce]` and `settledListings[listingId]` are marked on-chain before token transfers, guaranteeing at most one buyer can settle a listing even in the same block.
