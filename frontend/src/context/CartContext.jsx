import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { useAuth } from './AuthContext';

const CartContext = createContext(null);

function cartKey(userId) { return userId ? `udecide_cart_${userId}` : null; }
function wishlistKey(userId) { return userId ? `udecide_wishlist_${userId}` : null; }

function readIdList(key, prevKey, legacyKey) {
  if (!key) return [];
  try {
    const raw = JSON.parse(
      localStorage.getItem(key) ||
      (prevKey && localStorage.getItem(prevKey)) ||
      (legacyKey && localStorage.getItem(legacyKey)) ||
      '[]'
    );
    return Array.isArray(raw) ? [...new Set(raw.map(String))] : [];
  } catch {
    return [];
  }
}

function writeIdList(key, ids) {
  if (!key) return;
  localStorage.setItem(key, JSON.stringify([...new Set(ids.map(String))]));
}

export function CartProvider({ children }) {
  const { auth } = useAuth();
  const userId = auth?.id;
  const [cartIds, setCartIds] = useState(() => readIdList(cartKey(userId), userId ? `molbhaav_cart_${userId}` : null, userId ? `tagg_cart_${userId}` : null));
  const [wishlistIds, setWishlistIds] = useState(() => readIdList(wishlistKey(userId), userId ? `molbhaav_wishlist_${userId}` : null, userId ? `tagg_wishlist_${userId}` : null));

  useEffect(() => {
    setCartIds(readIdList(cartKey(userId), userId ? `molbhaav_cart_${userId}` : null, userId ? `tagg_cart_${userId}` : null));
    setWishlistIds(readIdList(wishlistKey(userId), userId ? `molbhaav_wishlist_${userId}` : null, userId ? `tagg_wishlist_${userId}` : null));
  }, [userId]);

  const persistCart = useCallback((ids) => {
    const unique = [...new Set(ids.map(String))];
    writeIdList(cartKey(userId), unique);
    setCartIds(unique);
  }, [userId]);

  const persistWishlist = useCallback((ids) => {
    const unique = [...new Set(ids.map(String))];
    writeIdList(wishlistKey(userId), unique);
    setWishlistIds(unique);
  }, [userId]);

  const addToCart = useCallback((id) => {
    const sid = String(id);
    setCartIds((prev) => {
      if (prev.includes(sid)) return prev;
      const next = [...prev, sid];
      writeIdList(cartKey(userId), next);
      return next;
    });
    setWishlistIds((prev) => {
      if (!prev.includes(sid)) return prev;
      const next = prev.filter((x) => x !== sid);
      writeIdList(wishlistKey(userId), next);
      return next;
    });
  }, [userId]);

  const removeFromCart = useCallback((id) => {
    const sid = String(id);
    setCartIds((prev) => {
      const next = prev.filter((x) => x !== sid);
      writeIdList(cartKey(userId), next);
      return next;
    });
  }, [userId]);

  const addToWishlist = useCallback((id) => {
    const sid = String(id);
    setWishlistIds((prev) => {
      if (prev.includes(sid)) return prev;
      const next = [...prev, sid];
      writeIdList(wishlistKey(userId), next);
      return next;
    });
  }, [userId]);

  const removeFromWishlist = useCallback((id) => {
    const sid = String(id);
    setWishlistIds((prev) => {
      const next = prev.filter((x) => x !== sid);
      writeIdList(wishlistKey(userId), next);
      return next;
    });
  }, [userId]);

  const isInCart = useCallback((id) => cartIds.includes(String(id)), [cartIds]);
  const isInWishlist = useCallback((id) => wishlistIds.includes(String(id)), [wishlistIds]);

  return (
    <CartContext.Provider
      value={{
        cartIds,
        wishlistIds,
        addToCart,
        removeFromCart,
        addToWishlist,
        removeFromWishlist,
        isInCart,
        isInWishlist,
        setCartIds: persistCart,
        setWishlistIds: persistWishlist,
        cartCount: cartIds.length,
        wishlistCount: wishlistIds.length,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
