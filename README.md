# Stock Checker

A desktop-first, brokerage-inspired market workspace. The first milestone builds the visual workspace, synchronized symbol selection, and isolated synthetic quote engine.

## Phase 1 delivered

- React + TypeScript + Vite application scaffold.
- Dense dark terminal UI with account ribbon and responsive navigation.
- Fidelity-inspired linked symbol selection for the watchlist, chart, depth panel, and order ticket.
- A separate synthetic market engine updating demo quotes every 500 ms.
- Explicit sample/simulated labels. None of the displayed prices, spreads, volume, or depth are exchange data.
- GitHub Actions workflow for type-checking and production builds.

## Run locally

```bash
npm install
npm run dev
```

## Verify

```bash
npm run typecheck
npm run build
```

## GitHub Pages

The Vite base path is configured for `https://<owner>.github.io/stockchecker/`. The build is configured for the `/stockchecker/` project path. To publish it, first open repository Settings → Pages and select **GitHub Actions** as the build and deployment source. The Pages deployment workflow will be switched on after that one-time setting is available.

## Market-data security

A Finnhub or other market-data token must never be added to frontend source, `.env` files committed to Git, or any `VITE_*` variable. The browser build is public. A later phase will add a server-side proxy (for example, a Cloudflare Worker) and read the token only from an encrypted server-side secret. Until that proxy is implemented, the app uses synthetic prices only.

## Planned phases

1. Workspace, account ribbon, symbol linking, and synthetic quote engine.
2. Market data adapter, symbol directory/search, chart engine, indicators, and data-source status.
3. Paper order matching engine, order types, bracket/OCO handling, pre-trade checks, and blotter.
4. Portfolio ledger (FIFO lots), realized/unrealized P&L, account/margin simulation, and risk tools.
5. Options chain/payoff tools, scanners, news/tape, keyboard workflow, and final quality pass.

## Safety boundary

Stock Checker is a paper-trading and market-learning project. It does not connect to a brokerage, route live orders, or execute real-money trades. All synthetic data is clearly identified as such.
