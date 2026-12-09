import { useMemo, useState } from 'react';
import { useHydrated } from './useHydrated';
import { formatWhen } from '../shared/format';
import type { WishStatus } from '../shared/labels';
import type { WishDto } from '../shared/types';

type Filter = 'pending' | 'approved' | 'rejected' | 'all';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'pending', label: 'Ожидают' },
  { id: 'approved', label: 'Одобренные' },
  { id: 'rejected', label: 'Отклонённые' },
  { id: 'all', label: 'Все' },
];

type Props = {
  initialWishes: WishDto[];
};

export default function ModerationList({ initialWishes }: Props) {
  const [wishes, setWishes] = useState(initialWishes);
  const [filter, setFilter] = useState<Filter>('pending');
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const hydrated = useHydrated();

  const visible = useMemo(
    () => wishes.filter((wish) => filter === 'all' || wish.status === filter),
    [wishes, filter],
  );

  async function decide(id: string, status: Extract<WishStatus, 'approved' | 'rejected'>) {
    const snapshot = wishes;
    const statusLabel = status === 'approved' ? 'Одобрено' : 'Отклонено';
    setWishes((current) => current.map((wish) => (wish.id === id ? { ...wish, status, statusLabel } : wish)));
    setBusyId(id);
    setError(null);
    try {
      const response = await fetch(`/api/wishes/${id}/status`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = (await response.json()) as { wish?: WishDto; error?: string };
      if (!response.ok || !data.wish) {
        setWishes(snapshot);
        setError(data.error ?? 'Не удалось изменить статус.');
        return;
      }
      setWishes((current) => current.map((wish) => (wish.id === id ? data.wish! : wish)));
    } catch {
      setWishes(snapshot);
      setError('Нет связи с сервером.');
    } finally {
      setBusyId(null);
    }
  }

  const counts = {
    pending: wishes.filter((wish) => wish.status === 'pending').length,
    approved: wishes.filter((wish) => wish.status === 'approved').length,
    rejected: wishes.filter((wish) => wish.status === 'rejected').length,
  };

  return (
    <div data-hydrated={hydrated ? 'yes' : 'no'}>
      <div className="filters" role="tablist" aria-label="Фильтр пожеланий">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            className="btn btn-ghost"
            aria-pressed={filter === item.id}
            onClick={() => setFilter(item.id)}
          >
            {item.label}
            {item.id !== 'all' ? ` · ${counts[item.id]}` : ''}
          </button>
        ))}
      </div>
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      {visible.length === 0 ? (
        <div className="panel empty">
          <p>В этой группе пока пусто.</p>
        </div>
      ) : (
        <div className="wish-list">
          {visible.map((wish) => (
            <article className="panel wish" key={wish.id} data-status={wish.status}>
              <div className="meta-row">
                <strong>{wish.authorName}</strong>
                <span className={badgeClass(wish.status)}>{wish.statusLabel}</span>
                <span className="muted">{formatWhen(wish.createdAt)}</span>
              </div>
              <blockquote>{wish.text}</blockquote>
              <div className="inline" style={{ marginTop: 12 }}>
                {wish.status !== 'approved' && (
                  <button
                    className="btn btn-accent"
                    type="button"
                    disabled={busyId === wish.id}
                    onClick={() => decide(wish.id, 'approved')}
                  >
                    Одобрить
                  </button>
                )}
                {wish.status !== 'rejected' && (
                  <button
                    className="btn btn-danger"
                    type="button"
                    disabled={busyId === wish.id}
                    onClick={() => decide(wish.id, 'rejected')}
                  >
                    Отклонить
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function badgeClass(status: WishStatus): string {
  if (status === 'approved') return 'badge badge-ok';
  if (status === 'rejected') return 'badge badge-no';
  return 'badge badge-wait';
}
