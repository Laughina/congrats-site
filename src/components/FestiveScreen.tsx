import { ChevronLeft, ChevronRight } from 'lucide-react';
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
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(async () => {
      try {
        const response = await fetch(`/api/public/${slug}/wishes`);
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
      }
    }, 10000);
    return () => window.clearInterval(timer);
  }, [slug]);

  useEffect(() => {
    setIndex((current) => (wishes.length === 0 ? 0 : current % wishes.length));
  }, [wishes.length]);

  useEffect(() => {
    if (paused || wishes.length < 2) return;
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % wishes.length);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [paused, wishes.length]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'ArrowRight') {
        setIndex((current) => (wishes.length === 0 ? 0 : (current + 1) % wishes.length));
      }
      if (event.key === 'ArrowLeft') {
        setIndex((current) => (wishes.length === 0 ? 0 : (current - 1 + wishes.length) % wishes.length));
      }
      if (event.key === 'f' || event.key === 'F' || event.key === 'а' || event.key === 'А') {
        void toggleFullscreen();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [wishes.length]);

  const wish = wishes[index];

  return (
    <section className="festive public" data-occasion={occasion}>
      <div className="festive-top">
        <div>
          <div className="chip">{occasionLabel}</div>
          <strong style={{ display: 'block', marginTop: 8 }}>{title}</strong>
        </div>
        <a className="btn" href={backPath}>
          К странице
        </a>
      </div>

      <div className="festive-main">
        {closed ? (
          <div>
            <h1 className="festive-quote">Страница снята с публикации</h1>
            <p>Пожелания сохранены у организатора.</p>
          </div>
        ) : wish ? (
          <div key={wish.id} className="rise">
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

      <div className="festive-bottom">
        <span>{wishes.length > 0 ? `${index + 1} из ${wishes.length}` : 'Пока пусто'}</span>
        <div className="inline">
          <button
            className="btn festive-arrow"
            type="button"
            aria-label="Предыдущее пожелание"
            title="Предыдущее пожелание"
            disabled={closed || wishes.length < 2}
            onClick={() => setIndex((current) => (current - 1 + wishes.length) % wishes.length)}
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <button className="btn" type="button" onClick={() => setPaused((value) => !value)}>
            {paused ? 'Продолжить' : 'Пауза'}
          </button>
          <button
            className="btn festive-arrow"
            type="button"
            aria-label="Следующее пожелание"
            title="Следующее пожелание"
            disabled={closed || wishes.length < 2}
            onClick={() => setIndex((current) => (current + 1) % wishes.length)}
          >
            <ChevronRight size={20} aria-hidden="true" />
          </button>
          <button className="btn" type="button" onClick={() => void toggleFullscreen()}>
            На весь экран
          </button>
        </div>
      </div>
    </section>
  );
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }
    await document.documentElement.requestFullscreen();
  } catch {
    // Полный экран может быть запрещён браузером. Экран и без этого занимает всю страницу.
  }
}
