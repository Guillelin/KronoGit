import { useEffect, useState } from "react";

/** `useState` que persiste en localStorage. */
export function useStored<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => JSON.parse(localStorage.getItem(key) ?? "null") ?? initial);
  useEffect(() => localStorage.setItem(key, JSON.stringify(value)), [key, value]);
  return [value, setValue] as const;
}
