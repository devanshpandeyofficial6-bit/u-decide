import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Input, Button, ErrorText, Badge } from '../components/ui';
import { BrandWordmark } from '../components/BrandMark';
import ThemeToggle from '../components/ThemeToggle';
import LogoStage3D from '../components/LogoStage3D';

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
      showToast(`Account created. Welcome, ${me.name || me.email}`);
      navigate('/choose-role');
    } catch (err) {
      setRegError(err.message);
    } finally {
      setRegBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-[100dvh] flex-col overflow-x-hidden px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6 lg:px-10">
      {/* Responsive top bar: zero overlap on 320px-1920px screens */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 py-3 sm:py-5">
        <Link to="/" className="relative z-10 flex shrink-0 items-center transition-transform hover:scale-[1.03]">
          <BrandWordmark height={36} className="!h-7 sm:!h-9" />
        </Link>

        <div className="flex shrink-0 items-center gap-2">
          <div className="inline-flex items-center rounded-[4px] border border-[var(--color-border)] bg-[var(--color-card)] p-0.5">
            <button
              type="button"
              onClick={() => setPreviewTheme('buyer')}
              className={`cursor-pointer rounded-[3px] px-2.5 sm:px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] transition-colors ${
                activeTheme === 'buyer' ? 'bg-[var(--color-btn-bg)] text-[var(--color-btn-fg)]' : 'text-[var(--color-muted)]'
              }`}
            >
              Buyer
            </button>
            <button
              type="button"
              onClick={() => setPreviewTheme('seller')}
              className={`cursor-pointer rounded-[3px] px-2.5 sm:px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] transition-colors ${
                activeTheme === 'seller' ? 'bg-[var(--color-btn-bg)] text-[var(--color-btn-fg)]' : 'text-[var(--color-muted)]'
              }`}
            >
              Seller
            </button>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto my-auto grid w-full max-w-md items-center gap-10 py-6 sm:max-w-lg lg:max-w-5xl lg:grid-cols-2 lg:gap-12">
        {/* 3D Animated Logo Stage (replaces old rotating cube) */}
        <div className="order-2 hidden flex-col items-center justify-center text-center lg:order-1 lg:flex">
          <LogoStage3D compact />

          <Badge tone={activeTheme === 'seller' ? 'amber' : 'teal'} className="mt-7">
            Safe &amp; Private Marketplace
          </Badge>
          <p className="mt-3 max-w-xs text-sm text-[var(--color-muted)]">
            Where every price is a conversation. Toggle Buyer/Seller anytime to shift your entire workspace.
          </p>
        </div>

        {/* Auth card */}
        <div className="order-1 lg:order-2">
          <div className="glass fade-up relative overflow-hidden rounded-[20px] p-7 sm:p-10">
            <h1 className="font-display text-3xl sm:text-4xl font-medium text-[var(--color-fg)] leading-tight">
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

            <div className="mt-6 mb-6 grid grid-cols-2 rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surface-mint)]/70 p-1 text-xs">
              <button
                type="button"
                onClick={() => setTab('login')}
                className={`cursor-pointer rounded-[4px] px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] transition ${
                  tab === 'login' ? 'btn-grad' : 'text-[var(--color-muted)] hover:text-[var(--color-fg)]'
                }`}
              >
                Log in
              </button>
              <button
                type="button"
                onClick={() => setTab('register')}
                className={`cursor-pointer rounded-[4px] px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] transition ${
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
