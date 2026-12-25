import { Link } from 'react-router-dom';
import { EmptyState } from './ui';

export function LoginLink() {
  return <Link to="/login" className="grad-text font-bold underline decoration-[var(--color-mint)] underline-offset-4">log in</Link>;
}

export default function RestrictedNotice({ children }) {
  return (
    <div className="mx-auto max-w-2xl px-5 py-16">
      <EmptyState title="Access required">
        <p className="mt-1 text-sm text-[var(--color-muted)]">{children}</p>
      </EmptyState>
    </div>
  );
}
