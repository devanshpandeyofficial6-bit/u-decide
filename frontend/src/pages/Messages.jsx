import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { API, apiFetch } from '../lib/api';
import { PageHeader, EmptyState, ListRowSkeleton, Button, Badge, GradWord } from '../components/ui';
import RestrictedNotice, { LoginLink } from '../components/RestrictedNotice';

export default function Messages() {
  const { auth, isLoggedIn } = useAuth();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [conversations, setConversations] = useState([]);

  useEffect(() => {
    if (!isLoggedIn) { setLoading(false); return; }
    (async () => {
      try {
        const data = await apiFetch(`${API.chat}/conversations/${auth.id}`);
        setConversations(data || []);
      } catch (err) {
        showToast(err.message, true);
      } finally {
        setLoading(false);
      }
    })();
  }, [auth?.id, isLoggedIn, showToast]);

  if (!isLoggedIn) return <RestrictedNotice>You need to <LoginLink /> to see your messages.</RestrictedNotice>;

  return (
    <div className="mx-auto max-w-3xl px-5 py-8 sm:px-8 sm:py-10">
      <PageHeader
        eyebrow="Inbox"
        title={<>Your <GradWord>messages</GradWord></>}
        sub="Pick up negotiations right where you left off."
      />
      {loading ? (
        <ListRowSkeleton count={4} />
      ) : conversations.length === 0 ? (
        <EmptyState
          title="No conversations yet"
          description="Message a seller from any listing to ask questions or send a private offer."
          action={<Link to="/browse"><Button>Explore listings</Button></Link>}
        />
      ) : (
        <div className="space-y-3">
          {conversations.map((c, i) => (
            <Link
              key={`${c.listingId}-${c.partner}-${i}`}
              to={`/listing/${c.listingId}?partner=${encodeURIComponent(c.partner)}`}
              className="glass glass-hover flex items-center justify-between gap-4 rounded-2xl p-4"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-semibold text-[var(--color-fg)]">
                    Listing #{c.listingId}
                  </span>
                  {c.lastType === 'offer' && (
                    <Badge tone="amber">{c.lastStatus || 'Offer'}</Badge>
                  )}
                </div>
                <div className="mt-1 truncate text-sm text-[var(--color-muted)]">{c.lastMessage}</div>
              </div>
              <span className="font-bold grad-text text-lg shrink-0">→</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
