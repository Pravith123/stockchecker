# Stock Checker

A desktop-first, read-only market research terminal built with React, TypeScript and Vite.

## Current release: Phase 2

- Professional dark workspace with linked symbol panels.
- No mock account, demo balance, synthetic quote engine, fake depth or order ticket on the main workspace.
- Finnhub symbol search, quote snapshots and historical OHLCV through either a browser-local API key or an optional server-side Cloudflare Worker.
- Candlestick chart with volume bars, SMA 20 and EMA 20 overlays, plus RSI 14 readout.
- Browser-persisted watchlist.
- Data connection status, provider timestamps and honest no-data states.
- Settings tab with browser-local token storage and optional secure Worker mode.
- GitHub Actions type-check, Worker security tests, production build and GitHub Pages deployment.

## Run frontend

    npm install
    npm run dev

## Configure market data

Open Stock Checker → Settings → Local API key to paste a Finnhub token. The app stores it in this browser's localStorage and uses it only for requests made by this browser. The key is not added to frontend source, committed to Git, or placed in a VITE_ variable.

**Local-key security note:** in browser-local mode, Finnhub accepts the token as a query parameter. That means it can be visible in browser network tools and to scripts/extensions that can inspect this page or browser profile. Use only on a trusted personal device. For a shared device or a more strongly separated setup, select Secure Worker instead, follow worker/README.md, and store FINNHUB_TOKEN as a Cloudflare Worker secret.

## Data integrity

- Every quote displayed comes from Finnhub through the selected browser-local or Worker connection.
- No prices or candles are generated when provider data is unavailable.
- Quote snapshots refresh every 30 seconds and show the provider timestamp. This is polling, not streaming.
- Finnhub marks /stock/candle as Premium in its current API documentation; candle access depends on account entitlements.
- Finnhub's quote endpoint does not include bid/ask depth or a consolidated trade tape. Stock Checker does not invent these values.
- This website is informational. It cannot place orders or connect to a brokerage.

## Deployment

GitHub Actions verifies TypeScript and the production build, then deploys dist to GitHub Pages on pushes to main.

## Optional future module

An opt-in paper-trading simulator may be added as a separate page later. It will not be mixed into the read-only market workspace.
