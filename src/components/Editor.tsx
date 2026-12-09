import { useState, type FormEvent } from 'react';
import { OCCASIONS } from '../shared/occasions';
import { PAGE_STATUS_LABEL, type PageStatus } from '../shared/labels';
import type { PageDto } from '../shared/types';
import { validateCoverFile } from '../shared/validate';
import CopyButton from './CopyButton';
import QrCard from './QrCard';
import { useHydrated } from './useHydrated';

type Props = {
  page: PageDto | null;
  publicUrl: string | null;
  screenUrl: string | null;
  initialNotice?: string | null;
};

type SaveResponse = { page?: PageDto; error?: string };

export default function Editor({ page: initialPage, publicUrl, screenUrl, initialNotice }: Props) {
  const [page, setPage] = useState<PageDto | null>(initialPage);
  const [occasion, setOccasion] = useState(initialPage?.occasion ?? '');
  const [recipientName, setRecipientName] = useState(initialPage?.recipientName ?? '');
  const [title, setTitle] = useState(initialPage?.title ?? '');
  const [greeting, setGreeting] = useState(initialPage?.greeting ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(initialPage?.coverUrl ?? null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(initialNotice ?? null);
  const [pending, setPending] = useState(false);
  const [link, setLink] = useState(publicUrl);
  const [screenLink, setScreenLink] = useState(screenUrl);
  const hydrated = useHydrated();

  function remember(saved: PageDto) {
    setPage(saved);
    const origin = window.location.origin;
    setLink(`${origin}${saved.publicPath}`);
    setScreenLink(`${origin}${saved.screenPath}`);
    if (saved.coverUrl) setPreview(saved.coverUrl);
    const next = `/cabinet/${saved.id}`;
    if (window.location.pathname !== next) {
      window.history.pushState({}, '', next);
    }
  }

  function onCover(next: File | null) {
    if (!next) return;
    const reason = validateCoverFile(next);
    if (reason) {
      // Текст поздравления остаётся в полях. Меняется только сообщение об ошибке.
      setError(reason);
      setNotice(null);
      return;
    }
    setError(null);
    setFile(next);
    setPreview(URL.createObjectURL(next));
  }

  async function save(): Promise<PageDto | null> {
    const form = new FormData();
    form.set('occasion', occasion);
    form.set('recipientName', recipientName);
    form.set('title', title);
    form.set('greeting', greeting);
    if (file) form.set('cover', file);

    const response = await fetch(page ? `/api/pages/${page.id}` : '/api/pages', {
      method: page ? 'PUT' : 'POST',
      body: form,
    });
    const data = (await response.json()) as SaveResponse;
    if (!response.ok || !data.page) {
      setError(data.error ?? 'Не удалось сохранить страницу.');
      setNotice(null);
      return null;
    }
    setError(null);
    setFile(null);
    return data.page;
  }

  async function onDraft(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    try {
      const saved = await save();
      if (!saved) return;
      remember(saved);
      setNotice('Черновик сохранён. Обновите страницу — текст и обложка на месте.');
    } finally {
      setPending(false);
    }
  }

  async function onPublish() {
    setPending(true);
    try {
      const saved = await save();
      if (!saved) return;
      const response = await fetch(`/api/pages/${saved.id}/publish`, { method: 'POST' });
      const data = (await response.json()) as SaveResponse;
      if (!response.ok || !data.page) {
        remember(saved);
        setError(data.error ?? 'Не удалось опубликовать.');
        setNotice(null);
        return;
      }
      remember(data.page);
      setNotice('Страница опубликована. Ссылку можно отправить гостям и получателю.');
    } finally {
      setPending(false);
    }
  }

  async function onUnpublish() {
    if (!page) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/pages/${page.id}/unpublish`, { method: 'POST' });
      const data = (await response.json()) as SaveResponse;
      if (!response.ok || !data.page) {
        setError(data.error ?? 'Не удалось снять страницу с публикации.');
        return;
      }
      remember(data.page);
      setNotice('Страница снята с публикации. Ссылка больше не открывается, текст и пожелания сохранены.');
    } finally {
      setPending(false);
    }
  }

  const status: PageStatus = page?.status ?? 'draft';
  const linkNote =
    status === 'published'
      ? 'Страница открыта. Эту ссылку можно подарить получателю и отправить гостям.'
      : status === 'unpublished'
        ? 'Ссылка сохранена, но сейчас не открывается. Публикация вернёт ту же страницу и одобренные пожелания.'
        : 'Адрес уже есть, но до публикации страница по нему не откроется.';

  return (
    <div className="editor-layout" data-hydrated={hydrated ? 'yes' : 'no'}>
      {pending && <div className="progress" aria-hidden="true" />}
      <form className="form" onSubmit={onDraft}>
        {notice && <p className="notice">{notice}</p>}
        {error && (
          <p className="alert" role="alert" data-testid="form-error">
            {error}
          </p>
        )}

        <div className="field">
          <span className="label">Повод</span>
          <div className="occasions">
            {OCCASIONS.map((item) => (
              <label className="occasion" key={item.id} data-occasion={item.id}>
                <input
                  type="radio"
                  name="occasion"
                  value={item.id}
                  checked={occasion === item.id}
                  required
                  onChange={() => setOccasion(item.id)}
                />
                <strong>{item.label}</strong>
                <small>{item.hint}</small>
              </label>
            ))}
          </div>
        </div>

        <label className="field">
          <span>Имя получателя</span>
          <input
            id="recipientName"
            name="recipientName"
            value={recipientName}
            onChange={(event) => setRecipientName(event.target.value)}
            maxLength={60}
            required
          />
        </label>

        <label className="field">
          <span>Заголовок</span>
          <input
            id="title"
            name="title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={120}
            required
          />
        </label>

        <label className="field">
          <span>Текст поздравления</span>
          <textarea
            id="greeting"
            name="greeting"
            value={greeting}
            onChange={(event) => setGreeting(event.target.value)}
            maxLength={4000}
            required
          />
        </label>

        <div className="field">
          <span className="label" id="cover-label">
            Обложка
          </span>
          <div className="cover-box">
            {preview ? (
              <img src={preview} alt="Предпросмотр обложки" />
            ) : (
              <div className="cover-empty">Файл ещё не выбран. Подойдут JPEG, PNG и WebP до 5 МБ.</div>
            )}
            <div className="cover-tools">
              <label className="btn btn-ghost">
                {preview ? 'Заменить обложку' : 'Выбрать обложку'}
                <input
                  id="cover"
                  className="file-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  aria-labelledby="cover-label"
                  onChange={(event) => {
                    const next = event.target.files?.[0] ?? null;
                    event.target.value = '';
                    onCover(next);
                  }}
                />
              </label>
              <span className="muted">Сервер уменьшит файл и сохранит WebP для телефона.</span>
            </div>
          </div>
        </div>

        <div className="inline">
          <button className="btn btn-ghost" type="submit" disabled={pending}>
            {pending ? 'Сохраняем…' : 'Сохранить черновик'}
          </button>
          <button className="btn btn-accent" type="button" onClick={onPublish} disabled={pending}>
            {status === 'unpublished' ? 'Опубликовать снова' : 'Опубликовать'}
          </button>
          {status === 'published' && (
            <button className="btn btn-danger" type="button" onClick={onUnpublish} disabled={pending}>
              Снять с публикации
            </button>
          )}
        </div>

        {page && (
          <p>
            <a href={`/cabinet/${page.id}/moderation`}>
              Пожелания
              {page.pendingCount > 0 ? ` (${page.pendingCount})` : ''}
            </a>
          </p>
        )}

        {link && (
          <section className="panel" style={{ padding: 16 }}>
            <p className="eyebrow">Ссылка</p>
            <p data-testid="page-status" style={{ marginTop: 0 }}>
              {PAGE_STATUS_LABEL[status]}
            </p>
            <p className="muted">{linkNote}</p>
            <p className="share-url">{link}</p>
            <input className="file-input" data-testid="public-link" readOnly value={link} aria-label="Публичная ссылка" />
            <CopyButton url={link} />
            {screenLink && status === 'published' && (
              <p>
                <a href={screenLink}>Открыть праздничный экран</a>
              </p>
            )}
          </section>
        )}

        {link && status === 'published' && <QrCard url={link} />}
      </form>

      <aside className={`preview panel public`} data-occasion={occasion || 'celebration'}>
        <div className="hero-cover" style={{ minHeight: 180, borderRadius: 0 }}>
          {preview && <img src={preview} alt="" />}
          <div className="veil" />
          <div className="hero-copy" style={{ minHeight: 180 }}>
            <span className="chip">{OCCASIONS.find((item) => item.id === occasion)?.label ?? 'Повод'}</span>
            <h3>{title || 'Заголовок поздравления'}</h3>
            <p>{recipientName ? `Для ${recipientName}` : 'Имя получателя'}</p>
          </div>
        </div>
        <div className="preview-body">
          <p className="eyebrow">Как увидят гости</p>
          <p style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}>
            {greeting || 'Текст поздравления появится здесь, пока вы его печатаете.'}
          </p>
        </div>
      </aside>
    </div>
  );
}
