import type { ApiHealth, Candle, QuoteSnapshot, SymbolSearchResult } from "../types";

const STORAGE_KEY = "stockchecker.marketGateway";

export class MarketApiError extends Error {
  status: number;
  constructor(message: string, status = 0) { super(message); this.name = "MarketApiError"; this.status = status; }
}
export function getSavedGateway(): string {
  try { return window.localStorage.getItem(STORAGE_KEY) ?? ""; } catch { return ""; }
}
export function saveGateway(value: string): void {
  try { if (value) window.localStorage.setItem(STORAGE_KEY, value); else window.localStorage.removeItem(STORAGE_KEY); }
  catch { throw new MarketApiError("This browser could not save the gateway setting."); }
}
export function normalizeGateway(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  let url: URL;
  try { url = new URL(trimmed); } catch { throw new MarketApiError("Enter a complete Worker URL, including https://."); }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !local) throw new MarketApiError("The market-data gateway must use HTTPS.");
  return url.origin;
}
async function request<T>(gateway: string, path: string, signal?: AbortSignal): Promise<T> {
  if (!gateway) throw new MarketApiError("Market-data gateway is not configured.");
  let response: Response;
  try { response = await fetch(new URL(path, gateway), { signal, headers: { Accept: "application/json" } }); }
  catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new MarketApiError("Cannot reach the market-data gateway. Check its URL and CORS settings.");
  }
  const body = await response.json().catch(() => null) as { error?: string } | null;
  if (!response.ok) {
    const message = body?.error || (response.status === 429 ? "Provider rate limit reached. Wait before refreshing." : `Market-data request failed (HTTP ${response.status}).`);
    throw new MarketApiError(message, response.status);
  }
  return body as T;
}
export const getHealth = (gateway: string, signal?: AbortSignal) => request<ApiHealth>(gateway, "/api/health", signal);
export const getQuotes = (gateway: string, symbols: string[], signal?: AbortSignal) =>
  request<{ results: QuoteSnapshot[]; errors: { symbol: string; error: string }[] }>(gateway, `/api/quotes?symbols=${encodeURIComponent(symbols.join(","))}`, signal);
export const searchSymbols = (gateway: string, query: string, signal?: AbortSignal) =>
  request<{ results: SymbolSearchResult[] }>(gateway, `/api/search?q=${encodeURIComponent(query)}`, signal);
export const getCandles = (gateway: string, symbol: string, resolution: string, from: number, to: number, signal?: AbortSignal) =>
  request<{ symbol: string; resolution: string; candles: Candle[]; status: string }>(
    gateway, `/api/candles?symbol=${encodeURIComponent(symbol)}&resolution=${encodeURIComponent(resolution)}&from=${from}&to=${to}`, signal,
  );
