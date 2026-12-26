// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IERC20Minimal {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

/**
 * @title UdecideSettlement
 * @notice Minimal, atomic multi-seller checkout contract using gasless EIP-712 seller signatures.
 *
 * Key properties:
 *  - Gasless bargaining: Sellers sign typed off-chain offers ({ orderId, listingId, buyer, seller, amount, expiry, nonce }).
 *  - Trust-minimized pricing: Contract verifies the seller's own signature (strict low-s ECDSA), not the backend.
 *  - Atomic multi-seller checkout: payBatch() settles all items in one transaction or reverts completely.
 *  - Replay & double-sell protection: usedNonces[seller][nonce] and settledListings[listingId] are marked
 *    before external ERC-20 transfers (Checks-Effects-Interactions + nonReentrant guard).
 */
contract UdecideSettlement {
    struct Offer {
        uint256 orderId;
        uint256 listingId;
        address buyer;
        address seller;
        uint256 amount; // Token base units (6 decimals for MockUSDC)
        uint256 expiry; // Unix timestamp in seconds
        uint256 nonce;  // Unique per seller
    }

    // keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)")
    bytes32 private constant EIP712_DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");

    // keccak256("Offer(uint256 orderId,uint256 listingId,address buyer,address seller,uint256 amount,uint256 expiry,uint256 nonce)")
    bytes32 public constant OFFER_TYPEHASH =
        keccak256("Offer(uint256 orderId,uint256 listingId,address buyer,address seller,uint256 amount,uint256 expiry,uint256 nonce)");

    bytes32 private constant NAME_HASH = keccak256("U-decide Settlement");
    bytes32 private constant VERSION_HASH = keccak256("1");

    // secp256k1n / 2 — enforces canonical low-s signatures to prevent malleability
    uint256 private constant HALF_CURVE_ORDER =
        0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0;

    uint256 public constant MAX_BATCH_SIZE = 20;

    IERC20Minimal public immutable token;
    bytes32 private immutable _cachedDomainSeparator;
    uint256 private immutable _cachedChainId;

    mapping(address => mapping(uint256 => bool)) public usedNonces;
    mapping(uint256 => bool) public settledListings;

    uint256 private _unlocked = 1;

    event OrderSettled(
        uint256 indexed orderId,
        uint256 indexed listingId,
        address indexed buyer,
        address seller,
        uint256 amount,
        bytes32 offerHash
    );

    error EmptyBatch();
    error BatchTooLarge();
    error LengthMismatch();
    error Reentrancy();
    error InvalidBuyer();
    error InvalidSeller();
    error InvalidAmount();
    error OfferExpired();
    error NonceAlreadyUsed();
    error ListingAlreadySettled();
    error InvalidSignature();
    error TokenTransferFailed();

    modifier nonReentrant() {
        if (_unlocked != 1) revert Reentrancy();
        _unlocked = 0;
        _;
        _unlocked = 1;
    }

    constructor(address tokenAddress) {
        require(tokenAddress != address(0), "zero token");
        token = IERC20Minimal(tokenAddress);
        _cachedChainId = block.chainid;
        _cachedDomainSeparator = _buildDomainSeparator();
    }

    function DOMAIN_SEPARATOR() public view returns (bytes32) {
        return block.chainid == _cachedChainId ? _cachedDomainSeparator : _buildDomainSeparator();
    }

    function _buildDomainSeparator() private view returns (bytes32) {
        return keccak256(
            abi.encode(
                EIP712_DOMAIN_TYPEHASH,
                NAME_HASH,
                VERSION_HASH,
                block.chainid,
                address(this)
            )
        );
    }

    function hashOffer(Offer calldata offer) public pure returns (bytes32) {
        return keccak256(
            abi.encode(
                OFFER_TYPEHASH,
                offer.orderId,
                offer.listingId,
                offer.buyer,
                offer.seller,
                offer.amount,
                offer.expiry,
                offer.nonce
            )
        );
    }

    function digestOffer(Offer calldata offer) public view returns (bytes32) {
        return keccak256(abi.encodePacked("\x19\x01", DOMAIN_SEPARATOR(), hashOffer(offer)));
    }

    function verifyOffer(Offer calldata offer, bytes calldata signature) public view returns (bool) {
        return _recoverSigner(digestOffer(offer), signature) == offer.seller;
    }

    /**
     * @notice Atomically settle 1..20 signed seller offers in one transaction.
     *         If any single offer is invalid, expired, replayed, or already sold,
     *         the entire transaction reverts.
     */
    function payBatch(Offer[] calldata offers, bytes[] calldata signatures) external nonReentrant {
        uint256 len = offers.length;
        if (len == 0) revert EmptyBatch();
        if (len > MAX_BATCH_SIZE) revert BatchTooLarge();
        if (len != signatures.length) revert LengthMismatch();

        for (uint256 i = 0; i < len; ) {
            _settleOne(offers[i], signatures[i]);
            unchecked {
                ++i;
            }
        }
    }

    function _settleOne(Offer calldata offer, bytes calldata signature) internal {
        // ── CHECKS ──
        if (msg.sender != offer.buyer) revert InvalidBuyer();
        if (offer.seller == address(0) || offer.seller == offer.buyer) revert InvalidSeller();
        if (offer.amount == 0) revert InvalidAmount();
        if (block.timestamp > offer.expiry) revert OfferExpired();
        if (usedNonces[offer.seller][offer.nonce]) revert NonceAlreadyUsed();
        if (settledListings[offer.listingId]) revert ListingAlreadySettled();

        bytes32 structHash = hashOffer(offer);
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", DOMAIN_SEPARATOR(), structHash));
        address recovered = _recoverSigner(digest, signature);
        if (recovered == address(0) || recovered != offer.seller) revert InvalidSignature();

        // ── EFFECTS (before external call to prevent reentrancy & double-sell) ──
        usedNonces[offer.seller][offer.nonce] = true;
        settledListings[offer.listingId] = true;

        // ── INTERACTIONS ──
        bool ok = token.transferFrom(msg.sender, offer.seller, offer.amount);
        if (!ok) revert TokenTransferFailed();

        emit OrderSettled(
            offer.orderId,
            offer.listingId,
            offer.buyer,
            offer.seller,
            offer.amount,
            structHash
        );
    }

    function _recoverSigner(bytes32 digest, bytes calldata sig) internal pure returns (address) {
        if (sig.length != 65) return address(0);
        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly {
            r := calldataload(sig.offset)
            s := calldataload(add(sig.offset, 32))
            v := byte(0, calldataload(add(sig.offset, 64)))
        }
        if (v < 27) v += 27;
        if (v != 27 && v != 28) return address(0);
        if (uint256(s) > HALF_CURVE_ORDER) return address(0);
        return ecrecover(digest, v, r, s);
    }
}
