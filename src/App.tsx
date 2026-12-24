import { useMemo, useState } from "react";
import { defaultWatchlist } from "./data/seeds";
import { useMarketEngine } from "./engine/useMarketEngine";
import type { LinkColor, MarketQuote } from "./types";

const linkColors: LinkColor[] = ["blue", "green", "orange", "purple"];
const fmtMoney = (value: number, digits = 2) =>
  value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: digits, maximumFractionDigits: digits });
const fmtNumber = (value: number) => value.toLocaleString("en-US");
const signedMoney = (value: number) => `${value >= 0 ? "+" : "−"}${fmtMoney(Math.abs(value))}`;

function Icon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    grid: "M3 3h7v7H3z M14 3h7v7h-7z M14 14h7v7h-7z M3 14h7v7H3z",
    chart: "M3 3v18h18 M7 14l4-4 4 3 6-8",
    list: "M8 6h13 M8 12h13 M8 18h13 M3 6h.01 M3 12h.01 M3 18h.01",
    briefcase: "M3 7h18v14H3z M8 7V4h8v3 M3 12h18 M10 12v2h4v-2",
    scan: "M4 7V4h3 M17 4h3v3 M20 17v3h-3 M7 20H4v-3 M4 12h16",
    news: "M4 4h16v16H4z M8 8h8 M8 12h8 M8 16h5",
    sliders: "M4 6h16 M4 12h16 M4 18h16 M8 4v4 M15 10v4 M10 16v4",
    search: "M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15z M16 16l5 5",
    bell: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4",
    chevron: "m7 10 5 5 5-5",
    plus: "M12 5v14 M5 12h14",
    arrow: "M5 12h14 M13 6l6 6-6 6",
  };
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="icon" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name] ?? paths.grid} />
    </svg>
  );
}

function LinkBadge({ color, label = "LINK" }: { color: LinkColor; label?: string }) {
  return <span className={`link-badge link-${color}`} title={`Panels linked: ${color.toUpperCase()}`}>{label}<i /></span>;
}

function Stat({ label, value, detail, tone }: { label: string; value: string; detail: string; tone?: "up" | "down" }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}<span className="stat-dot" /></div>
      <div className="stat-value mono">{value}</div>
      <div className={`stat-detail ${tone === "up" ? "positive" : tone === "down" ? "negative" : ""}`}>{detail}</div>
    </div>
  );
}

function Sparkline({ quote }: { quote: MarketQuote }) {
  const points = quote.history;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const path = points.map((value, index) => {
    const x = (index / Math.max(points.length - 1, 1)) * 700;
    const y = 132 - ((value - min) / range) * 112;
    return `${index === 0 ? "M" : "L"} ${x.toFixed(2)} ${y.toFixed(2)}`;
  }).join(" ");
  const up = quote.change >= 0;
  return (
    <svg className="price-chart" viewBox="0 0 700 150" preserveAspectRatio="none" role="img" aria-label={`Illustrative simulated price trace for ${quote.symbol}`}>
      <defs>
        <linearGradient id="chart-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={up ? "#25c99a" : "#f06470"} stopOpacity=".24" />
          <stop offset="100%" stopColor={up ? "#25c99a" : "#f06470"} stopOpacity="0" />
        </linearGradient>
      </defs>
      {[30, 65, 100, 135].map((y) => <line key={y} x1="0" x2="700" y1={y} y2={y} className="chart-grid" />)}
      <path d={`${path} L 700 150 L 0 150 Z`} fill="url(#chart-fill)" />
      <path d={path} fill="none" stroke={up ? "#26c99a" : "#f06470"} strokeWidth="2.4" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Watchlist({ quotes, selected, onSelect }: {
  quotes: Record<string, MarketQuote>;
  selected: string;
  onSelect: (symbol: string) => void;
}) {
  const [filter, setFilter] = useState("");
  const filtered = defaultWatchlist.filter((symbol) => {
    const quote = quotes[symbol];
    return quote && (symbol.toLowerCase().includes(filter.toLowerCase()) || quote.name.toLowerCase().includes(filter.toLowerCase()));
  });
  return (
    <section className="panel watch-panel">
      <div className="panel-heading">
        <div><div className="eyebrow">MARKET MONITOR</div><h2>Watchlist</h2></div>
        <div className="heading-actions"><LinkBadge color="blue" /><button className="icon-button" aria-label="Watchlist add symbol" title="Symbol search arrives in Phase 2"><Icon name="plus" /></button></div>
      </div>
      <label className="searchbox">
        <Icon name="search" />
        <input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Find a symbol…" aria-label="Filter watchlist" />
        <kbd>/</kbd>
      </label>
      <div className="watch-header"><span>SYMBOL</span><span className="right">LAST / CHANGE</span></div>
      <div className="watch-rows">
        {filtered.map((symbol) => {
          const quote = quotes[symbol];
          const positive = quote.change >= 0;
          return (
            <button key={symbol} className={`watch-row ${selected === symbol ? "selected" : ""}`} onClick={() => onSelect(symbol)}>
              <span className="symbol-cell"><b>{symbol}</b><small>{quote.name}</small></span>
              <span className="watch-quote"><b className="mono">{fmtMoney(quote.last)}</b><small className={positive ? "positive" : "negative"}>{positive ? "+" : ""}{quote.changePercent.toFixed(2)}%</small></span>
            </button>
          );
        })}
        {filtered.length === 0 && <div className="empty-state">No symbols match that filter.</div>}
      </div>
      <div className="panel-foot"><span>{filtered.length} symbols</span><span className="demo-label">SIMULATED FEED</span></div>
    </section>
  );
}

function OrderTicket({ quote }: { quote: MarketQuote }) {
  const [side, setSide] = useState<"BUY" | "SELL">("BUY");
  const [orderType, setOrderType] = useState("LIMIT");
  const [quantity, setQuantity] = useState("10");
  const [limit, setLimit] = useState(quote.last.toFixed(2));
  const [tif, setTif] = useState("DAY");
  const qty = Number(quantity);
  const price = Number(limit);
  const canPreview = Number.isFinite(qty) && qty > 0 && Number.isFinite(price) && price > 0;
  const estimated = canPreview ? qty * (orderType === "MARKET" ? quote.ask : price) : 0;
  return (
    <section className="panel order-panel">
      <div className="panel-heading">
        <div><div className="eyebrow">ORDER ENTRY</div><h2>Order ticket</h2></div>
        <LinkBadge color="blue" />
      </div>
      <div className="ticket-symbol"><div><b>{quote.symbol}</b><small>{quote.name}</small></div><strong className="mono">{fmtMoney(quote.last)}</strong></div>
      <div className="side-toggle">
        <button className={side === "BUY" ? "buy active" : "buy"} onClick={() => setSide("BUY")}>BUY</button>
        <button className={side === "SELL" ? "sell active" : "sell"} onClick={() => setSide("SELL")}>SELL</button>
      </div>
      <label className="field-label">ORDER TYPE</label>
      <select className="control" value={orderType} onChange={(event) => setOrderType(event.target.value)}>
        <option>LIMIT</option><option>MARKET</option><option>STOP</option><option>STOP-LIMIT</option><option>TRAILING STOP</option><option>MOC</option>
      </select>
      <div className="field-grid">
        <label><span>QUANTITY</span><input className="control mono" inputMode="decimal" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
        <label><span>TIME IN FORCE</span><select className="control" value={tif} onChange={(event) => setTif(event.target.value)}><option>DAY</option><option>GTC</option><option>IOC</option><option>FOK</option></select></label>
      </div>
      <label className="field-label">{orderType === "MARKET" ? "REFERENCE PRICE (ASK)" : "LIMIT / TRIGGER PRICE"}</label>
      <input className="control mono" value={limit} onChange={(event) => setLimit(event.target.value)} />
      <div className="estimate-box">
        <div><span>Estimated order value</span><b className="mono">{fmtMoney(estimated)}</b></div>
        <div><span>Estimated commission</span><b className="mono">$0.00*</b></div>
        <div><span>Buying power impact</span><b className="mono">{fmtMoney(estimated)}</b></div>
      </div>
      <button className="submit-order" disabled={!canPreview || true} title="Order matching and submission are built in Phase 3">
        {side} {quote.symbol} <span>PHASE 3</span>
      </button>
      <p className="micro-note">Order ticket preview only. No order is submitted or routed.</p>
    </section>
  );
}

function DepthPanel({ quote }: { quote: MarketQuote }) {
  const step = Math.max(0.01, quote.last * 0.0002);
  const rows = [3, 2, 1, 0, -1, -2, -3];
  return (
    <section className="panel depth-panel">
      <div className="panel-heading"><div><div className="eyebrow">ORDER FLOW <LinkBadge color="blue" /></div><h2>Depth of market</h2></div><span className="muted tiny">SIMULATED</span></div>
      <div className="depth-head"><span>BID SIZE</span><span>PRICE</span><span>ASK SIZE</span></div>
      {rows.map((offset, index) => {
        const price = quote.last + offset * step;
        const bid = index < 4 ? Math.floor(25 + Math.abs(Math.sin(index * 1.7)) * 190) : 0;
        const ask = index > 2 ? Math.floor(30 + Math.abs(Math.cos(index * 1.3)) * 170) : 0;
        return (
          <div className={`depth-row ${offset === 0 ? "mid" : ""}`} key={offset}>
            <span className="depth-bar bid"><i style={{ width: `${bid / 2.2}%` }} />{bid || "—"}</span>
            <b className="mono">{price.toFixed(2)}</b>
            <span className="depth-bar ask"><i style={{ width: `${ask / 2.2}%` }} />{ask || "—"}</span>
          </div>
        );
      })}
      <div className="depth-foot"><span>Spread <b className="mono">{fmtMoney(quote.ask - quote.bid)}</b></span><span>Mid <b className="mono">{fmtMoney((quote.ask + quote.bid) / 2)}</b></span></div>
    </section>
  );
}

function Workspace({ quotes, selected, onSelect }: { quotes: Record<string, MarketQuote>; selected: string; onSelect: (symbol: string) => void }) {
  const [timeframe, setTimeframe] = useState("5M");
  const quote = quotes[selected];
  const positive = quote.change >= 0;
  const chartValues = useMemo(() => quote.history.slice(-({ "1M": 28, "5M": 48, "15M": 64, "1H": 80, "1D": 100 }[timeframe] ?? 48)), [quote.history, timeframe]);
  const chartQuote = { ...quote, history: chartValues };
  return (
    <div className="workspace-grid">
      <Watchlist quotes={quotes} selected={selected} onSelect={onSelect} />
      <div className="center-column">
        <section className="panel chart-panel">
          <div className="panel-heading chart-heading">
            <div><div className="eyebrow">LINKED CHART <LinkBadge color="blue" label="A" /></div><div className="chart-title"><h2>{selected}</h2><span>{quote.name}</span></div></div>
            <div className="chart-price"><b className="mono">{fmtMoney(quote.last)}</b><span className={positive ? "positive" : "negative"}>{signedMoney(quote.change)} ({quote.changePercent.toFixed(2)}%)</span></div>
          </div>
          <div className="chart-toolbar">
            <div className="segmented">
              {["1M", "5M", "15M", "1H", "1D"].map((frame) => <button key={frame} className={timeframe === frame ? "active" : ""} onClick={() => setTimeframe(frame)}>{frame}</button>)}
            </div>
            <div className="segmented">
              {["LINE", "CANDLE", "OHLC"].map((type) => <button key={type} className={type === "LINE" ? "active" : ""} disabled={type !== "LINE"} title={type === "LINE" ? "Available in Phase 1" : "Candlestick and OHLC chart modes arrive in Phase 2"}>{type}</button>)}
            </div>
          </div>
          <div className="chart-wrap"><Sparkline quote={chartQuote} /><div className="chart-watermark">SIMULATED TRACE · LINE VIEW</div></div>
          <div className="chart-axis"><span>SIMULATED SESSION</span><span>{fmtMoney(quote.dayLow)} LOW</span><span>{fmtMoney(quote.dayHigh)} HIGH</span></div>
          <div className="indicator-row"><span className="indicator">SMA <b>OFF</b></span><span className="indicator">EMA <b>OFF</b></span><span className="indicator">VWAP <b>OFF</b></span><span className="indicator">BOLLINGER <b>OFF</b></span><span className="indicator">RSI <b>PHASE 4</b></span></div>
        </section>
        <DepthPanel quote={quote} />
      </div>
      <OrderTicket key={selected} quote={quote} />
    </div>
  );
}

function App() {
  const quotes = useMarketEngine();
  const [selected, setSelected] = useState("AAPL");
  const [activeNav, setActiveNav] = useState("Workspace");
  const quote = quotes[selected] ?? quotes.AAPL;
  const navItems = [
    { group: "WORKSPACE", items: [{ label: "Workspace", icon: "grid" }, { label: "Watchlists", icon: "list" }, { label: "Charts", icon: "chart" }] },
    { group: "MARKETS", items: [{ label: "Scanner", icon: "scan" }, { label: "News & Tape", icon: "news" }] },
    { group: "ACCOUNT", items: [{ label: "Portfolio", icon: "briefcase" }, { label: "Risk Navigator", icon: "sliders" }] },
  ];
  const ribbon = useMemo(() => [
    { label: "NET LIQUIDATION", value: "$100,000.00", detail: "SIMULATED ACCOUNT" },
    { label: "DAY P&L", value: "$0.00", detail: "0.00%", tone: "up" as const },
    { label: "BUYING POWER", value: "$100,000.00", detail: "CASH-ONLY DEMO" },
    { label: "EXCESS LIQUIDITY", value: "$100,000.00", detail: "NO MARGIN ENABLED" },
  ], []);
  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark"><span /></div>
          <div><div className="brand-name">STOCK<span>CHECKER</span></div><div className="brand-caption">MARKET WORKSTATION <b>v0.1</b></div></div>
        </div>
        <div className="topbar-center"><span className="data-pulse" /> DEMO MARKET FEED <span className="top-divider" /> SIMULATED TICKS · 500MS</div>
        <div className="topbar-actions"><span className="market-status"><i /> SIMULATED SESSION</span><button className="icon-button" aria-label="Notifications"><Icon name="bell" /></button><div className="avatar">SC</div></div>
      </header>

      <div className="account-ribbon">
        {ribbon.map((item) => <Stat key={item.label} label={item.label} value={item.value} detail={item.detail} tone={item.tone} />)}
        <div className="ribbon-market"><span className="live-dot" /><div><b>NYSE / NASDAQ</b><small>SESSION STATUS UNVERIFIED</small></div></div>
      </div>

      <div className="body-layout">
        <aside className="sidebar">
          <div className="sidebar-label">TRADING DESK</div>
          {navItems.map((section) => <div className="nav-group" key={section.group}>
            <div className="nav-group-label">{section.group}</div>
            {section.items.map((item) => <button key={item.label} onClick={() => setActiveNav(item.label)} className={activeNav === item.label ? "nav-item active" : "nav-item"}><Icon name={item.icon} /><span>{item.label}</span>{item.label === "Workspace" && <i className="nav-current" />}</button>)}
          </div>)}
          <div className="sidebar-bottom"><div className="secure-icon">✓</div><div><b>PAPER ENVIRONMENT</b><small>No broker connected</small></div></div>
        </aside>

        <main className="main-content">
          <div className="page-heading"><div><div className="eyebrow">MARKET OVERVIEW / {activeNav.toUpperCase()}</div><h1>{activeNav === "Workspace" ? "Trading workspace" : activeNav}</h1><p>{activeNav === "Workspace" ? "A unified market workspace. Linked panels follow the active symbol." : "This module is reserved for its dedicated implementation phase."}</p></div><div className="heading-right"><span className="sample-pill"><i /> SAMPLE DATA ONLY</span><span className="updated-at">UPDATED {new Date(quote.updatedAt).toLocaleTimeString()}</span></div></div>
          {activeNav === "Workspace" ? <Workspace quotes={quotes} selected={selected} onSelect={setSelected} /> :
            <section className="panel phase-placeholder"><div className="placeholder-icon"><Icon name="grid" /></div><div className="eyebrow">MODULE ROADMAP</div><h2>{activeNav} is a dedicated build phase</h2><p>We are keeping the workspace modular so each feature gets its own implementation and verification pass. Your watchlist and simulated market engine are already running behind the scenes.</p><button className="back-button" onClick={() => setActiveNav("Workspace")}>Return to workspace <Icon name="arrow" /></button></section>}
        </main>
      </div>
      <footer className="statusbar"><span><i className="status-green" /> ENGINE RUNNING</span><span>DATA SOURCE: SYNTHETIC / NOT EXCHANGE DATA</span><span>LINK GROUP <b className="mono">A · BLUE</b></span><span>STOCK CHECKER BUILD 0.1.0</span></footer>
    </div>
  );
}

export default App;
