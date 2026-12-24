export type LinkColor = "blue" | "green" | "orange" | "purple";

export interface MarketQuote {
  symbol: string;
  name: string;
  last: number;
  change: number;
  changePercent: number;
  bid: number;
  ask: number;
  volume: number;
  dayHigh: number;
  dayLow: number;
  history: number[];
  updatedAt: number;
}

export interface SeedQuote {
  symbol: string;
  name: string;
  last: number;
  change: number;
  changePercent: number;
  volume: number;
}
