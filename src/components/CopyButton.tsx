import { useState } from 'react';
import { Copy } from 'lucide-react';

export default function CopyButton({ url }: { url: string }) {
  const [done, setDone] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setDone(true);
    } catch {
      setDone(false);
    }
    window.setTimeout(() => setDone(false), 2200);
  }

  return (
    <>
      <button className="btn btn-ghost" type="button" onClick={() => void copy()}>
        <Copy size={16} aria-hidden="true" />
        {done ? 'Скопировано' : 'Скопировать'}
      </button>
      {done && (
        <p className="toast" role="status">
          Ссылка скопирована
        </p>
      )}
    </>
  );
}
