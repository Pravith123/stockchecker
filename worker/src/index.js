const FINNHUB_BASE = "https://finnhub.io/api/v1";

const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
});
function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((item) => item.trim()).filter(Boolean);
  if (!origin || !allowed.includes(origin)) return {};
  return { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "Accept, Content-Type", "Access-Control-Max-Age": "86400", Vary: "Origin" };
}
async function providerFetch(path, env) {
  if (!env.FINNHUB_TOKEN) return { ok: false, status: 503, error: "Finnhub token is not configured in the Worker." };
  const response = await fetch(`${FINNHUB_BASE}${path}`, { headers: { "X-Finnhub-Token": env.FINNHUB_TOKEN, Accept: "application/json" } });
  if (!response.ok) {
    if (response.status === 429) return { ok: false, status: 429, error: "Finnhub rate limit reached. Wait before refreshing." };
    if (response.status === 403) return { ok: false, status: 403, error: "Finnhub denied this endpoint. The current plan may not include this data." };
    if (response.status === 401) return { ok: false, status: 502, error: "Finnhub rejected the configured token. Check the Worker secret." };
    return { ok: false, status: 502, error: `Finnhub request failed (HTTP ${response.status}).` };
  }
  try { return { ok: true, data: await response.json() }; }
  catch { return { ok: false, status: 502, error: "Finnhub returned an unreadable response." }; }
}
function cleanSymbol(value) {
  const symbol = (value || "").trim().toUpperCase();
  return /^[A-Z0-9.-]{1,20}$/.test(symbol) ? symbol : "";
}
async function handle(request, env) {
  const url = new URL(request.url);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(request, env) });
  if (request.method !== "GET") return json({ error: "Method not allowed." }, 405, corsHeaders(request, env));
  const origin = request.headers.get("Origin") || "";
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((item) => item.trim()).filter(Boolean);
  if (origin && !allowed.includes(origin)) return json({ error: "Origin not allowed." }, 403);
  const cors = corsHeaders(request, env);
  if (url.pathname === "/api/health") return json({ ok: true, configured: Boolean(env.FINNHUB_TOKEN), provider: "Finnhub" }, 200, cors);

  if (url.pathname === "/api/search") {
    const query = (url.searchParams.get("q") || "").trim();
    if (query.length < 1 || query.length > 80) return json({ error: "Search query must contain 1 to 80 characters." }, 400, cors);
    const response = await providerFetch(`/search?q=${encodeURIComponent(query)}&exchange=US`, env);
    if (!response.ok) return json({ error: response.error }, response.status, cors);
    const results = Array.isArray(response.data?.result) ? response.data.result.slice(0,25).map((item) => ({
      symbol: String(item.symbol || ""), displaySymbol: String(item.displaySymbol || item.symbol || ""),
      description: String(item.description || ""), type: String(item.type || ""),
    })).filter((item) => item.symbol) : [];
    return json({ results }, 200, cors);
  }

  if (url.pathname === "/api/quotes") {
    const symbols = [...new Set((url.searchParams.get("symbols") || "").split(",").map(cleanSymbol).filter(Boolean))];
    if (!symbols.length || symbols.length > 30) return json({ error: "Provide between 1 and 30 valid symbols." }, 400, cors);
    const results = []; const errors = [];
    await Promise.all(symbols.map(async (symbol) => {
      const response = await providerFetch(`/quote?symbol=${encodeURIComponent(symbol)}`, env);
      if (!response.ok) { errors.push({ symbol, error: response.error }); return; }
      const data = response.data || {}; const current = Number(data.c); const timestamp = Number(data.t);
      if (!Number.isFinite(current) || current <= 0 || !Number.isFinite(timestamp) || timestamp <= 0) {
        errors.push({ symbol, error: "Finnhub has no current quote for this symbol." }); return;
      }
      results.push({ symbol, current, change: Number(data.d) || 0, percentChange: Number(data.dp) || 0,
        high: Number(data.h) || 0, low: Number(data.l) || 0, open: Number(data.o) || 0,
        previousClose: Number(data.pc) || 0, timestamp, source: "Finnhub" });
    }));
    return json({ results, errors }, 200, cors);
  }


  if (url.pathname === "/api/news") {
    const category = (url.searchParams.get("category") || "general").trim().toLowerCase();
    const allowedCategories = new Set(["general", "forex", "crypto", "merger"]);
    if (!allowedCategories.has(category)) return json({ error: "Unsupported news category." }, 400, cors);
    const response = await providerFetch(`/news?category=${encodeURIComponent(category)}`, env);
    if (!response.ok) return json({ error: response.error }, response.status, cors);
    const items = Array.isArray(response.data) ? response.data.slice(0,50).map((item) => ({
      category: String(item.category || "general"), datetime: Number(item.datetime || 0),
      headline: String(item.headline || ""), id: Number(item.id || 0),
      related: String(item.related || ""), source: String(item.source || "Unknown source"),
      summary: String(item.summary || ""), url: String(item.url || ""),
    })).filter((item) => item.headline && Number.isFinite(item.datetime) && item.datetime > 0 && item.url.startsWith("https://")) : [];
    return json({ items }, 200, cors);
  }

  if (url.pathname === "/api/company-news") {
    const symbol = cleanSymbol(url.searchParams.get("symbol"));
    const from = url.searchParams.get("from") || "";
    const to = url.searchParams.get("to") || "";
    const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + "T00:00:00Z"));
    const fromMs = Date.parse(from + "T00:00:00Z");
    const toMs = Date.parse(to + "T00:00:00Z");
    if (!symbol || !validDate(from) || !validDate(to) || from > to || toMs < fromMs || toMs-fromMs > 31*86400*1000)
      return json({ error: "Provide a valid symbol and a date range no longer than 31 days." }, 400, cors);
    const response = await providerFetch(`/company-news?symbol=${encodeURIComponent(symbol)}&from=${from}&to=${to}`, env);
    if (!response.ok) return json({ error: response.error }, response.status, cors);
    const items = Array.isArray(response.data) ? response.data.slice(0,50).map((item) => ({
      category: String(item.category || "company"), datetime: Number(item.datetime || 0),
      headline: String(item.headline || ""), id: Number(item.id || 0),
      related: String(item.related || ""), source: String(item.source || "Unknown source"),
      summary: String(item.summary || ""), url: String(item.url || ""),
    })).filter((item) => item.headline && Number.isFinite(item.datetime) && item.datetime > 0 && item.url.startsWith("https://")) : [];
    return json({ items }, 200, cors);
  }

  if (url.pathname === "/api/candles") {
    const symbol = cleanSymbol(url.searchParams.get("symbol"));
    const resolution = url.searchParams.get("resolution") || "";
    const allowedResolutions = new Set(["1","5","15","30","60","D","W","M"]);
    const from = Number(url.searchParams.get("from")); const to = Number(url.searchParams.get("to"));
    if (!symbol || !allowedResolutions.has(resolution) || !Number.isInteger(from) || !Number.isInteger(to) || to <= from)
      return json({ error: "Invalid candle request parameters." }, 400, cors);
    const intraday = ["1","5","15","30","60"].includes(resolution);
    const maxRange = intraday ? 31*86400 : 12*366*86400;
    if (to-from > maxRange) return json({ error: "Requested date range is too large for this interval." }, 400, cors);
    const path = `/stock/candle?symbol=${encodeURIComponent(symbol)}&resolution=${encodeURIComponent(resolution)}&from=${from}&to=${to}`;
    const response = await providerFetch(path, env);
    if (!response.ok) return json({ error: response.error }, response.status, cors);
    const data = response.data || {};
    if (data.s === "no_data") return json({ symbol, resolution, status: "no_data", candles: [] }, 200, cors);
    if (data.s !== "ok" || !Array.isArray(data.t)) return json({ error: "Finnhub did not return usable candle history." }, 502, cors);
    const candles = data.t.map((time,index) => ({ time:Number(time),open:Number(data.o?.[index]),high:Number(data.h?.[index]),
      low:Number(data.l?.[index]),close:Number(data.c?.[index]),volume:Number(data.v?.[index] || 0) }))
      .filter((candle) => Object.values(candle).every(Number.isFinite));
    return json({ symbol, resolution, status: "ok", candles }, 200, cors);
  }
  return json({ error: "Not found." }, 404, cors);
}
export default {
  async fetch(request, env) {
    try { return await handle(request, env); }
    catch { return json({ error: "Unexpected market-data gateway error." }, 500, corsHeaders(request, env)); }
  },
};
