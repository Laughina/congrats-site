import { useEffect, useState } from 'react';

/** Становится true после гидрации. Тесты ждут этот признак, чтобы не заполнять форму слишком рано. */
export function useHydrated(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
  }, []);
  return ready;
}
