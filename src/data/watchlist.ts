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

export interface SavedWatchlist {
  id: string;
  name: string;
  symbols: string[];
}
const NAMED_LISTS_KEY = "stockchecker.savedWatchlists";
const ACTIVE_LIST_KEY = "stockchecker.activeWatchlist";
export function loadNamedWatchlists(): SavedWatchlist[] {
  try {
    const raw = window.localStorage.getItem(NAMED_LISTS_KEY);
    if (!raw) return [{ id: "main", name: "Main", symbols: loadWatchlist() }];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [{ id: "main", name: "Main", symbols: loadWatchlist() }];
    const lists = parsed.map((value, index) => {
      const item = value as Partial<SavedWatchlist>;
      const symbols = Array.isArray(item.symbols)
        ? [...new Set(item.symbols.filter((symbol): symbol is string => typeof symbol === "string" && /^[A-Z0-9.-]{1,20}$/.test(symbol)))].slice(0, 50)
        : [];
      return {
        id: typeof item.id === "string" && /^[a-zA-Z0-9_-]{1,50}$/.test(item.id) ? item.id : `list-${index}`,
        name: typeof item.name === "string" && item.name.trim() ? item.name.trim().slice(0, 32) : `List ${index + 1}`,
        symbols,
      };
    }).slice(0, 20);
    return lists.length ? lists : [{ id: "main", name: "Main", symbols: loadWatchlist() }];
  } catch { return [{ id: "main", name: "Main", symbols: loadWatchlist() }]; }
}
export function saveNamedWatchlists(lists: SavedWatchlist[]): void {
  const safe = lists.slice(0, 20).map((list) => ({
    id: list.id, name: list.name.trim().slice(0, 32),
    symbols: [...new Set(list.symbols.filter((symbol) => /^[A-Z0-9.-]{1,20}$/.test(symbol)))].slice(0, 50),
  }));
  try { window.localStorage.setItem(NAMED_LISTS_KEY, JSON.stringify(safe)); } catch { /* Session-only fallback. */ }
}
export function loadActiveWatchlistId(): string {
  try { return window.localStorage.getItem(ACTIVE_LIST_KEY) || "main"; } catch { return "main"; }
}
export function saveActiveWatchlistId(id: string): void {
  try { window.localStorage.setItem(ACTIVE_LIST_KEY, id); } catch { /* Session-only fallback. */ }
}
