import { useState, type FormEvent } from 'react';
import { useHydrated } from './useHydrated';

type Props = {
  slug: string;
};

export default function WishForm({ slug }: Props) {
  const [authorName, setAuthorName] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);
  const hydrated = useHydrated();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const author = String(form.get('authorName') ?? authorName);
    const message = String(form.get('text') ?? text);
    setAuthorName(author);
    setText(message);
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/public/${slug}/wishes`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ authorName: author, text: message }),
      });
      const data = (await response.json()) as { error?: string; message?: string };
      if (!response.ok) {
        setError(data.error ?? 'Не удалось отправить пожелание.');
        return;
      }
      setDone(true);
      setAuthorName('');
      setText('');
    } catch {
      setError('Нет связи с сервером.');
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <div className="panel" id="wish-form" style={{ padding: 20 }} data-testid="wish-success" role="status">
        <p className="eyebrow">Отправлено</p>
        <h2 className="serif" style={{ margin: '0 0 8px', fontSize: '2.2rem' }}>
          Пожелание ожидает проверки
        </h2>
        <p className="muted">
          Спасибо! Пожелание отправлено и ожидает проверки. На странице оно появится, когда организатор его одобрит.
        </p>
        <button className="btn btn-ghost" type="button" onClick={() => setDone(false)}>
          Отправить ещё одно
        </button>
      </div>
    );
  }

  return (
    <form className="form panel" id="wish-form" data-hydrated={hydrated ? 'yes' : 'no'} style={{ padding: 20 }} onSubmit={onSubmit}>
      <div>
        <p className="eyebrow">Гость</p>
        <h2 className="serif" style={{ margin: 0, fontSize: '2.2rem' }}>
          Оставить пожелание
        </h2>
      </div>
      <label className="field">
        <span>Ваше имя</span>
        <input
          autoComplete="name"
          id="authorName"
          name="authorName"
          value={authorName}
          onChange={(event) => setAuthorName(event.target.value)}
          maxLength={60}
          required
        />
      </label>
      <label className="field">
        <span>Текст пожелания</span>
        <textarea
          id="wishText"
          name="text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={1000}
          required
        />
        <small className="counter" aria-hidden="true">{text.length} / 1000</small>
      </label>
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      <button className="btn btn-accent" type="submit" disabled={pending}>
        {pending ? 'Отправляем…' : 'Отправить пожелание'}
      </button>
    </form>
  );
}
