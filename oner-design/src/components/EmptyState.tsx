import type { EmptyStateProps } from '../contracts/binding';
import { Button } from './Button';

/** App-bound sections with no records deep-link into the owning app (§2.2, step 6). */
export function EmptyState({ title, body, deepLink }: EmptyStateProps) {
  return (
    <div className="empty">
      <p className="empty__title">{title}</p>
      <p className="empty__body">{body}</p>
      {deepLink && <Button href={deepLink.href}>{deepLink.label}</Button>}
    </div>
  );
}