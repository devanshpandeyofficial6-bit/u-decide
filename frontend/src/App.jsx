import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import MobileBottomNav from './components/MobileBottomNav';
import AmbientBackground from './components/AmbientBackground';
import { Spinner } from './components/ui';

// Route-level code splitting for fast initial bundle load
const Frontpage = lazy(() => import('./pages/Frontpage'));
const Login = lazy(() => import('./pages/Login'));
const ChooseRole = lazy(() => import('./pages/ChooseRole'));
const Browse = lazy(() => import('./pages/Browse'));
const Sell = lazy(() => import('./pages/Sell'));
const MyListings = lazy(() => import('./pages/MyListings'));
const ListingDetail = lazy(() => import('./pages/ListingDetail'));
const Cart = lazy(() => import('./pages/Cart'));
const CheckoutDetails = lazy(() => import('./pages/CheckoutDetails'));
const CheckoutSuccess = lazy(() => import('./pages/CheckoutSuccess'));
const Messages = lazy(() => import('./pages/Messages'));
const Orders = lazy(() => import('./pages/Orders'));

const EXEMPT = ['/', '/choose-role', '/login', '/checkout-success'];

function RoleGate({ children }) {
  const { isLoggedIn, mode } = useAuth();
  const location = useLocation();
  if (isLoggedIn && !mode && !EXEMPT.includes(location.pathname)) {
    return <Navigate to="/choose-role" replace />;
  }
  return children;
}

export default function App() {
  const location = useLocation();
  const hasOwnHeader = location.pathname === '/login' || location.pathname === '/';

  // Warm the most visited route chunks when idle so page switches feel instant
  useEffect(() => {
    const warm = () => {
      import('./pages/Login');
      import('./pages/Browse');
      import('./pages/ChooseRole');
      import('./pages/Frontpage');
    };
    const id = typeof requestIdleCallback === 'function'
      ? requestIdleCallback(warm, { timeout: 1200 })
      : setTimeout(warm, 600);
    return () => {
      if (typeof cancelIdleCallback === 'function' && typeof id === 'number') {
        cancelIdleCallback(id);
      } else {
        clearTimeout(id);
      }
    };
  }, []);

  return (
    <RoleGate>
      <div className="relative isolate flex min-h-[100dvh] flex-col">
        <AmbientBackground />
        {!hasOwnHeader && <Navbar />}
        <main className="flex-1 min-w-0">
          <div key={location.pathname} className="page-transition">
            <Suspense fallback={<Spinner />}>
              <Routes location={location}>
                <Route path="/" element={<Frontpage />} />
                <Route path="/login" element={<Login />} />
                <Route path="/choose-role" element={<ChooseRole />} />
                <Route path="/browse" element={<Browse />} />
                <Route path="/sell" element={<Sell />} />
                <Route path="/my-listings" element={<MyListings />} />
                <Route path="/cart" element={<Cart />} />
                <Route path="/messages" element={<Messages />} />
                <Route path="/orders" element={<Orders />} />
                <Route path="/listing/:id" element={<ListingDetail />} />
                <Route path="/checkout-details/listing/:id" element={<CheckoutDetails mode="listing" />} />
                <Route path="/checkout-details/cart" element={<CheckoutDetails mode="cart" />} />
                <Route path="/checkout-success" element={<CheckoutSuccess />} />
                <Route path="*" element={<Navigate to="/browse" replace />} />
              </Routes>
            </Suspense>
          </div>
        </main>
        {location.pathname !== '/login' && (
          <Footer className={location.pathname.startsWith('/listing/') ? 'pb-20 lg:pb-0' : 'pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:pb-0'} />
        )}
        {location.pathname !== '/login' && !location.pathname.startsWith('/listing/') && <MobileBottomNav />}
      </div>
    </RoleGate>
  );
}
