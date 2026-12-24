# Stock Checker market-data Worker

This Worker keeps the Finnhub token on the server. The GitHub Pages frontend calls this Worker and never receives the provider key.

## Requirements

- A Cloudflare account with Workers enabled.
- A Finnhub account and token, subject to Finnhub plan and endpoint entitlements.
- Node.js and npm installed locally.

## Deploy

From the repository root, run:

    npx wrangler login
    npx wrangler secret put FINNHUB_TOKEN --config worker/wrangler.toml
    npx wrangler deploy --config worker/wrangler.toml

Copy the deployed Worker URL (it ends in workers.dev). Open Stock Checker, choose Data Settings and save that URL as the market-data gateway.

## Local development

    npx wrangler dev --config worker/wrangler.toml

The CORS allowlist includes localhost:5173 and 127.0.0.1:5173 for local frontend development.

## Endpoints

- GET /api/health: reports whether a token is configured; never returns the token.
- GET /api/search?q=apple: Finnhub US symbol lookup.
- GET /api/quotes?symbols=AAPL,MSFT: Finnhub quote snapshots.
- GET /api/candles?symbol=AAPL&resolution=D&from=UNIX&to=UNIX: historical OHLCV candles.

The Worker restricts CORS to configured origins, validates symbols and time ranges, and never returns the API key.

## Data notes

- Quote snapshots come from Finnhub's /quote endpoint. The frontend refreshes the watchlist every 30 seconds; this is polling, not streaming.
- Historical OHLCV uses /stock/candle. Finnhub currently marks stock candles as Premium, so availability depends on account entitlements.
- The quote snapshot endpoint does not provide bid/ask depth or a consolidated time-and-sales feed. Those are not fabricated.

## Secret rotation

Run the secret command again to replace the provider token. Never commit the token, put it in a VITE_ variable, or paste it into a public repository.
