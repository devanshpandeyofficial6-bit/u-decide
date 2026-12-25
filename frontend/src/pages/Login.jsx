import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Input, Button, ErrorText, Badge } from '../components/ui';
import BrandMark from '../components/BrandMark';
import ThemeToggle from '../components/ThemeToggle';

export default function Login() {
  const [tab, setTab] = useState('login');
  const { login, register, activeTheme, setPreviewTheme } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [loginData, setLoginData] = useState({ email: '', password: '' });
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  const [regData, setRegData] = useState({ name: '', email: '', password: '' });
  const [regError, setRegError] = useState('');
  const [regBusy, setRegBusy] = useState(false);

  const submitLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setLoginBusy(true);
    try {
      const me = await login(loginData.email, loginData.password);
      showToast(`Welcome back, ${me.name || me.email}`);
      navigate('/choose-role');
    } catch (err) {
      setLoginError(err.message);
    } finally {
      setLoginBusy(false);
    }
  };

  const submitRegister = async (e) => {
    e.preventDefault();
    setRegError('');
    setRegBusy(true);
    try {
      const me = await register(regData.name, regData.email, regData.password);
      showToast(`Account created — welcome, ${me.name || me.email}`);
      navigate('/choose-role');
    } catch (err) {
      setRegError(err.message);
    } finally {
      setRegBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-5 py-16">
      <Link to="/" className="absolute left-6 top-6 flex items-center gap-2.5 sm:left-10 sm:top-10 group">
        <BrandMark size={36} />
        <span className="font-display text-lg tracking-tight grad-text">U-decide</span>
      </Link>

      {/* Top-right live mode & dark toggle */}
      <div className="absolute right-6 top-6 sm:right-10 sm:top-10 flex items-center gap-2">
        <div className="inline-flex items-center rounded-full border border-[var(--color-border)] bg-[var(--color-card)]/90 p-1 backdrop-blur">
          <button
            type="button"
            onClick={() => setPreviewTheme('buyer')}
            className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-bold transition ${
              activeTheme === 'buyer' ? 'bg-[#0F766E] text-white' : 'text-[var(--color-muted)]'
            }`}
          >
            Buyer
          </button>
          <button
            type="button"
            onClick={() => setPreviewTheme('seller')}
            className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-bold transition ${
              activeTheme === 'seller' ? 'bg-[#D97706] text-white' : 'text-[var(--color-muted)]'
            }`}
          >
            Seller
          </button>
        </div>
        <ThemeToggle />
      </div>

      <div className="grid w-full max-w-5xl items-center gap-12 lg:grid-cols-2">
        {/* True 6-face 3D rotating cube + orbiting rings */}
        <div className="order-2 hidden flex-col items-center justify-center text-center lg:order-1 lg:flex">
          <div className="perspective-1200 relative flex h-80 w-80 items-center justify-center">
            <div className="animate-orbit pointer-events-none absolute h-72 w-72 rounded-full border border-dashed border-[var(--color-accent)]/35" />
            <div className="animate-orbit-rev pointer-events-none absolute h-60 w-60 rounded-full border border-[var(--color-amber)]/35" />

            <div className="cube-3d h-36 w-36">
              <div className="cube-face" style={{ transform: 'translateZ(72px)' }}>
                <BrandMark size={74} />
              </div>
              <div className="cube-face" style={{ transform: 'rotateY(180deg) translateZ(72px)' }}>
                <BrandMark size={74} tone={activeTheme === 'seller' ? 'teal' : 'amber'} />
              </div>
              <div className="cube-face" style={{ transform: 'rotateY(90deg) translateZ(72px)' }}>
                <span className="font-display text-sm grad-text">Buy</span>
              </div>
              <div className="cube-face" style={{ transform: 'rotateY(-90deg) translateZ(72px)' }}>
                <span className="font-display text-sm amber-text">Sell</span>
              </div>
              <div className="cube-face" style={{ transform: 'rotateX(90deg) translateZ(72px)' }}>
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] grad-text">Fair</span>
              </div>
              <div className="cube-face" style={{ transform: 'rotateX(-90deg) translateZ(72px)' }}>
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] amber-text">Deals</span>
              </div>
            </div>
          </div>

          <Badge tone={activeTheme === 'seller' ? 'amber' : 'teal'} className="mt-4">
            Safe &amp; Private Marketplace
          </Badge>
          <p className="mt-3 max-w-xs text-sm text-[var(--color-muted)]">
            Where every price is a conversation. Toggle Buyer/Seller anytime to shift your entire workspace.
          </p>
        </div>

        {/* Auth card */}
        <div className="order-1 lg:order-2">
          <div className="glass fade-up relative overflow-hidden rounded-3xl p-7 sm:p-10">
            <h1 className="font-display text-2xl sm:text-3xl text-[var(--color-fg)] leading-tight">
              {tab === 'login' ? (
                <>Welcome back to <span className="grad-text">U-decide</span></>
              ) : (
                <>Join <span className="grad-text">U-decide</span></>
              )}
            </h1>
            <p className="mt-2 text-sm text-[var(--color-muted)]">
              {tab === 'login'
                ? 'Log in to browse, negotiate, and manage your deals.'
                : 'Create a free account in less than a minute.'}
            </p>

            <div className="mt-6 mb-6 inline-flex rounded-full border border-[var(--color-border)] bg-[var(--color-surface-mint)]/80 p-1 text-sm">
              <button
                type="button"
                onClick={() => setTab('login')}
                className={`cursor-pointer rounded-full px-5 py-1.5 font-semibold transition ${
                  tab === 'login' ? 'btn-grad' : 'text-[var(--color-muted)] hover:text-[var(--color-fg)]'
                }`}
              >
                Log in
              </button>
              <button
                type="button"
                onClick={() => setTab('register')}
                className={`cursor-pointer rounded-full px-5 py-1.5 font-semibold transition ${
                  tab === 'register' ? 'btn-grad' : 'text-[var(--color-muted)] hover:text-[var(--color-fg)]'
                }`}
              >
                Sign up
              </button>
            </div>

            {tab === 'login' ? (
              <form onSubmit={submitLogin} className="space-y-4">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-[var(--color-fg)]/85">Email</span>
                  <Input
                    type="email"
                    required
                    autoComplete="email"
                    value={loginData.email}
                    onChange={(e) => setLoginData((d) => ({ ...d, email: e.target.value }))}
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-[var(--color-fg)]/85">Password</span>
                  <Input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={loginData.password}
                    onChange={(e) => setLoginData((d) => ({ ...d, password: e.target.value }))}
                  />
                </label>
                <Button type="submit" disabled={loginBusy} className="w-full">
                  {loginBusy ? 'Logging in…' : 'Log in'}
                </Button>
                <ErrorText>{loginError}</ErrorText>
              </form>
            ) : (
              <form onSubmit={submitRegister} className="space-y-4">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-[var(--color-fg)]/85">Full name</span>
                  <Input
                    type="text"
                    autoComplete="name"
                    value={regData.name}
                    onChange={(e) => setRegData((d) => ({ ...d, name: e.target.value }))}
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-[var(--color-fg)]/85">Email</span>
                  <Input
                    type="email"
                    required
                    autoComplete="email"
                    value={regData.email}
                    onChange={(e) => setRegData((d) => ({ ...d, email: e.target.value }))}
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-[var(--color-fg)]/85">Password (8+ characters)</span>
                  <Input
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={regData.password}
                    onChange={(e) => setRegData((d) => ({ ...d, password: e.target.value }))}
                  />
                </label>
                <Button type="submit" disabled={regBusy} className="w-full">
                  {regBusy ? 'Creating account…' : 'Create account'}
                </Button>
                <ErrorText>{regError}</ErrorText>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
