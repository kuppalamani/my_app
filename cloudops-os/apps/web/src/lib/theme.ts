/** Theme preference: a cookie, so the server renders the right theme first (no flash). */
export type Theme = "light" | "dark";
export const THEME_COOKIE = "cos_theme";
export const DEFAULT_THEME: Theme = "light";
export const parseTheme = (v: string | undefined): Theme => (v === "dark" || v === "light" ? v : DEFAULT_THEME);
