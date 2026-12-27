import { useState, useRef, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { API, apiFetch } from '../lib/api';
import { CATEGORIES, formatPrice } from '../lib/format';
import { compressToWebP, formatBytes } from '../lib/image';
import { Field, Input, Textarea, Select, Button, ErrorText, GradWord, AmberWord, Badge } from '../components/ui';
import RestrictedNotice, { LoginLink } from '../components/RestrictedNotice';

export default function Sell() {
  const { isLoggedIn, mode } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    title: '', description: '', price: '', category: '', location: '',
    pickupLocation1: '', pickupLocation2: '', pickupLocation3: '',
  });
  const [imageFile, setImageFile] = useState(null);
  const [imageMeta, setImageMeta] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [optimizing, setOptimizing] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [suggestion, setSuggestion] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const analyzeSeqRef = useRef(0);
  const previewUrlRef = useRef(null);

  useEffect(() => () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
  }, []);

  if (!isLoggedIn) {
    return <RestrictedNotice>You need to <LoginLink /> before posting a listing.</RestrictedNotice>;
  }
  if (mode !== 'seller') {
    return (
      <RestrictedNotice>
        You’re currently in buying mode. <Link to="/choose-role" className="grad-text font-semibold">Switch to selling</Link> to post a listing.
      </RestrictedNotice>
    );
  }

  const runAutoFill = async (file, { overwrite = false, hint = '' } = {}) => {
    if (!file) return;
    const seq = ++analyzeSeqRef.current;
    setAnalyzing(true);
    try {
      const fd = new FormData();
      fd.set('image', file);
      if (hint.trim()) fd.set('hint', hint.trim());

      const data = await apiFetch(`${API.listings}/analyze-photo`, {
        method: 'POST',
        body: fd,
        timeoutMs: 26000,
      });

      if (seq !== analyzeSeqRef.current) return;
      setSuggestion(data);
      setForm((prev) => ({
        ...prev,
        title: (data.title && (overwrite || !prev.title.trim())) ? data.title : prev.title,
        description: (data.description && (overwrite || !prev.description.trim())) ? data.description : prev.description,
        category: (data.category && (overwrite || !prev.category)) ? data.category : prev.category,
        price:
          data.suggestedPrice && (overwrite || !String(prev.price).trim())
            ? String(data.suggestedPrice)
            : prev.price,
      }));
      showToast(data.message || 'Starting details added from your photo.', data.source !== 'ai' && !data.title);
    } catch {
      if (seq === analyzeSeqRef.current) {
        showToast('Could not auto-fill right now. You can enter details below.');
      }
    } finally {
      if (seq === analyzeSeqRef.current) setAnalyzing(false);
    }
  };

  const onFile = async (e) => {
    const original = e.target.files?.[0];
    if (!original) return;
    setOptimizing(true);
    setSuggestion(null);
    let webp = original;
    try {
      webp = await compressToWebP(original, { maxDimension: 1400, quality: 0.82 });
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      const nextUrl = URL.createObjectURL(webp);
      previewUrlRef.current = nextUrl;
      setImageFile(webp);
      setImagePreview(nextUrl);
      setImageMeta({
        originalBytes: original.size,
        optimizedBytes: webp.size,
        isWebP: webp.type === 'image/webp',
      });
    } finally {
      setOptimizing(false);
    }
    // Automatically suggest title, category, description & price right after photo loads
    runAutoFill(webp, { overwrite: false, hint: form.title });
  };

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.set(k, v));
      if (imageFile) fd.set('image', imageFile);

      const listing = await apiFetch(`${API.listings}`, {
        method: 'POST',
        body: fd,
        idempotent: true,
      });
      showToast('Listing published!');
      navigate(`/listing/${listing.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-8 sm:py-10">
      <div className="glass fade-up relative overflow-hidden rounded-3xl p-5 sm:p-9">
        <Badge tone="amber" className="mb-3">Seller Studio</Badge>
        <h1 className="font-display text-2xl sm:text-3xl text-[var(--color-fg)]">
          Tag something for <GradWord>sale</GradWord>
        </h1>
        <p className="mt-1.5 text-sm text-[var(--color-muted)]">
          Drop a photo to auto-fill details, then tweak anything so buyers can send <AmberWord>offers</AmberWord> right away.
        </p>

        <form onSubmit={onSubmit} className="mt-7 space-y-5">
          {/* Photo upload first for instant auto-fill workflow */}
          <div className="space-y-2.5">
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--color-mint)] bg-[var(--color-surface-mint)]/35 px-4 py-7 text-center transition hover:border-[var(--color-accent)] hover:bg-[var(--color-surface-mint)]/65">
              <input type="file" accept="image/*" className="hidden" onChange={onFile} />
              {optimizing ? (
                <span className="text-sm font-semibold text-[var(--color-accent)]">Preparing your photo…</span>
              ) : imagePreview ? (
                <>
                  <img src={imagePreview} alt="Preview" className="max-h-52 rounded-xl object-cover shadow-sm" />
                  <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2">
                    {imageMeta && (
                      <span className="inline-flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-1 text-xs font-semibold text-[var(--color-fg)] shadow-xs">
                        Photo ready · {formatBytes(imageMeta.optimizedBytes)}
                      </span>
                    )}
                    <span className="text-[11px] font-medium text-[var(--color-muted)] underline underline-offset-4">
                      Change photo
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-[var(--color-accent)]">
                    <rect x="3" y="3" width="18" height="18" rx="3" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <path d="M21 15l-5-5L5 21" />
                  </svg>
                  <span className="text-sm font-semibold text-[var(--color-fg)]">Add a photo to auto-fill details</span>
                  <span className="text-xs text-[var(--color-muted)]">JPG or PNG (up to 6 MB)</span>
                </>
              )}
            </label>

            {imageFile && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)]/75 px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2 text-xs text-[var(--color-muted)]">
                  {analyzing ? (
                    <>
                      <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-[var(--color-accent)]" />
                      <span className="font-medium text-[var(--color-fg)]">Drafting title, category, description and price…</span>
                    </>
                  ) : suggestion ? (
                    <span className="truncate text-[var(--color-fg)]/85">{suggestion.message}</span>
                  ) : (
                    <span>Want a fresh draft from this photo?</span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={analyzing || optimizing}
                  onClick={() => runAutoFill(imageFile, { overwrite: true, hint: form.title })}
                  className="shrink-0 cursor-pointer rounded-full border border-[var(--color-accent)]/35 bg-[var(--color-surface-mint)] px-3 py-1 text-[11px] font-semibold text-[var(--color-accent-deep)] transition hover:border-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {analyzing ? 'Drafting…' : 'Auto-fill again'}
                </button>
              </div>
            )}
          </div>

          <Field label="Title">
            <Input required maxLength={120} placeholder="e.g. Fujifilm X-T30 Mirrorless Camera" value={form.title} onChange={set('title')} />
          </Field>
          <Field label="Description" hint="Condition, age, accessories">
            <Textarea rows={4} maxLength={2000} placeholder="Share honest details so buyers feel confident…" value={form.description} onChange={set('description')} />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Field label="Asking price (₹)">
                <Input type="number" min="0" step="1" required placeholder="4500" value={form.price} onChange={set('price')} />
              </Field>
              {suggestion?.priceLow > 0 && suggestion?.priceHigh > 0 && (
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, price: String(suggestion.suggestedPrice) }))}
                  className="mt-1.5 inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface-mint)]/70 px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-muted)] transition hover:border-[var(--color-accent)] hover:text-[var(--color-fg)]"
                  title="Use suggested price"
                >
                  <span>Suggested range:</span>
                  <span className="font-mono font-semibold text-[var(--color-fg)]">
                    {formatPrice(suggestion.priceLow)} to {formatPrice(suggestion.priceHigh)}
                  </span>
                </button>
              )}
            </div>
            <Field label="Category">
              <Select value={form.category} onChange={set('category')}>
                <option value="">Choose category</option>
                {CATEGORIES.filter((c) => c.value).map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Location">
            <Input maxLength={120} placeholder="e.g. Indiranagar, Bengaluru" value={form.location} onChange={set('location')} />
          </Field>

          <fieldset className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-mint)]/45 p-4">
            <legend className="px-2 text-xs font-bold uppercase tracking-[0.12em] text-[var(--color-accent-deep)]">
              Pickup spots (optional)
            </legend>
            <p className="mb-3 text-xs text-[var(--color-muted)]">
              List up to 3 public spots where buyers can collect this item in person.
            </p>
            <div className="space-y-2.5">
              <Input placeholder="Spot 1: e.g. Metro Station Gate 2" maxLength={255} value={form.pickupLocation1} onChange={set('pickupLocation1')} />
              <Input placeholder="Spot 2: e.g. City Mall Main Entrance" maxLength={255} value={form.pickupLocation2} onChange={set('pickupLocation2')} />
              <Input placeholder="Spot 3" maxLength={255} value={form.pickupLocation3} onChange={set('pickupLocation3')} />
            </div>
          </fieldset>

          <Button type="submit" size="lg" disabled={busy || optimizing} className="w-full">
            {busy ? 'Publishing…' : 'Publish listing'}
          </Button>
          <ErrorText>{error}</ErrorText>
        </form>
      </div>
    </div>
  );
}
