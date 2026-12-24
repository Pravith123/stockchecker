# Stock Checker

A desktop-first, read-only market research terminal built with React, TypeScript and Vite.

## Current release: Phase 2

- Professional dark workspace with linked symbol panels.
- No mock account, demo balance, synthetic quote engine, fake depth or order ticket on the main workspace.
- Finnhub symbol search, quote snapshots and historical OHLCV through a server-side Cloudflare Worker.
- Candlestick chart with volume bars, SMA 20 and EMA 20 overlays, plus RSI 14 readout.
- Browser-persisted watchlist.
- Data connection status, provider timestamps and honest no-data states.
- GitHub Actions type-check, Worker security tests, production build and GitHub Pages deployment.

## Run frontend

    npm install
    npm run dev

## Configure market data

The browser app requires a deployed Worker URL. Follow worker/README.md, set FINNHUB_TOKEN as a Cloudflare Worker secret, deploy, then open Data Settings in Stock Checker and save the Worker URL.

The Finnhub token must never be added to frontend source, committed to Git, or placed in a VITE_ variable.

## Data integrity

- Every quote displayed comes from the configured Finnhub gateway.
- No prices or candles are generated when provider data is unavailable.
- Quote snapshots refresh every 30 seconds and show the provider timestamp. This is polling, not streaming.
- Finnhub marks /stock/candle as Premium in its current API documentation; candle access depends on account entitlements.
- Finnhub's quote endpoint does not include bid/ask depth or a consolidated trade tape. Stock Checker does not invent these values.
- This website is informational. It cannot place orders or connect to a brokerage.

## Deployment

GitHub Actions verifies TypeScript and the production build, then deploys dist to GitHub Pages on pushes to main.

## Optional future module

An opt-in paper-trading simulator may be added as a separate page later. It will not be mixed into the read-only market workspace.
