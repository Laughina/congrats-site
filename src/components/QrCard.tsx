import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

type Props = {
  url: string;
};

/** QR ведёт на страницу гостя: в зале его можно показать с телефона или с экрана. */
export default function QrCard({ url }: Props) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(url, {
      margin: 1,
      width: 320,
      color: { dark: '#241c16', light: '#fffaf4' },
    })
      .then((dataUrl: string) => {
        if (!cancelled) setSrc(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setSrc(null);
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  return (
    <aside className="panel qr-card">
      {src ? <img src={src} alt="QR-код ссылки для гостей" /> : <div className="cover-empty">Готовим QR…</div>}
      <div>
        <p className="eyebrow">Для гостей в зале</p>
        <h2 className="serif" style={{ margin: '0 0 8px', fontSize: '2rem' }}>
          Код на страницу
        </h2>
        <p className="muted" style={{ margin: 0 }}>
          Покажите код на стойке или на экране. Камера телефона откроет страницу, где можно оставить пожелание без регистрации.
        </p>
      </div>
    </aside>
  );
}
