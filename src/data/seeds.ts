import type { SeedQuote } from "../types";

export const seedQuotes: SeedQuote[] = [
  { symbol: "AAPL", name: "Apple Inc.", last: 252.14, change: 1.82, changePercent: 0.73, volume: 38_420_100 },
  { symbol: "MSFT", name: "Microsoft Corp.", last: 485.62, change: -2.14, changePercent: -0.44, volume: 16_235_800 },
  { symbol: "NVDA", name: "NVIDIA Corp.", last: 182.76, change: 3.28, changePercent: 1.83, volume: 142_804_200 },
  { symbol: "AMZN", name: "Amazon.com Inc.", last: 228.31, change: 0.96, changePercent: 0.42, volume: 31_008_500 },
  { symbol: "GOOGL", name: "Alphabet Inc.", last: 194.08, change: -0.62, changePercent: -0.32, volume: 19_622_700 },
  { symbol: "META", name: "Meta Platforms Inc.", last: 642.53, change: 5.91, changePercent: 0.93, volume: 12_441_300 },
  { symbol: "TSLA", name: "Tesla Inc.", last: 438.17, change: -6.24, changePercent: -1.40, volume: 76_905_600 },
  { symbol: "AMD", name: "Advanced Micro Devices", last: 119.44, change: 1.07, changePercent: 0.90, volume: 29_010_400 },
  { symbol: "SPY", name: "SPDR S&P 500 ETF", last: 602.38, change: 1.24, changePercent: 0.21, volume: 48_330_200 },
  { symbol: "QQQ", name: "Invesco QQQ Trust", last: 526.72, change: 2.06, changePercent: 0.39, volume: 33_401_900 },
  { symbol: "JPM", name: "JPMorgan Chase & Co.", last: 267.91, change: -0.38, changePercent: -0.14, volume: 8_412_600 },
  { symbol: "PLTR", name: "Palantir Technologies", last: 81.36, change: 2.71, changePercent: 3.44, volume: 55_190_800 },
];

export const defaultWatchlist = ["AAPL", "NVDA", "MSFT", "AMZN", "TSLA", "SPY", "QQQ", "PLTR"];
