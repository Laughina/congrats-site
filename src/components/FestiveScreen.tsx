import { ChevronLeft, ChevronRight, Maximize, Minimize, Pause, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { OccasionId } from '../shared/occasions';
import type { WishDto } from '../shared/types';

type Props = {
  slug: string;
  occasion: OccasionId;
  occasionLabel: string;
  recipientName: string;
  title: string;
  initialWishes: WishDto[];
  backPath: string;
};

export default function FestiveScreen({
  slug,
  occasion,
  occasionLabel,
  recipientName,
  title,
  initialWishes,
  backPath,
}: Props) {
  const [wishes, setWishes] = useState(initialWishes);
  const [currentId, setCurrentId] = useState(initialWishes[0]?.id);
  const index = Math.max(0, wishes.findIndex((wish) => wish.id === currentId));
  const wish = wishes[index];
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState(false);
  const [paused, setPaused] = useState(false);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    async function refresh() {
      try {
        const response = await fetch(`/api/public/${slug}/wishes`, { signal: controller.signal });
        if (response.status === 404) {
          setClosed(true);
          return;
        }
        if (!response.ok) return;
        const data = (await response.json()) as { wishes?: WishDto[] };
        if (data.wishes) {
          setClosed(false);
          setWishes(data.wishes);
        }
      } catch {
        // Сеть моргнула — оставляем то, что уже на экране.
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(refresh, 10000);
      }
    }
    timer = window.setTimeout(refresh, 10000);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [slug]);

  const canMove = !closed && wishes.length > 1;
  const previous = (wishes[index - 1] ?? wishes.at(-1))?.id;
  const next = (wishes[index + 1] ?? wishes[0])?.id;

  useEffect(() => {
    if (paused || !canMove) return;
    const timer = window.setTimeout(() => setCurrentId(next), 8000);
    return () => window.clearTimeout(timer);
  }, [paused, canMove, next, wish?.id]);

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      setFullscreenError(false);
    } catch {
      setFullscreenError(true);
    }
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (canMove && event.key === 'ArrowRight') setCurrentId(next);
      if (canMove && event.key === 'ArrowLeft') setCurrentId(previous);
      if (!event.repeat && ['f', 'F', 'а', 'А'].includes(event.key)) void toggleFullscreen();
    }
    const sync = () => setFullscreen(Boolean(document.fullscreenElement));
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', sync);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', sync);
    };
  }, [canMove, previous, next]);

  return (
    <section className="festive public" data-occasion={occasion}>
      <div className="festive-top">
        <div>
          <div className="chip">{occasionLabel}</div>
          <strong>{title}</strong>
        </div>
        <a className="btn" href={backPath}>
          К странице
        </a>
      </div>

      <div className="festive-main" key={closed ? "closed" : wish?.id}>
        {closed ? (
          <div>
            <h1 className="festive-quote">Страница снята с публикации</h1>
            <p>Пожелания сохранены у организатора.</p>
          </div>
        ) : wish ? (
          <div className="rise">
            <p className="eyebrow" style={{ color: 'inherit' }}>
              Для {recipientName}
            </p>
            <blockquote className="festive-quote">{wish.text}</blockquote>
            <p className="festive-author">{wish.authorName}</p>
          </div>
        ) : (
          <div>
            <p className="eyebrow" style={{ color: 'inherit' }}>
              Для {recipientName}
            </p>
            <h1 className="festive-quote">Одобренные пожелания появятся здесь</h1>
          </div>
        )}
      </div>

      {fullscreenError && <p role="status">Браузер не поддерживает полноэкранный режим.</p>}
      <div className="festive-bottom">
        <span>{closed ? 'Показ остановлен' : wishes.length > 0 ? `${index + 1} из ${wishes.length}` : 'Пока пусто'}</span>
        <div className="inline">
          <button
            className="btn festive-arrow"
            type="button"
            aria-label="Предыдущее пожелание"
            title="Предыдущее пожелание"
            disabled={!canMove}
            onClick={() => setCurrentId(previous)}
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <button className="btn festive-arrow" type="button" disabled={!canMove}
            aria-label={paused ? 'Продолжить' : 'Пауза'} title={paused ? 'Продолжить' : 'Пауза'}
            onClick={() => setPaused((value) => !value)}>
            {paused ? <Play size={18} aria-hidden="true" /> : <Pause size={18} aria-hidden="true" />}
          </button>
          <button
            className="btn festive-arrow"
            type="button"
            aria-label="Следующее пожелание"
            title="Следующее пожелание"
            disabled={!canMove}
            onClick={() => setCurrentId(next)}
          >
            <ChevronRight size={20} aria-hidden="true" />
          </button>
          <button className="btn festive-arrow" type="button" onClick={() => void toggleFullscreen()}
            aria-label={fullscreen ? 'Выйти из полноэкранного режима' : 'На весь экран'}
            title={fullscreen ? 'Выйти из полноэкранного режима' : 'На весь экран'}>
            {fullscreen ? <Minimize size={18} aria-hidden="true" /> : <Maximize size={18} aria-hidden="true" />}
          </button>
        </div>
      </div>
    </section>
  );
}
