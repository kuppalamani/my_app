"use client";

import { useEffect, useState } from "react";
import { DEFAULT_THEME, parseTheme, THEME_COOKIE, type Theme } from "@/lib/theme";
import { Icon } from "./icons";

/** Light/dark switch. Saves a cookie for a year so the server renders the same theme next time. */
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(DEFAULT_THEME);
  useEffect(() => { setTheme(parseTheme(document.documentElement.dataset.theme)); }, []);
  const toggle = () => {
    const next: Theme = theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    document.documentElement.style.colorScheme = next;
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    setTheme(next);
  };
  return [theme, toggle];
}

export function ThemeSwitch({ className, label }: { className?: string; label?: boolean }) {
  const [theme, toggle] = useTheme();
  const next = theme === "light" ? "dark" : "light";
  return (
    <button type="button" onClick={toggle} className={className} aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`}>
      <Icon name={theme === "light" ? "moon" : "sun"} />
      {label && <span>{theme === "light" ? "Dark theme" : "Light theme"}</span>}
    </button>
  );
}
