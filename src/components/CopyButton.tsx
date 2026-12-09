import { useState } from 'react';

export default function CopyButton({ url }: { url: string }) {
  const [done, setDone] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setDone(true);
    } catch {
      setDone(false);
    }
    window.setTimeout(() => setDone(false), 2000);
  }

  return (
    <button className="btn btn-ghost" type="button" onClick={copy}>
      {done ? 'Скопировано' : 'Скопировать'}
    </button>
  );
}
