import { useEffect, useState } from "react";

/** Carga datos cuando cambia `key`. Conserva los anteriores mientras tanto y descarta las respuestas que llegan tarde. */
export function useLoad<T>(load: () => Promise<T>, key: unknown): [data: T | null, error: string] {
  const [state, setState] = useState<[T | null, string]>([null, ""]);
  useEffect(() => {
    let stale = false;
    load().then(
      (data) => !stale && setState([data, ""]),
      (e) => !stale && setState([null, String(e)]),
    );
    return () => {
      stale = true;
    };
  }, [key]);
  return state;
}
