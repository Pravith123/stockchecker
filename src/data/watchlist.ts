export const initialWatchlist = ["AAPL", "NVDA", "MSFT", "AMZN", "GOOGL", "META", "TSLA", "SPY"];
const STORAGE_KEY = "stockchecker.watchlist";
export function loadWatchlist(): string[] {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return initialWatchlist;
    const parsed: unknown = JSON.parse(saved);
    if (!Array.isArray(parsed)) return initialWatchlist;
    const valid = parsed.filter((item): item is string => typeof item === "string" && /^[A-Z0-9.-]{1,20}$/.test(item)).slice(0, 50);
    return valid.length ? [...new Set(valid)] : initialWatchlist;
  } catch { return initialWatchlist; }
}
export function saveWatchlist(symbols: string[]): void {
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(symbols.slice(0, 50))); } catch { /* Session-only fallback. */ }
}
