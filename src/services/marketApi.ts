import type { ApiHealth, Candle, QuoteSnapshot, SymbolSearchResult } from "../types";

export type ConnectionMode = "local" | "worker";
export interface MarketConnection { mode: ConnectionMode; apiKey: string; gateway: string; }

const API_KEY_STORAGE = "stockchecker.finnhubApiKey";
const GATEWAY_STORAGE = "stockchecker.marketGateway";
const MODE_STORAGE = "stockchecker.connectionMode";
const FINNHUB_BASE = "https://finnhub.io/api/v1";

export class MarketApiError extends Error {
  status: number;
  constructor(message: string, status = 0) { super(message); this.name = "MarketApiError"; this.status = status; }
}
export function getSavedApiKey(): string {
  try { return window.localStorage.getItem(API_KEY_STORAGE) ?? ""; } catch { return ""; }
}
export function saveApiKey(value: string): void {
  try { if (value) window.localStorage.setItem(API_KEY_STORAGE, value.trim()); else window.localStorage.removeItem(API_KEY_STORAGE); }
  catch { throw new MarketApiError("This browser could not save the API key. Check its site-storage permissions."); }
}
export function getSavedConnectionMode(): ConnectionMode {
  try { return window.localStorage.getItem(MODE_STORAGE) === "worker" ? "worker" : "local"; } catch { return "local"; }
}
export function saveConnectionMode(value: ConnectionMode): void {
  try { window.localStorage.setItem(MODE_STORAGE, value); } catch { throw new MarketApiError("This browser could not save the connection setting."); }
}
export function getSavedGateway(): string {
  try { return window.localStorage.getItem(GATEWAY_STORAGE) ?? ""; } catch { return ""; }
}
export function saveGateway(value: string): void {
  try { if (value) window.localStorage.setItem(GATEWAY_STORAGE, value); else window.localStorage.removeItem(GATEWAY_STORAGE); }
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
function ensureConfigured(connection: MarketConnection): void {
  if (connection.mode === "local" && !connection.apiKey.trim()) throw new MarketApiError("Add your Finnhub API key in Settings to connect market data.");
  if (connection.mode === "worker" && !connection.gateway.trim()) throw new MarketApiError("Add your Cloudflare Worker URL in Settings to connect market data.");
}
async function request<T>(connection: MarketConnection, workerPath: string, providerPath: string, signal?: AbortSignal): Promise<T> {
  ensureConfigured(connection);
  const url = connection.mode === "worker"
    ? new URL(workerPath, connection.gateway)
    : new URL(`/api/v1${providerPath}`, FINNHUB_BASE);
  if (connection.mode === "local") {
    // Finnhub supports token query authentication. This avoids a custom-header CORS preflight.
    url.searchParams.set("token", connection.apiKey.trim());
  }
  let response: Response;
  try { response = await fetch(url, { signal, headers: { Accept: "application/json" } }); }
  catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new MarketApiError(connection.mode === "local"
      ? "Could not reach Finnhub from this browser. Check the connection or use Secure Worker mode."
      : "Could not reach the market-data Worker. Check its URL and CORS settings.");
  }
  const body = await response.json().catch(() => null) as { error?: string } | null;
  if (!response.ok) {
    const fallback = response.status === 429 ? "Finnhub rate limit reached. Wait before refreshing."
      : response.status === 401 ? "Finnhub did not accept this API key. Check it in Settings."
      : response.status === 403 ? "Finnhub denied this endpoint. Your current plan may not include this data."
      : `Market-data request failed (HTTP ${response.status}).`;
    throw new MarketApiError(body?.error || fallback, response.status);
  }
  return body as T;
}
export async function getHealth(connection: MarketConnection, signal?: AbortSignal): Promise<ApiHealth> {
  if (connection.mode === "local") return { ok: true, configured: Boolean(connection.apiKey.trim()), provider: "Finnhub" };
  return request<ApiHealth>(connection, "/api/health", "/quote?symbol=AAPL", signal);
}
interface RawQuote { c?: number; d?: number; dp?: number; h?: number; l?: number; o?: number; pc?: number; t?: number; }
export async function getQuotes(connection: MarketConnection, symbols: string[], signal?: AbortSignal): Promise<{ results: QuoteSnapshot[]; errors: { symbol: string; error: string }[] }> {
  if (connection.mode === "worker") {
    return request<{ results: QuoteSnapshot[]; errors: { symbol: string; error: string }[] }>(
      connection, `/api/quotes?symbols=${encodeURIComponent(symbols.join(","))}`, "/quote", signal,
    );
  }
  const results: QuoteSnapshot[] = [];
  const errors: { symbol: string; error: string }[] = [];
  await Promise.all(symbols.map(async (symbol) => {
    try {
      const data = await request<RawQuote>(connection, "", `/quote?symbol=${encodeURIComponent(symbol)}`, signal);
      const current = Number(data.c); const timestamp = Number(data.t);
      if (!Number.isFinite(current) || current <= 0 || !Number.isFinite(timestamp) || timestamp <= 0) {
        errors.push({ symbol, error: "Finnhub has no current quote for this symbol." }); return;
      }
      results.push({
        symbol, current, change: Number(data.d) || 0, percentChange: Number(data.dp) || 0,
        high: Number(data.h) || 0, low: Number(data.l) || 0, open: Number(data.o) || 0,
        previousClose: Number(data.pc) || 0, timestamp, source: "Finnhub",
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") throw error;
      errors.push({ symbol, error: error instanceof Error ? error.message : "Quote request failed." });
    }
  }));
  return { results, errors };
}
interface RawSearch { result?: Array<{ symbol?: string; displaySymbol?: string; description?: string; type?: string }>; }
export async function searchSymbols(connection: MarketConnection, query: string, signal?: AbortSignal) {
  const encoded = encodeURIComponent(query);
  if (connection.mode === "worker") {
    return request<{ results: SymbolSearchResult[] }>(connection, `/api/search?q=${encoded}`, `/search?q=${encoded}&exchange=US`, signal);
  }
  const data = await request<RawSearch>(connection, "", `/search?q=${encoded}&exchange=US`, signal);
  return { results: (data.result ?? []).map(item => ({
    symbol: String(item.symbol ?? ""), displaySymbol: String(item.displaySymbol ?? item.symbol ?? ""),
    description: String(item.description ?? ""), type: String(item.type ?? ""),
  })).filter(item => item.symbol) };
}
interface RawCandles { s?: string; t?: number[]; o?: number[]; h?: number[]; l?: number[]; c?: number[]; v?: number[]; }
export async function getCandles(connection: MarketConnection, symbol: string, resolution: string, from: number, to: number, signal?: AbortSignal): Promise<{ symbol: string; resolution: string; candles: Candle[]; status: string }> {
  const params = `symbol=${encodeURIComponent(symbol)}&resolution=${encodeURIComponent(resolution)}&from=${from}&to=${to}`;
  if (connection.mode === "worker") return request(connection, `/api/candles?${params}`, `/stock/candle?${params}`, signal);
  const data = await request<RawCandles>(connection, "", `/stock/candle?${params}`, signal);
  if (data.s === "no_data") return { symbol, resolution, candles: [], status: "no_data" };
  if (data.s !== "ok" || !Array.isArray(data.t)) throw new MarketApiError("Finnhub did not return usable candle history.");
  const candles = data.t.map((time,index) => ({
    time:Number(time),open:Number(data.o?.[index]),high:Number(data.h?.[index]),
    low:Number(data.l?.[index]),close:Number(data.c?.[index]),volume:Number(data.v?.[index] ?? 0),
  })).filter(candle => Object.values(candle).every(Number.isFinite));
  return { symbol, resolution, candles, status: "ok" };
}
