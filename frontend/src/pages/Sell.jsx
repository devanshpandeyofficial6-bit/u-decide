import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { API, apiFetch } from '../lib/api';
import { CATEGORIES } from '../lib/format';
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
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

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

  const onFile = async (e) => {
    const original = e.target.files?.[0];
    if (!original) return;
    setOptimizing(true);
    try {
      const webp = await compressToWebP(original, { maxDimension: 1400, quality: 0.82 });
      setImageFile(webp);
      setImagePreview(URL.createObjectURL(webp));
      setImageMeta({
        originalBytes: original.size,
        optimizedBytes: webp.size,
        isWebP: webp.type === 'image/webp',
      });
    } finally {
      setOptimizing(false);
    }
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
    <div className="mx-auto max-w-2xl px-5 py-8 sm:px-8 sm:py-10">
      <div className="glass fade-up relative overflow-hidden rounded-3xl p-6 sm:p-9">
        <Badge tone="amber" className="mb-3">Seller Studio</Badge>
        <h1 className="font-display text-2xl sm:text-3xl text-[var(--color-fg)]">
          Tag something for <GradWord>sale</GradWord>
        </h1>
        <p className="mt-1.5 text-sm text-[var(--color-muted)]">
          Photos are automatically converted to crisp <AmberWord>WebP</AmberWord> for blazing-fast browsing.
        </p>

        <form onSubmit={onSubmit} className="mt-7 space-y-5">
          <Field label="Title">
            <Input required maxLength={120} placeholder="e.g. Fujifilm X-T30 Mirrorless Camera" value={form.title} onChange={set('title')} />
          </Field>
          <Field label="Description" hint="Condition, age, accessories">
            <Textarea rows={4} maxLength={2000} placeholder="Share honest details so buyers feel confident…" value={form.description} onChange={set('description')} />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Asking price (₹)">
              <Input type="number" min="0" step="1" required placeholder="4500" value={form.price} onChange={set('price')} />
            </Field>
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
              <Input placeholder="Spot 1 — e.g. Metro Station Gate 2" maxLength={255} value={form.pickupLocation1} onChange={set('pickupLocation1')} />
              <Input placeholder="Spot 2 — e.g. City Mall Main Entrance" maxLength={255} value={form.pickupLocation2} onChange={set('pickupLocation2')} />
              <Input placeholder="Spot 3" maxLength={255} value={form.pickupLocation3} onChange={set('pickupLocation3')} />
            </div>
          </fieldset>

          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--color-mint)] bg-[var(--color-surface-mint)]/35 px-4 py-8 text-center transition hover:border-[var(--color-accent)] hover:bg-[var(--color-surface-mint)]/65">
            <input type="file" accept="image/*" className="hidden" onChange={onFile} />
            {optimizing ? (
              <span className="text-sm font-semibold text-[var(--color-accent)]">Optimizing photo to WebP…</span>
            ) : imagePreview ? (
              <>
                <img src={imagePreview} alt="Preview" className="max-h-48 rounded-xl object-cover shadow-sm" />
                {imageMeta && (
                  <span className="mt-1 inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[var(--color-accent-deep)] shadow-xs">
                    {imageMeta.isWebP ? 'WebP ready' : 'Image ready'} · {formatBytes(imageMeta.optimizedBytes)}
                    {imageMeta.optimizedBytes < imageMeta.originalBytes && (
                      <span className="text-[var(--color-amber-deep)]">
                        (saved {Math.round((1 - imageMeta.optimizedBytes / imageMeta.originalBytes) * 100)}%)
                      </span>
                    )}
                  </span>
                )}
              </>
            ) : (
              <>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-[var(--color-accent)]">
                  <rect x="3" y="3" width="18" height="18" rx="3" />
                  <circle cx="8.5" cy="8.5" r="1.5" />
                  <path d="M21 15l-5-5L5 21" />
                </svg>
                <span className="text-sm font-semibold text-[var(--color-fg)]">Click to upload a photo</span>
                <span className="text-xs text-[var(--color-muted)]">Auto-compressed to WebP (up to 6 MB)</span>
              </>
            )}
          </label>

          <Button type="submit" size="lg" disabled={busy || optimizing} className="w-full">
            {busy ? 'Publishing…' : 'Publish listing'}
          </Button>
          <ErrorText>{error}</ErrorText>
        </form>
      </div>
    </div>
  );
}
