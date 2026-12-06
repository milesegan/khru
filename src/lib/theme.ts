import type { ThemePreference } from "../types";

export const THEME_STORAGE_KEY = "color-scheme";

function isValidStoredTheme(value: string | null): value is "light" | "dark" {
  return value === "light" || value === "dark";
}

export function readStoredTheme(): ThemePreference {
  if (typeof window === "undefined") {
    return "system";
  }

  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isValidStoredTheme(stored) ? stored : "system";
  } catch {
    return "system";
  }
}

export function applyThemeMeta(preference: ThemePreference) {
  if (typeof document === "undefined") {
    return;
  }

  const content = preference === "system" ? "light dark" : preference;
  let meta = document.querySelector<HTMLMetaElement>(
    'meta[name="color-scheme"]',
  );
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "color-scheme";
    document.head.appendChild(meta);
  }
  meta.content = content;
}

export function setThemePreference(preference: ThemePreference) {
  applyThemeMeta(preference);

  if (typeof window === "undefined") {
    return;
  }

  try {
    if (preference === "system") {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
    } else {
      window.localStorage.setItem(THEME_STORAGE_KEY, preference);
    }
  } catch {
    // Theme still applies in-memory even if localStorage is blocked.
  }
}

export function getResolvedSystemScheme(): "light" | "dark" {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return "light";
  }

  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function subscribeToExternalThemeChanges(
  onChange: (preference: ThemePreference) => void,
): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key !== THEME_STORAGE_KEY && event.key !== null) {
      return;
    }
    const next = readStoredTheme();
    applyThemeMeta(next);
    onChange(next);
  };

  window.addEventListener("storage", handleStorage);
  return () => window.removeEventListener("storage", handleStorage);
}
