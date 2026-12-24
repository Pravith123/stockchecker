# Stock Checker

A desktop-first, read-only market research workstation built with React, TypeScript and Vite.

## Current release: Complete read-only research workspace (Phase 5)

- Refined dark workstation UI with responsive navigation, quote ribbon, watchlist, chart workspace and connection panels.
- Finnhub symbol search and quote snapshots.
- Selectable historical-candle source: Finnhub or Alpaca.
- Alpaca historical stock bars use the IEX feed and support 1-minute, 5-minute, 15-minute, hourly, daily and weekly intervals.
- Optional browser-local Alpaca API key ID and secret fields in Settings. Credentials are stored in this browser's localStorage and are never committed to the repository.
- Candlestick chart with volume, SMA 20, EMA 20 and RSI 14.
- Multiple named browser-local watchlists with create, rename, delete and symbol management.
- A watchlist-scoped quote scanner with filters for direction, percent move and sorting.
- A dedicated chart desk with active-list symbol switching.
- Market headlines and selected-company news from Finnhub, through either local-key or Worker mode.
- Educational options concepts reference covering contract terminology, Greeks, volatility, liquidity, expiration, exercise and assignment risks, plus an interactive price/time learning matrix with descriptions and no financial calculations.
- Terms & Conditions page covering informational-only use, third-party data limitations, local browser storage, read-only scope and draft liability language.
- First-visit market-risk notice explaining informational-only use, user responsibility for decisions, data limitations and the limits of the acknowledgement.
- No mock account, demo balance, synthetic quote engine, fake depth or order ticket.
- GitHub Actions type-check, Worker security tests, production build and GitHub Pages deployment.

## Run frontend

    npm install
    npm run dev

## Configure market data

### Finnhub quotes and search

Open Stock Checker → Settings → Local API key to save a Finnhub token in this browser. Alternatively, select Secure Worker and configure the Worker URL. The Finnhub token is not committed to Git or placed in a VITE_ variable.

In browser-local mode, Finnhub accepts the token as a query parameter. It can be visible in browser network tools and to scripts/extensions that can inspect this page or browser profile. Use only on a trusted personal device.

### Alpaca chart history

Open Settings → Chart history provider → Alpaca · IEX, enter the API key ID and secret, then choose Save Locally. The app calls only the Alpaca historical market-data bars endpoint and requests the IEX feed. It does not call trading, account, order or position endpoints.

Both Alpaca values are stored in this browser's localStorage. This is convenient for a personal workstation but is not secure secret storage: page scripts and anyone with access to this browser profile may be able to read them. Never paste credentials into chat, commit them to Git, or use this setting on a shared/untrusted device. A server-side proxy with secrets stored on the server is safer for shared access.

Alpaca's Basic market-data plan is IEX-only for US equities, rather than the consolidated SIP feed, and its historical-data access has a recent-data limitation. Feed coverage, history windows, permissions and request limits depend on the current Alpaca plan. A 1-minute interval is supported by the bars API, but the available rows depend on the account's data access.

## Data integrity

- Quote snapshots and symbol search use Finnhub through the selected Finnhub connection.
- Historical candles use the chart provider selected in Settings.
- No prices or candles are generated when provider data is unavailable.
- Quote snapshots refresh every 30 seconds and show provider timestamps. This is polling, not streaming.
- Bid/ask depth and consolidated time-and-sales are not inferred or invented.
- This website is informational and read-only. It cannot place orders or connect to a trading account.

## Deployment

GitHub Actions verifies TypeScript, runs Worker security tests, builds the production frontend and deploys `dist` to GitHub Pages on pushes to `main`.

## Scope and limitations

- The scanner filters only symbols in the active saved watchlist. It is not an exchange-wide screener and does not emit buy/sell signals.
- News links open original publisher pages. The news reader is not consolidated time-and-sales.
- Top of Book uses Alpaca IEX latest-quote data for one best bid and one best ask with displayed sizes. It is Level 1 only, not multi-level Level 2 market depth.
- Options content is an educational reference only. The interactive matrix explains price and time axes but does not model strategies or financial outcomes; there is no option-chain lookup, strategy builder, optimizer, probability-of-profit estimate, options flow, or contract-selection tool.
- Terms & Conditions are a general project draft and are not lawyer-reviewed legal advice; public launch should be reviewed by the adult responsible for the site.
- The app remains read-only. It does not connect to trading, account, order or position endpoints, and contains no simulated portfolio.
- Quotes are periodic REST snapshots; no live WebSocket tape or Level 2 order book is claimed. Top-of-book quotes refresh every 30 seconds when Alpaca credentials and feed access are configured.
