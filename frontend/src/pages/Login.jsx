import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Input, Button, ErrorText, Badge } from '../components/ui';
import logoMark from '../assets/logo-mark.png';

export default function Login() {
  const [tab, setTab] = useState('login');
  const { login, register } = useAuth();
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
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute left-1/4 top-1/4 h-96 w-96 rounded-full bg-[var(--color-mint)]/25 blur-[120px]" />
        <div className="absolute right-1/4 bottom-1/4 h-80 w-80 rounded-full bg-[var(--color-amber-bright)]/15 blur-[110px]" />
      </div>

      <Link to="/" className="absolute left-6 top-6 flex items-center gap-2.5 sm:left-10 sm:top-10">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--color-mint)]/70 bg-white/90 p-1 shadow-sm">
          <img src={logoMark} alt="" width="28" height="28" className="h-full w-full object-contain" />
        </div>
        <span className="font-display text-lg tracking-tight grad-text">Mol-Bhaav</span>
      </Link>

      <div className="grid w-full max-w-5xl items-center gap-12 lg:grid-cols-2">
        {/* Brand showcase */}
        <div className="order-2 hidden flex-col items-center justify-center text-center lg:order-1 lg:flex">
          <div className="relative h-64 w-64" style={{ perspective: '900px' }}>
            <div className="absolute inset-0 animate-spin-slow">
              <div className="absolute inset-0 flex items-center justify-center rounded-3xl border border-[var(--color-mint)]/80 bg-white/95 p-10 shadow-[0_24px_50px_-20px_rgba(15,118,110,0.22)]">
                <img src={logoMark} alt="" className="h-full w-full object-contain" />
              </div>
              <div
                className="absolute inset-0 flex items-center justify-center rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface-mint)]/50 opacity-50"
                style={{ transform: 'translateZ(50px)' }}
              >
                <img src={logoMark} alt="" className="h-2/3 w-2/3 object-contain" />
              </div>
            </div>
          </div>
          <Badge tone="teal" className="mt-10">Argon2id + HttpOnly Sessions</Badge>
          <p className="mt-3 max-w-xs text-sm text-[var(--color-muted)]">
            Where every price is a conversation. Sign in once to buy, negotiate, and sell effortlessly.
          </p>
        </div>

        {/* Auth card */}
        <div className="order-1 lg:order-2">
          <div className="glass fade-up relative overflow-hidden rounded-3xl p-7 sm:p-10">
            <h1 className="font-display text-2xl sm:text-3xl text-[var(--color-fg)] leading-tight">
              {tab === 'login' ? (
                <>Welcome back to <span className="grad-text">Mol-Bhaav</span></>
              ) : (
                <>Join <span className="grad-text">Mol-Bhaav</span></>
              )}
            </h1>
            <p className="mt-2 text-sm text-[var(--color-muted)]">
              {tab === 'login'
                ? 'Log in to browse, negotiate, and manage your deals.'
                : 'Create a free account in less than a minute.'}
            </p>

            <div className="mt-6 mb-6 inline-flex rounded-full border border-[var(--color-border)] bg-[var(--color-surface-mint)]/70 p-1 text-sm">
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
