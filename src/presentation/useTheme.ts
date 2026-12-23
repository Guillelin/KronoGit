import { useEffect, useLayoutEffect } from "react";
import { useStored } from "../application/useStored";
import { desktop } from "../container";

type Theme = "dark" | "light";

export function useTheme() {
  const [theme, setTheme] = useStored<Theme>("theme", "dark");
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    desktop.setTheme(theme); // barra de título nativa
  }, [theme]);
  // Las demás ventanas abiertas cambian a la vez.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === "theme" && e.newValue) setTheme(JSON.parse(e.newValue) as Theme);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  return [theme, () => setTheme((t) => (t === "light" ? "dark" : "light"))] as const;
}
