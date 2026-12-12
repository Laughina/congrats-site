import { useState } from 'react';
import { Copy } from 'lucide-react';

export default function CopyButton({ url }: { url: string }) {
  const [manual, setManual] = useState(false);
  const [done, setDone] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setManual(false);
      setDone(true);
    } catch {
      setManual(true);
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
      {manual && (
        <label className="field manual-copy">
          Скопируйте выделенную ссылку
          <input type="url" readOnly value={url} ref={(input) => { input?.focus(); input?.select(); }} />
        </label>
      )}
      {done && (
        <p className="toast" role="status">
          Ссылка скопирована
        </p>
      )}
    </>
  );
}
