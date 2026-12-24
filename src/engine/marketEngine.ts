import type { MarketQuote, SeedQuote } from "../types";

function createHistory(last: number, seed: number): number[] {
  let value = last * 0.985;
  const points: number[] = [];
  for (let index = 0; index < 72; index += 1) {
    const wave = Math.sin((index + seed) * 0.55) * last * 0.0012;
    const drift = (Math.sin((index + seed) * 0.17) * 0.0005) * last;
    value += wave + drift + (Math.random() - 0.48) * last * 0.0013;
    points.push(value);
  }
  points[points.length - 1] = last;
  return points;
}

export function createInitialQuotes(seeds: SeedQuote[]): Record<string, MarketQuote> {
  const now = Date.now();
  return Object.fromEntries(
    seeds.map((seed, index) => {
      const last = seed.last;
      const spread = Math.max(0.01, last * 0.00015);
      const quote: MarketQuote = {
        ...seed,
        previousClose: seed.last - seed.change,
        bid: last - spread / 2,
        ask: last + spread / 2,
        dayHigh: last * 1.012,
        dayLow: last * 0.988,
        history: createHistory(last, index * 7),
        updatedAt: now,
        lastHistoryAt: now,
      };
      return [seed.symbol, quote];
    }),
  );
}

/**
 * Demo-only random walk. It is intentionally isolated from React components
 * and MUST never be labeled as exchange data or used to imply executable prices.
 */
export function tickQuotes(
  current: Record<string, MarketQuote>,
  now = Date.now(),
): Record<string, MarketQuote> {
  const next: Record<string, MarketQuote> = {};
  for (const [symbol, quote] of Object.entries(current)) {
    const tick = (Math.random() - 0.495) * quote.last * 0.00045;
    const last = Math.max(0.01, quote.last + tick);
    const spread = Math.max(0.01, last * 0.00015);
    let history = quote.history;
    let lastHistoryAt = quote.lastHistoryAt;
    if (now - lastHistoryAt >= 2_500) {
      history = [...history, last];
      if (history.length > 120) history.shift();
      lastHistoryAt = now;
    }
    const change = last - quote.previousClose;
    next[symbol] = {
      ...quote,
      last,
      change,
      changePercent: (change / quote.previousClose) * 100,
      bid: last - spread / 2,
      ask: last + spread / 2,
      dayHigh: Math.max(quote.dayHigh, last),
      dayLow: Math.min(quote.dayLow, last),
      volume: quote.volume + (Math.random() > 0.42 ? Math.floor(Math.random() * 210) : 0),
      history,
      updatedAt: now,
      lastHistoryAt,
    };
  }
  return next;
}
