export type LinkColor = "blue" | "green" | "orange" | "purple";
export interface QuoteSnapshot {
  symbol: string; current: number; change: number; percentChange: number;
  high: number; low: number; open: number; previousClose: number;
  timestamp: number; source: "Finnhub";
}
export interface Candle { time: number; open: number; high: number; low: number; close: number; volume: number; }
export interface SymbolSearchResult { symbol: string; displaySymbol: string; description: string; type: string; }
export interface ApiHealth { ok: boolean; configured: boolean; provider: string; }

export interface MarketNewsItem {
  category: string;
  datetime: number;
  headline: string;
  id: number;
  related: string;
  source: string;
  summary: string;
  url: string;
}
