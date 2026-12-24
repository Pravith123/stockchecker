import type { ApiHealth, Candle, MarketNewsItem, QuoteSnapshot, SymbolSearchResult, TopOfBookQuote } from "../types";

export type ConnectionMode = "local" | "worker";
export interface MarketConnection { mode: ConnectionMode; apiKey: string; gateway: string; }
export type ChartProvider = "finnhub" | "alpaca";
export interface AlpacaCredentials { apiKeyId: string; apiSecret: string; }

const API_KEY_STORAGE = "stockchecker.finnhubApiKey";
const GATEWAY_STORAGE = "stockchecker.marketGateway";
const MODE_STORAGE = "stockchecker.connectionMode";
const FINNHUB_BASE = "https://finnhub.io/api/v1";
const ALPACA_KEY_ID_STORAGE = "stockchecker.alpacaKeyId";
const ALPACA_SECRET_STORAGE = "stockchecker.alpacaSecret";
const CHART_PROVIDER_STORAGE = "stockchecker.chartProvider";
const ALPACA_DATA_BASE = "https://data.alpaca.markets";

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
export function getSavedAlpacaCredentials(): AlpacaCredentials {
  try {
    return {
      apiKeyId: window.localStorage.getItem(ALPACA_KEY_ID_STORAGE) ?? "",
      apiSecret: window.localStorage.getItem(ALPACA_SECRET_STORAGE) ?? "",
    };
  } catch { return { apiKeyId: "", apiSecret: "" }; }
}
export function saveAlpacaCredentials(apiKeyId: string, apiSecret: string): void {
  const key = apiKeyId.trim();
  const secret = apiSecret.trim();
  if (Boolean(key) !== Boolean(secret)) {
    throw new MarketApiError("Enter both the Alpaca API key ID and secret, or clear both fields.");
  }
  try {
    if (key && secret) {
      window.localStorage.setItem(ALPACA_KEY_ID_STORAGE, key);
      window.localStorage.setItem(ALPACA_SECRET_STORAGE, secret);
    } else {
      window.localStorage.removeItem(ALPACA_KEY_ID_STORAGE);
      window.localStorage.removeItem(ALPACA_SECRET_STORAGE);
    }
  } catch {
    try {
      window.localStorage.removeItem(ALPACA_KEY_ID_STORAGE);
      window.localStorage.removeItem(ALPACA_SECRET_STORAGE);
    } catch { /* The browser may block all storage access. */ }
    throw new MarketApiError("This browser could not save the Alpaca credentials. Check its site-storage permissions.");
  }
}
export function getSavedChartProvider(): ChartProvider {
  try { return window.localStorage.getItem(CHART_PROVIDER_STORAGE) === "alpaca" ? "alpaca" : "finnhub"; }
  catch { return "finnhub"; }
}
export function saveChartProvider(provider: ChartProvider): void {
  try { window.localStorage.setItem(CHART_PROVIDER_STORAGE, provider); }
  catch { throw new MarketApiError("This browser could not save the chart provider setting."); }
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

interface AlpacaRawLatestQuoteResponse {
  symbol?: string;
  message?: string;
  quote?: { bp?: number; bs?: number; bx?: string; ap?: number; as?: number; ax?: string; t?: string; };
}
export async function getAlpacaLatestQuote(
  credentials: AlpacaCredentials,
  symbol: string,
  signal?: AbortSignal,
): Promise<TopOfBookQuote> {
  const keyId = credentials.apiKeyId.trim();
  const secret = credentials.apiSecret.trim();
  const normalizedSymbol = symbol.trim().toUpperCase();
  if (!keyId || !secret) throw new MarketApiError("Add both Alpaca credentials in Settings to load top-of-book quotes.");
  if (!/^[A-Z0-9.-]{1,20}$/.test(normalizedSymbol)) throw new MarketApiError("Enter a valid ticker symbol for the top-of-book quote.");
  const url = new URL(`/v2/stocks/${encodeURIComponent(normalizedSymbol)}/quotes/latest`, ALPACA_DATA_BASE);
  url.searchParams.set("feed", "iex");
  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      signal,
      headers: {
        Accept: "application/json",
        "APCA-API-KEY-ID": keyId,
        "APCA-API-SECRET-KEY": secret,
      },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new MarketApiError("The browser could not read Alpaca's latest quote. Check the connection and CORS support.");
  }
  const body = await response.json().catch(() => null) as AlpacaRawLatestQuoteResponse | null;
  if (!response.ok) {
    const fallback = response.status === 401 ? "Alpaca rejected the API key ID or secret. Check the credentials in Settings."
      : response.status === 403 ? "Alpaca denied this IEX quote request. Check the account's market-data permissions."
      : response.status === 429 ? "Alpaca rate limit reached. Wait before refreshing top-of-book."
      : `Alpaca quote request failed (HTTP ${response.status}).`;
    throw new MarketApiError(body?.message || fallback, response.status);
  }
  const quote = body?.quote;
  const bidPrice = Number(quote?.bp);
  const bidSize = Number(quote?.bs);
  const askPrice = Number(quote?.ap);
  const askSize = Number(quote?.as);
  const timestamp = Date.parse(String(quote?.t ?? ""));
  if (![bidPrice,bidSize,askPrice,askSize,timestamp].every(Number.isFinite) || timestamp <= 0) {
    throw new MarketApiError("Alpaca returned an incomplete latest quote for this symbol.");
  }
  return {
    symbol: normalizedSymbol,
    bidPrice,
    bidSize,
    bidExchange: String(quote?.bx ?? "—"),
    askPrice,
    askSize,
    askExchange: String(quote?.ax ?? "—"),
    timestamp: Math.floor(timestamp / 1000),
  };
}

interface AlpacaRawBar { t?: string; o?: number; h?: number; l?: number; c?: number; v?: number; }
interface AlpacaRawResponse { bars?: AlpacaRawBar[]; message?: string; }
export async function getAlpacaCandles(
  credentials: AlpacaCredentials,
  symbol: string,
  resolution: string,
  from: number,
  to: number,
  signal?: AbortSignal,
): Promise<{ symbol: string; resolution: string; candles: Candle[]; status: string }> {
  const keyId = credentials.apiKeyId.trim();
  const secret = credentials.apiSecret.trim();
  if (!keyId || !secret) throw new MarketApiError("Add both Alpaca credentials in Settings to load chart history.");
  const timeframe: Record<string, string> = {
    "1": "1Min", "5": "5Min", "15": "15Min", "60": "1Hour", D: "1Day", W: "1Week",
  };
  const selectedTimeframe = timeframe[resolution];
  if (!selectedTimeframe) throw new MarketApiError("The selected Alpaca chart interval is not supported.");
  const url = new URL(`/v2/stocks/${encodeURIComponent(symbol)}/bars`, ALPACA_DATA_BASE);
  url.searchParams.set("timeframe", selectedTimeframe);
  url.searchParams.set("start", new Date(from * 1000).toISOString());
  url.searchParams.set("end", new Date(to * 1000).toISOString());
  url.searchParams.set("limit", "10000");
  url.searchParams.set("feed", "iex");
  url.searchParams.set("adjustment", "split");
  url.searchParams.set("sort", "asc");
  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      signal,
      headers: {
        Accept: "application/json",
        "APCA-API-KEY-ID": keyId,
        "APCA-API-SECRET-KEY": secret,
      },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new MarketApiError("The browser could not read Alpaca's response. Check the connection and browser CORS support, or use a server-side proxy.");
  }
  const body = await response.json().catch(() => null) as AlpacaRawResponse | null;
  if (!response.ok) {
    const fallback = response.status === 401 ? "Alpaca rejected the API key ID or secret. Check the credentials in Settings."
      : response.status === 403 ? "Alpaca denied this data request. Check feed access and the account's market-data permissions."
      : response.status === 429 ? "Alpaca rate limit reached. Wait before requesting more chart history."
      : `Alpaca market-data request failed (HTTP ${response.status}).`;
    throw new MarketApiError(body?.message || fallback, response.status);
  }
  const candles = (body?.bars ?? []).map(bar => ({
    time: Math.floor(Date.parse(String(bar.t ?? "")) / 1000),
    open: Number(bar.o), high: Number(bar.h), low: Number(bar.l),
    close: Number(bar.c), volume: Number(bar.v ?? 0),
  })).filter(candle => Object.values(candle).every(Number.isFinite) && candle.time > 0);
  return { symbol, resolution, candles, status: candles.length ? "ok" : "no_data" };
}


interface RawNewsItem {
  category?: string; datetime?: number; headline?: string; id?: number;
  related?: string; source?: string; summary?: string; url?: string;
}
function normalizeNews(payload: unknown): MarketNewsItem[] {
  const items = Array.isArray(payload) ? payload : (payload && typeof payload === "object" && Array.isArray((payload as { items?: unknown }).items) ? (payload as { items: unknown[] }).items : []);
  return items.map((raw) => {
    const item = raw as RawNewsItem;
    return {
      category: String(item.category ?? "general"),
      datetime: Number(item.datetime ?? 0),
      headline: String(item.headline ?? ""),
      id: Number(item.id ?? 0),
      related: String(item.related ?? ""),
      source: String(item.source ?? "Unknown source"),
      summary: String(item.summary ?? ""),
      url: String(item.url ?? ""),
    };
  }).filter((item) => item.headline && Number.isFinite(item.datetime) && item.datetime > 0 && /^https:\/\//i.test(item.url))
    .sort((a, b) => b.datetime - a.datetime)
    .slice(0, 50);
}
export async function getMarketNews(connection: MarketConnection, category = "general", signal?: AbortSignal): Promise<MarketNewsItem[]> {
  const allowed = new Set(["general", "forex", "crypto", "merger"]);
  if (!allowed.has(category)) throw new MarketApiError("Unsupported market news category.");
  const query = `category=${encodeURIComponent(category)}`;
  const data = connection.mode === "worker"
    ? await request<unknown>(connection, `/api/news?${query}`, `/news?${query}`, signal)
    : await request<unknown>(connection, "", `/news?${query}`, signal);
  return normalizeNews(data);
}
export async function getCompanyNews(connection: MarketConnection, symbol: string, from: string, to: string, signal?: AbortSignal): Promise<MarketNewsItem[]> {
  if (!/^[A-Z0-9.-]{1,20}$/.test(symbol)) throw new MarketApiError("Invalid company symbol.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) {
    throw new MarketApiError("Invalid company-news date range.");
  }
  const query = `symbol=${encodeURIComponent(symbol)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
  const data = connection.mode === "worker"
    ? await request<unknown>(connection, `/api/company-news?${query}`, `/company-news?${query}`, signal)
    : await request<unknown>(connection, "", `/company-news?${query}`, signal);
  return normalizeNews(data);
}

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
