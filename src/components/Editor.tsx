import { useEffect, useState, type FormEvent } from 'react';
import { greetings } from '../shared/greetings';
import { OCCASIONS, isOccasion, type OccasionId } from '../shared/occasions';
import { PAGE_STATUS_LABEL, type PageStatus } from '../shared/labels';
import type { PageDto } from '../shared/types';
import { validateCoverFile } from '../shared/validate';
import GuestNote from './GuestNote';
import CopyButton from './CopyButton';
import QrCard from './QrCard';
import { useHydrated } from './useHydrated';

type Props = {
  page: PageDto | null;
  guest: boolean;
  publicUrl: string | null;
  screenUrl: string | null;
  sample?: OccasionId;
  initialNotice?: string | null;
};

type SaveResponse = { page?: PageDto; error?: string };

export default function Editor({ page: initialPage, publicUrl, screenUrl, initialNotice, sample, guest }: Props) {
  const example = sample && greetings[sample];
  const [date, setDate] = useState('');
  const [keep, setKeep] = useState(initialPage?.gallery ?? []);
  const [photos, setPhotos] = useState<File[]>([]);
  const [thumbs, setThumbs] = useState<string[]>([]);
  useEffect(() => {
    if (initialPage?.eventAt) {
      const d = new Date(initialPage.eventAt);
      setDate(new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16));
    }
  }, [initialPage?.eventAt]);
  useEffect(() => {
    const urls = photos.map(file => URL.createObjectURL(file));
    setThumbs(urls);
    return () => urls.forEach(url=>URL.revokeObjectURL(url));
  },[photos]);
  const [page, setPage] = useState<PageDto | null>(initialPage);
  const [occasion, setOccasion] = useState(initialPage?.occasion ?? sample ?? '');
  const [recipientName, setRecipientName] = useState(initialPage?.recipientName ?? '');
  const [title, setTitle] = useState(initialPage?.title ?? example?.title ?? '');
  const [greeting, setGreeting] = useState(initialPage?.greeting ?? example?.text ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(initialPage?.coverUrl ?? null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(initialNotice ?? null);
  const [pending, setPending] = useState(false);
  const [link, setLink] = useState(publicUrl);
  const [screenLink, setScreenLink] = useState(screenUrl);
  const hydrated = useHydrated();

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function remember(saved: PageDto) {
    setPage(saved);
    const origin = window.location.origin;
    setLink(`${origin}${saved.publicPath}`);
    setScreenLink(`${origin}${saved.screenPath}`);
    const next = `/cabinet/${saved.id}`;
    if (window.location.pathname !== next) {
      window.history.replaceState(window.history.state, '', next);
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
    setNotice(null);
  }

  async function save(): Promise<PageDto | null> {
    const form = new FormData();
    form.set('occasion', occasion);
    form.set('recipientName', recipientName);
    form.set('title', title);
    form.set('greeting', greeting);
    form.set('eventAt', date ? new Date(date).toISOString() : '');
    form.set('editGallery','1');
    keep.forEach(url=>form.append('keep',url));
    photos.forEach(photo=>form.append('photo',photo));
    if (file) form.set('cover', file);

    if (guest && !navigator.cookieEnabled) {
      setError('Разрешите cookie для этого сайта, чтобы сохранить доступ к поздравлению.');
      return null;
    }
    const send = () => fetch(page ? `/api/pages/${page.id}` : '/api/pages', {
      method: page ? 'PUT' : 'POST',
      body: form,
    });
    // Две вкладки могут одновременно сохранять первые черновики в одном браузере.
    const response = guest && !page && navigator.locks
      ? await navigator.locks.request('congrats-create', send)
      : await send();
    const data = (await response.json()) as SaveResponse;
    if (!response.ok || !data.page) {
      setError(data.error ?? 'Не удалось сохранить страницу.');
      setNotice(null);
      return null;
    }
    setError(null);
    setFile(null);
    setPreview(data.page.coverUrl);
    setKeep(data.page.gallery);
    setPhotos([]);
    return data.page;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const publish = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'publish';
    setPending(true);
    setNotice(null);
    setError(null);
    let saved: PageDto | null = null;
    try {
      saved = await save();
      if (!saved) return;
      remember(saved);
      if (!publish) {
        setNotice(saved.status === 'published' ? 'Изменения уже видны гостям.' : 'Изменения сохранены.');
        return;
      }
      await changePublication(saved, 'publish');
    } catch {
      setError(saved
        ? 'Изменения сохранены. Обновите страницу, чтобы проверить статус публикации.'
        : 'Не удалось проверить сохранение. Проверьте соединение и повторите попытку.');
    } finally {
      setPending(false);
    }
  }

  async function changePublication(saved: PageDto, action: 'publish' | 'unpublish') {
    const response = await fetch(`/api/pages/${saved.id}/${action}`, { method: 'POST' });
    const data = (await response.json()) as SaveResponse;
    if (!response.ok || !data.page) {
      setError(data.error ?? 'Не удалось изменить статус публикации.');
      return;
    }
    remember(data.page);
    setNotice(action === 'publish'
      ? 'Страница опубликована. Теперь можно отправить ссылку гостям.'
      : 'Страница снята с публикации. Пожелания сохранены.');
  }

  async function onUnpublish() {
    if (!page || pending) return;
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      await changePublication(page, 'unpublish');
    } catch {
      setError('Не удалось проверить статус публикации. Проверьте соединение.');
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
    <div id="editor" className="editor-layout" data-hydrated={hydrated ? 'yes' : 'no'}>
      {pending && <div className="progress" aria-hidden="true" />}
      <form method="post" className="form" onSubmit={submit} onChange={() => setNotice(null)}>
        <div className="editor-head">
          <h1>{page?.title || 'Новое поздравление'}</h1>
          <a className="back preview-link" href="#preview">Предпросмотр ↓</a>
        </div>
        {guest && <GuestNote saved={!!page} />}
        <fieldset className="form" disabled={pending || !hydrated}>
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
                    onChange={() => {
                      if (sample && !page && isOccasion(occasion)) {
                        if (title === greetings[occasion].title) setTitle(greetings[item.id].title);
                        if (greeting === greetings[occasion].text) setGreeting(greetings[item.id].text);
                      }
                      setOccasion(item.id);
                    }}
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
            <small className="counter" aria-hidden="true">{greeting.length} / 4000</small>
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
                <span className="muted">{preview ? 'JPEG, PNG или WebP до 5 МБ' : 'Для публикации нужна обложка.'}</span>
              </div>
            </div>
          </div>
          <details className="extras">
            <summary>Дата события и фотогалерея</summary>
            <label className="label">Начало события · ваше местное время
              <input type="datetime-local" value={date} onChange={e=>setDate(e.target.value)} />
            </label>
            <p className="muted">Укажите дату для обратного отсчёта. Можно добавить до 6 фотографий по 5 МБ.</p>
            <div className="album">{[...keep,...thumbs].map((src,i)=>
              <button type="button" key={src} aria-label={`Убрать фото ${i+1}`} onClick={()=>{
                if(i<keep.length)setKeep(keep.filter(url=>url!==src));
                else setPhotos(photos.filter((_,index)=>index!==i-keep.length));
              }}><img src={src} alt="" /><span>×</span></button>)}</div>
            {keep.length+photos.length < 6 && <label className="btn btn-ghost">Добавить фотографии
              <input className="file-input" type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={event=>{
                const next=Array.from(event.currentTarget.files ?? []);
                event.currentTarget.value='';
                const reason=next.map(file=>validateCoverFile(file)).find(Boolean);
                if(reason || next.length+photos.length+keep.length>6) return setError(reason || 'Не больше 6 фотографий.');
                setError(null);
                setPhotos([...photos,...next]);
              }}/>
            </label>}
          </details>
        </fieldset>

        {status === 'published' && <p className="muted">После сохранения гости сразу увидят изменения.</p>}
        {notice && <p className="notice" role="status">{notice}</p>}
        {error && <p className="alert" role="alert" data-testid="form-error">{error}</p>}
        <div className="inline editor-actions">
          <button className={status === 'published' ? 'btn btn-accent' : 'btn btn-ghost'} type="submit" disabled={pending || !hydrated}>
            {pending ? 'Сохраняем…' : status === 'draft' ? 'Сохранить черновик' : 'Сохранить изменения'}
          </button>
          {status === 'published' ? (
            <button className="btn btn-danger" type="button" onClick={onUnpublish} disabled={pending || !hydrated}>
              Снять с публикации
            </button>
          ) : (
            <button className="btn btn-accent" type="submit" value="publish" disabled={pending || !hydrated}>
              {status === 'unpublished' ? 'Опубликовать снова' : 'Опубликовать'}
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
          <section className="panel share-panel">
            <p className="eyebrow">Ссылка</p>
            <p data-testid="page-status" style={{ marginTop: 0 }}>
              {PAGE_STATUS_LABEL[status]}
            </p>
            <p className="muted">{linkNote}</p>
            <p className="share-url">{link}</p>
            <input className="file-input" data-testid="public-link" readOnly value={link} aria-label="Публичная ссылка" />
            <div className="inline">
              <CopyButton url={link} />
              {status === 'published' && <a className="back" href={link} target="_blank" rel="noreferrer">Открыть страницу ↗</a>}
            </div>
            {screenLink && status === 'published' && (
              <p>
                <a href={screenLink}>Открыть праздничный экран</a>
              </p>
            )}
          </section>
        )}

        {link && status === 'published' && <QrCard url={link} />}
      </form>

      <aside id="preview" className={`preview panel public`} data-occasion={occasion || 'celebration'}>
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
          <a className="back preview-link" href="#editor">К редактору ↑</a>
        </div>
      </aside>
    </div>
  );
}
