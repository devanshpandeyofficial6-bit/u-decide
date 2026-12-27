import { useEffect, useState, useCallback, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { API, apiFetch } from '../lib/api';
import { CATEGORIES, isNewListing } from '../lib/format';
import { useDebounce } from '../lib/hooks';
import { useToast } from '../context/ToastContext';
import {
  PageHeader,
  Input,
  Select,
  Button,
  EmptyState,
  ListingGridSkeleton,
  Pagination,
  GradWord,
  Badge,
} from '../components/ui';
import ListingCard from '../components/ListingCard';

const EMPTY_FILTERS = {
  q: '',
  category: '',
  location: '',
  minPrice: '',
  maxPrice: '',
  sort: 'newest',
};

const PAGE_LIMIT = 12;

export default function Browse() {
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [listings, setListings] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [filters, setFilters] = useState(() => ({
    ...EMPTY_FILTERS,
    category: searchParams.get('category') || '',
  }));
  const [page, setPage] = useState(1);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const abortRef = useRef(null);

  // Debounce free-text & numeric filter inputs (300ms)
  const debouncedQ = useDebounce(filters.q, 300);
  const debouncedLocation = useDebounce(filters.location, 300);
  const debouncedMin = useDebounce(filters.minPrice, 350);
  const debouncedMax = useDebounce(filters.maxPrice, 350);

  // Reset to page 1 when filter values change
  useEffect(() => {
    setPage(1);
  }, [debouncedQ, debouncedLocation, debouncedMin, debouncedMax, filters.category, filters.sort]);

  const load = useCallback(async (params, targetPage) => {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    const qs = new URLSearchParams();
    qs.set('page', String(targetPage));
    qs.set('limit', String(PAGE_LIMIT));
    Object.entries(params).forEach(([k, v]) => {
      if (v !== '' && v !== null && v !== undefined) qs.set(k, String(v));
    });

    try {
      const data = await apiFetch(`${API.listings}?${qs.toString()}`, {
        signal: controller.signal,
      });
      setListings(data.listings || []);
      setPagination(data.pagination || null);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      showToast(err.message, true);
      setListings([]);
      setPagination(null);
    } finally {
      if (abortRef.current === controller) setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load(
      {
        q: debouncedQ,
        category: filters.category,
        location: debouncedLocation,
        minPrice: debouncedMin,
        maxPrice: debouncedMax,
        sort: filters.sort,
      },
      page
    );
    return () => abortRef.current?.abort();
  }, [debouncedQ, debouncedLocation, debouncedMin, debouncedMax, filters.category, filters.sort, page, load]);

  const hasActiveFilters = Boolean(
    filters.q || filters.category || filters.location || filters.minPrice || filters.maxPrice
  );
  const freshListings = !hasActiveFilters && page === 1 ? listings.filter(isNewListing).slice(0, 6) : [];

  const resetFilters = () => {
    setFilters(EMPTY_FILTERS);
    setPage(1);
  };

  return (
    <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-10">
      <PageHeader
        eyebrow="Live Marketplace"
        title={<>Browse <GradWord>listings</GradWord></>}
        sub="Discover great local finds, send a fair offer, and agree on your price."
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="lg:hidden"
            onClick={() => setMobileFiltersOpen((v) => !v)}
          >
            {mobileFiltersOpen ? 'Hide filters' : 'Filters'}
          </Button>
        }
      />

      {/* Category quick chips */}
      <div className="no-scrollbar mb-5 flex gap-2 overflow-x-auto pb-2" role="tablist" aria-label="Categories">
        {CATEGORIES.map((c) => {
          const active = filters.category === c.value;
          return (
            <button
              key={c.value || 'all'}
              type="button"
              onClick={() => setFilters((f) => ({ ...f, category: c.value }))}
              className={`shrink-0 cursor-pointer rounded-[4px] border px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] transition ${
                active
                  ? 'border-transparent btn-grad'
                  : 'border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-muted)] hover:border-[var(--color-fg)] hover:text-[var(--color-fg)]'
              }`}
            >
              {c.label}
            </button>
          );
        })}
      </div>

      {/* Debounced Search & Filter Bar */}
      <div className="glass mb-8 rounded-2xl p-3.5 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-muted)]"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="M21 21l-4.35-4.35" />
            </svg>
            <Input
              aria-label="Search listings"
              className="pl-10 pr-9"
              placeholder="Search cameras, laptops, desks…"
              value={filters.q}
              onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
            />
            {filters.q && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setFilters((f) => ({ ...f, q: '' }))}
                className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-[var(--color-muted)] hover:text-[var(--color-fg)]"
              >
                ×
              </button>
            )}
          </div>

          <div className={`${mobileFiltersOpen ? 'grid' : 'hidden'} grid-cols-1 min-[420px]:grid-cols-2 gap-2.5 sm:grid-cols-4 lg:flex lg:items-center`}>
            <Input
              aria-label="Location filter"
              className="lg:w-36"
              placeholder="City / area"
              value={filters.location}
              onChange={(e) => setFilters((f) => ({ ...f, location: e.target.value }))}
            />
            <Input
              aria-label="Minimum price"
              className="lg:w-28"
              type="number"
              min="0"
              placeholder="Min ₹"
              value={filters.minPrice}
              onChange={(e) => setFilters((f) => ({ ...f, minPrice: e.target.value }))}
            />
            <Input
              aria-label="Maximum price"
              className="lg:w-28"
              type="number"
              min="0"
              placeholder="Max ₹"
              value={filters.maxPrice}
              onChange={(e) => setFilters((f) => ({ ...f, maxPrice: e.target.value }))}
            />
            <Select
              aria-label="Sort listings"
              className="lg:w-40"
              value={filters.sort}
              onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value }))}
            >
              <option value="newest">Newest first</option>
              <option value="price_asc">Price: Low → High</option>
              <option value="price_desc">Price: High → Low</option>
              <option value="oldest">Oldest first</option>
            </Select>
            {hasActiveFilters && (
              <Button type="button" variant="ghost" size="sm" onClick={resetFilters}>
                Reset
              </Button>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <ListingGridSkeleton count={8} />
      ) : listings.length === 0 ? (
        <EmptyState
          title={hasActiveFilters ? 'No matching listings found' : 'The marketplace is waiting for its first find'}
          description={
            hasActiveFilters
              ? 'Try clearing a filter, loosening your price range, or searching with a broader keyword.'
              : 'Be the first to list something and start a conversation with local buyers.'
          }
          action={
            <>
              {hasActiveFilters && (
                <Button variant="outline" onClick={resetFilters}>Clear all filters</Button>
              )}
              <Link to="/sell">
                <Button variant="amber">Post a listing</Button>
              </Link>
            </>
          }
        />
      ) : (
        <>
          {freshListings.length > 0 && (
            <section className="mb-12">
              <div className="mb-4 flex items-center gap-2.5">
                <h2 className="font-display text-xl text-[var(--color-fg)]">Just listed</h2>
                <Badge tone="amber">Last 48h</Badge>
              </div>
              <div className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3 sm:gap-5">
                {freshListings.map((l) => (
                  <div key={l.id} className="w-[74vw] max-w-64 shrink-0 snap-start sm:w-64">
                    <ListingCard listing={l} />
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="grid grid-cols-1 gap-4 min-[460px]:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
            {listings.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>

          <Pagination
            pagination={pagination}
            onPageChange={(nextPage) => {
              setPage(nextPage);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </>
      )}
    </div>
  );
}
