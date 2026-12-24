import { useEffect, useState } from "react";
import { seedQuotes } from "../data/seeds";
import { createInitialQuotes, tickQuotes } from "./marketEngine";
import type { MarketQuote } from "../types";

export function useMarketEngine() {
  const [quotes, setQuotes] = useState<Record<string, MarketQuote>>(() => createInitialQuotes(seedQuotes));

  useEffect(() => {
    const timer = window.setInterval(() => {
      setQuotes((current) => tickQuotes(current));
    }, 500);
    return () => window.clearInterval(timer);
  }, []);

  return quotes;
}
