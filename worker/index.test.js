import test from "node:test";
import assert from "node:assert/strict";
import worker from "./src/index.js";

const allowedOrigin = "https://pravith123.github.io";
const env = { ALLOWED_ORIGINS: allowedOrigin + ",http://localhost:5173" };

function makeRequest(path, options = {}) {
  return new Request("https://market-api.example" + path, {
    method: options.method || "GET",
    headers: { Origin: options.origin || allowedOrigin, ...(options.headers || {}) },
  });
}

test("health reports provider configuration without exposing secrets", async () => {
  const response = await worker.fetch(makeRequest("/api/health"), env);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.provider, "Finnhub");
  assert.equal(body.configured, false);
  assert.equal("token" in body, false);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), allowedOrigin);
});

test("CORS rejects an origin outside the allowlist", async () => {
  const response = await worker.fetch(makeRequest("/api/health", { origin: "https://evil.example" }), env);
  assert.equal(response.status, 403);
});

test("preflight requests are answered only for allowed origins", async () => {
  const response = await worker.fetch(makeRequest("/api/health", { method: "OPTIONS" }), env);
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), allowedOrigin);
  assert.match(response.headers.get("Access-Control-Allow-Methods") || "", /GET/);
});

test("gateway is read-only and rejects non-GET methods", async () => {
  const response = await worker.fetch(makeRequest("/api/health", { method: "POST" }), env);
  assert.equal(response.status, 405);
});

test("symbol quote route rejects malformed symbols", async () => {
  const response = await worker.fetch(makeRequest("/api/quotes?symbols=BAD_SYMBOL!"), env);
  assert.equal(response.status, 400);
});

test("candle route rejects unsupported resolutions", async () => {
  const response = await worker.fetch(makeRequest("/api/candles?symbol=AAPL&resolution=9&from=100&to=200"), env);
  assert.equal(response.status, 400);
});

test("candle route rejects reversed time ranges", async () => {
  const response = await worker.fetch(makeRequest("/api/candles?symbol=AAPL&resolution=D&from=200&to=100"), env);
  assert.equal(response.status, 400);
});

test("candle route caps historical date ranges", async () => {
  const from = 1;
  const to = from + 13 * 366 * 24 * 60 * 60;
  const response = await worker.fetch(makeRequest("/api/candles?symbol=AAPL&resolution=D&from=" + from + "&to=" + to), env);
  assert.equal(response.status, 400);
});

test("unknown routes return 404", async () => {
  const response = await worker.fetch(makeRequest("/not-a-route"), env);
  assert.equal(response.status, 404);
});

test("market news route rejects unsupported categories before provider access", async () => {
  const response = await worker.fetch(makeRequest("/api/news?category=unknown"), env);
  assert.equal(response.status, 400);
});
test("company news route rejects malformed symbols", async () => {
  const response = await worker.fetch(makeRequest("/api/company-news?symbol=BAD_SYMBOL!&from=2026-12-01&to=2026-12-10"), env);
  assert.equal(response.status, 400);
});
test("company news route rejects reversed date ranges", async () => {
  const response = await worker.fetch(makeRequest("/api/company-news?symbol=AAPL&from=2026-12-10&to=2026-12-01"), env);
  assert.equal(response.status, 400);
});
test("company news route caps date ranges", async () => {
  const response = await worker.fetch(makeRequest("/api/company-news?symbol=AAPL&from=2026-01-01&to=2026-12-01"), env);
  assert.equal(response.status, 400);
});
