# Stock Checker

A desktop-first, brokerage-inspired **paper trading** workspace.

## Current phase

Phase 1 establishes the React + TypeScript + Vite application shell and institutional-style workspace. All numbers currently shown in the interface are clearly marked **SAMPLE DATA**. No live market feed or real order routing is connected.

## Development

```bash
npm install
npm run dev
```

Build:

```bash
npm run typecheck
npm run build
```

## Safety and data integrity

- Paper trading only. No brokerage credentials or real-money order execution.
- Sample prices, depth, positions, and account balances are illustrative.
- A future market-data integration must label live, delayed, and simulated data separately.
- Provider API keys must stay in a server-side secret store, never in Vite client variables or committed files.

## Hosting

The project is configured for GitHub Pages at `https://<owner>.github.io/stockchecker/`. The Pages deployment workflow will be added after the first verified application build.
