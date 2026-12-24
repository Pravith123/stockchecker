import { useEffect, useMemo, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from "react";
import { loadNamedWatchlists, loadActiveWatchlistId, saveNamedWatchlists, saveActiveWatchlistId, saveWatchlist, type SavedWatchlist } from "./data/watchlist";
import { exponentialMovingAverage, relativeStrengthIndex, simpleMovingAverage } from "./lib/indicators";
import { getAlpacaCandles, getAlpacaLatestQuote, getCandles, getCompanyNews, getHealth, getMarketNews, getQuotes, getSavedAlpacaCredentials, getSavedApiKey, getSavedChartProvider, getSavedConnectionMode, getSavedGateway, normalizeGateway, saveAlpacaCredentials, saveApiKey, saveChartProvider, saveConnectionMode, saveGateway, searchSymbols, type ChartProvider } from "./services/marketApi";
import type { Candle, MarketNewsItem, QuoteSnapshot, SymbolSearchResult, TopOfBookQuote } from "./types";

const money = (value?: number) => typeof value === "number" && Number.isFinite(value)
  ? value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—";
const timeText = (timestamp: number) => timestamp > 0 ? new Date(timestamp * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "—";
const nameMap: Record<string, string> = { AAPL:"Apple Inc.",NVDA:"NVIDIA Corp.",MSFT:"Microsoft Corp.",AMZN:"Amazon.com Inc.",GOOGL:"Alphabet Inc.",META:"Meta Platforms Inc.",TSLA:"Tesla Inc.",SPY:"SPDR S&P 500 ETF" };
const resolutions = [{v:"1",l:"1m"},{v:"5",l:"5m"},{v:"15",l:"15m"},{v:"60",l:"1H"},{v:"D",l:"1D"},{v:"W",l:"1W"}];
const calendarDate = (date:Date) => date.toISOString().slice(0,10);
const timeAgo = (timestamp:number) => { const seconds=Math.max(0,Math.floor(Date.now()/1000)-timestamp); return seconds<60?seconds+"s ago":seconds<3600?Math.floor(seconds/60)+"m ago":seconds<86400?Math.floor(seconds/3600)+"h ago":new Date(timestamp*1000).toLocaleDateString(); };

function Icon({ name }: { name: string }) {
  const paths: Record<string,string> = {
    grid:"M3 3h7v7H3z M14 3h7v7h-7z M14 14h7v7h-7z M3 14h7v7H3z",
    chart:"M3 3v18h18 M7 14l4-4 4 3 6-8",list:"M8 6h13 M8 12h13 M8 18h13 M3 6h.01 M3 12h.01 M3 18h.01",
    scan:"M4 7V4h3 M17 4h3v3 M20 17v3h-3 M7 20H4v-3 M4 12h16",news:"M4 4h16v16H4z M8 8h8 M8 12h8 M8 16h5",
    search:"M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15z M16 16l5 5",
    book:"M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5z M4 5.5v12 M8 7h8 M8 11h8",
    settings:"M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M19 12a7 7 0 0 0-.2-1.6l1.3-1-1.5-2.6-1.6.6a7 7 0 0 0-2.7-1.6L14 4h-3l-.3 1.8A7 7 0 0 0 8 7.4l-1.6-.6L5 9.4l1.3 1A7 7 0 0 0 6 12c0 .6.1 1.1.2 1.6l-1.3 1 1.5 2.6 1.6-.6a7 7 0 0 0 2.7 1.6L11 20h3l.3-1.8a7 7 0 0 0 2.7-1.6l1.6.6 1.5-2.6-1.3-1c.1-.5.2-1 .2-1.6z",
    plus:"M12 5v14 M5 12h14",x:"M18 6 6 18 M6 6l12 12",arrow:"M5 12h14 M13 6l6 6-6 6"
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="icon" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name] ?? paths.grid}/></svg>;
}
function Badge({ state }: { state:"missing"|"checking"|"connected"|"error" }) {
  const label = state==="connected"?"FINNHUB CONNECTED":state==="checking"?"CONNECTING":state==="error"?"GATEWAY ERROR":"DATA NOT CONNECTED";
  return <span className={`status-pill status-${state}`}><i/>{label}</span>;
}
function SearchPanel({ connection, onAdd }: { connection: { mode:"local"|"worker"; apiKey:string; gateway:string }; onAdd:(result:SymbolSearchResult)=>void }) {
  const configured = connection.mode === "local" ? Boolean(connection.apiKey) : Boolean(connection.gateway);
  const [query,setQuery]=useState(""); const [results,setResults]=useState<SymbolSearchResult[]>([]);
  const [loading,setLoading]=useState(false); const [error,setError]=useState("");
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); if(!query.trim()||!configured) return; setLoading(true);setError("");
    try { const data=await searchSymbols(connection,query.trim());setResults(data.results.slice(0,12));if(!data.results.length)setError("No matching US symbols found."); }
    catch(err){setError(err instanceof Error?err.message:"Symbol search failed.");} finally {setLoading(false);}
  }
  return <section className="panel search-panel">
    <div className="panel-heading"><div><div className="eyebrow">FINNHUB SYMBOL LOOKUP</div><h2>Find a stock or ETF</h2></div><span className="link-badge">US LISTINGS</span></div>
    <form className="symbol-search" onSubmit={submit}><Icon name="search"/><input value={query} onChange={e=>setQuery(e.target.value)} disabled={!configured} placeholder="Search by ticker or company name…"/><button className="small-button primary" disabled={!configured||loading||!query.trim()}>{loading?"SEARCHING":"SEARCH"}</button></form>
    {!configured&&<p className="search-help">Add a Finnhub key in Settings to enable provider-backed search.</p>}
    {error&&<p className="inline-error">{error}</p>}
    {results.length>0&&<div className="search-results">{results.map(item=><button key={item.symbol} className="search-result" onClick={()=>{onAdd(item);setQuery("");setResults([]);}}><span><b>{item.displaySymbol||item.symbol}</b><small>{item.description}</small></span><span className="result-type">{item.type||"SECURITY"} <Icon name="plus"/></span></button>)}</div>}
  </section>;
}
function Watchlist({ symbols, quotes, selected, onSelect, onRemove }: {
  symbols:string[];quotes:Record<string,QuoteSnapshot>;selected:string;onSelect:(s:string)=>void;onRemove:(s:string)=>void;
}) {
  const [filter,setFilter]=useState("");
  const list=symbols.filter(s=>s.toLowerCase().includes(filter.toLowerCase())||(nameMap[s]||"").toLowerCase().includes(filter.toLowerCase()));
  return <section className="panel watch-panel">
    <div className="panel-heading"><div><div className="eyebrow">LINKED SYMBOLS</div><h2>Watchlist</h2></div><span className="link-badge">A · BLUE</span></div>
    <label className="searchbox"><Icon name="search"/><input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Filter watchlist…"/></label>
    <div className="watch-header"><span>SYMBOL</span><span className="right">LAST / CHANGE</span></div>
    <div className="watch-rows">{list.map(symbol=>{
      const quote=quotes[symbol]; const positive=(quote?.change??0)>=0;
      return <div key={symbol} className={`watch-row ${selected===symbol?"selected":""}`}>
        <button className="watch-select" onClick={()=>onSelect(symbol)}><span className="symbol-cell"><b>{symbol}</b><small>{nameMap[symbol]||"Listed security"}</small></span>
          <span className="watch-quote"><b>{money(quote?.current)}</b><small className={quote?(positive?"positive":"negative"):"muted"}>{quote?`${quote.percentChange>=0?"+":""}${quote.percentChange.toFixed(2)}%`:"NO QUOTE"}</small></span>
        </button><button className="remove-symbol" onClick={()=>onRemove(symbol)} title={`Remove ${symbol}`} aria-label={`Remove ${symbol}`}><Icon name="x"/></button>
      </div>;
    })}{!list.length&&<div className="empty-state">No matching symbols.</div>}</div>
    <div className="panel-foot"><span>{symbols.length} symbols</span><span className="provider-label">PROVIDER SNAPSHOTS</span></div>
  </section>;
}
function CandleChart({candles,showSma,showEma,resolution}:{candles:Candle[];showSma:boolean;showEma:boolean;resolution:string}) {
  const width=840,height=290,left=14,right=14,top=16,bottom=214,volBottom=270,plotWidth=width-left-right;
  const [hoverIndex,setHoverIndex]=useState<number|null>(null);
  if(!candles.length)return <div className="chart-empty"><div className="chart-empty-mark"><Icon name="chart"/></div><b>Historical candles unavailable</b><span>No candles came back from Finnhub. Check the selected interval, symbol coverage and your account's historical-data access.</span></div>;
  const max=Math.max(...candles.map(c=>c.high));const min=Math.min(...candles.map(c=>c.low));const pad=Math.max((max-min)*.06,max*.001);
  const high=max+pad,low=Math.max(0,min-pad),range=high-low||1,maxVol=Math.max(1,...candles.map(c=>c.volume));
  const cell=plotWidth/candles.length;
  const x=(i:number)=>left+(i+.5)*cell;const y=(p:number)=>top+((high-p)/range)*(bottom-top);
  const closes=candles.map(c=>c.close),sma=simpleMovingAverage(closes,20),ema=exponentialMovingAverage(closes,20);
  const path=(values:(number|null)[])=>values.map((v,i)=>v===null?"":`${i===0||values[i-1]===null?"M":"L"} ${x(i).toFixed(2)} ${y(v).toFixed(2)}`).filter(Boolean).join(" ");
  const handlePointerMove=(event:ReactPointerEvent<SVGSVGElement>)=>{
    const rect=event.currentTarget.getBoundingClientRect();if(!rect.width)return;
    const chartX=(event.clientX-rect.left)/rect.width*width;
    const index=Math.max(0,Math.min(candles.length-1,Math.floor((chartX-left)/cell)));
    setHoverIndex(index);
  };
  const point=hoverIndex===null?null:candles[hoverIndex];
  const dateLabel=point?new Date(point.time*1000).toLocaleString(undefined,resolution==="D"||resolution==="W"
    ?{month:"short",day:"2-digit",year:"numeric"}
    :{month:"short",day:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}):"";
  const barChange=point&&point.open!==0?(point.close/point.open-1)*100:0;
  const hoverRows:[string,string][]=point&&hoverIndex!==null?[
    ["OPEN",money(point.open)],["HIGH",money(point.high)],["LOW",money(point.low)],["CLOSE",money(point.close)],
    ["VOLUME",point.volume.toLocaleString("en-US")],
    ["BAR CHANGE",`${barChange>=0?"+":""}${barChange.toFixed(2)}%`],
    ...(showSma?[[ "SMA 20",money(sma[hoverIndex]??undefined) ] as [string,string]]:[]),
    ...(showEma?[[ "EMA 20",money(ema[hoverIndex]??undefined) ] as [string,string]]:[])
  ]:[];
  return <div className="candle-chart-interactive">
    <svg className="candle-chart" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label="Historical candlestick chart. Hover over a candle to inspect its OHLCV data."
      onPointerMove={handlePointerMove} onPointerLeave={()=>setHoverIndex(null)}>
      {[0,1,2,3,4].map(i=>{const yy=top+i/4*(bottom-top);return <g key={i}><line x1={left} x2={width-right} y1={yy} y2={yy} className="chart-grid"/><text x={width-right} y={yy-4} textAnchor="end" className="chart-label">{(high-i/4*range).toFixed(2)}</text></g>})}
      {candles.map((c,i)=>{const xx=x(i),w=Math.max(2,Math.min(11,cell*.62)),up=c.close>=c.open,yy=y(Math.max(c.open,c.close)),hh=Math.max(1.4,y(Math.min(c.open,c.close))-yy),vh=c.volume/maxVol*(volBottom-bottom-8);return <g key={c.time}><line x1={xx} x2={xx} y1={y(c.high)} y2={y(c.low)} stroke={up?"#26c99a":"#f06470"} strokeWidth="1.2"/><rect x={xx-w/2} y={yy} width={w} height={hh} fill={up?"#26c99a":"#f06470"} rx=".6"/><rect x={xx-w/2} y={volBottom-vh} width={w} height={vh} fill={up?"#26c99a":"#f06470"} opacity=".35"/></g>})}
      {showSma&&<path d={path(sma)} fill="none" stroke="#e6bd67" strokeWidth="1.7" vectorEffect="non-scaling-stroke"/>}
      {showEma&&<path d={path(ema)} fill="none" stroke="#71adff" strokeWidth="1.7" vectorEffect="non-scaling-stroke"/>}
      <rect x={left} y={top} width={plotWidth} height={volBottom-top} fill="transparent" pointerEvents="all"/>
      {point&&hoverIndex!==null&&<g pointerEvents="none"><line x1={x(hoverIndex)} x2={x(hoverIndex)} y1={top} y2={volBottom} stroke="#c1d5d1" strokeWidth="1" strokeDasharray="4 4" opacity=".8"/><line x1={left} x2={width-right} y1={y(point.close)} y2={y(point.close)} stroke="#c1d5d1" strokeWidth=".8" strokeDasharray="3 5" opacity=".45"/><circle cx={x(hoverIndex)} cy={y(point.close)} r="4" fill="#dcebe5" stroke="#173b30" strokeWidth="1.5"/></g>}
      <line x1={left} x2={width-right} y1={bottom+3} y2={bottom+3} className="volume-separator"/>
      <text x={left} y={height-5} className="chart-label">VOLUME</text>
      <text x={width-right} y={height-5} textAnchor="end" className="chart-label">{new Date(candles[candles.length-1].time*1000).toLocaleDateString()}</text>
    </svg>
    {point&&<div className="chart-hover-card">
      <div className="chart-hover-date"><b>{dateLabel}</b><span>{resolution==="D"?"1D":resolution==="W"?"1W":resolution==="60"?"1H":`${resolution}m`}</span></div>
      <div className="chart-hover-grid">{hoverRows.map(([label,value])=><div className="chart-hover-cell" key={label}><span>{label}</span><b className={label==="BAR CHANGE"?(barChange>=0?"positive":"negative"):""}>{value}</b></div>)}</div>
    </div>}
    {!point&&<div className="chart-hover-hint">HOVER A CANDLE FOR OHLCV</div>}
  </div>;
}
function ChartPanel({symbol,quote,candles,candleState,candleError,resolution,onResolution,refreshing,chartProvider}:{symbol:string;quote?:QuoteSnapshot;candles:Candle[];candleState:"idle"|"loading"|"ready"|"error";candleError:string;resolution:string;onResolution:(v:string)=>void;refreshing:boolean;chartProvider:ChartProvider}) {
  const [smaOn,setSmaOn]=useState(false);const [emaOn,setEmaOn]=useState(false);
  const rsi=useMemo(()=>relativeStrengthIndex(candles.map(c=>c.close)),[candles]);
  return <section className="panel chart-panel">
    <div className="panel-heading chart-heading"><div><div className="eyebrow">HISTORICAL PRICE CHART <span className="link-badge">{chartProvider==="alpaca"?"ALPACA · IEX":"FINNHUB"}</span></div><div className="chart-title"><h2>{symbol}</h2><span>{nameMap[symbol]||"Selected security"}</span></div></div>
      <div className="chart-price"><b>{money(quote?.current)}</b><span className={quote?(quote.change>=0?"positive":"negative"):"muted"}>{quote?`${quote.change>=0?"+":"−"}${money(Math.abs(quote.change))} · ${quote.percentChange.toFixed(2)}%`:"Waiting for provider quote"}</span></div></div>
    <div className="chart-toolbar"><div className="segmented">{resolutions.map(r=><button key={r.v} className={resolution===r.v?"active":""} onClick={()=>onResolution(r.v)}>{r.l}</button>)}</div>
      <div className="segmented"><button className={smaOn?"active":""} onClick={()=>setSmaOn(v=>!v)}>SMA 20</button><button className={emaOn?"active":""} onClick={()=>setEmaOn(v=>!v)}>EMA 20</button></div></div>
    <div className="chart-status"><i className={candleState==="ready"?"good-dot":"warning-dot"}/>{candleState==="loading"?"LOADING HISTORICAL BARS":candleState==="ready"?(chartProvider==="alpaca"?"ALPACA IEX HISTORICAL OHLCV":"FINNHUB HISTORICAL OHLCV"):candleState==="error"?"HISTORY UNAVAILABLE":"NO HISTORICAL DATA"}{refreshing&&<span className="refreshing">QUOTE REFRESHING</span>}</div>
    {candleState==="error"&&<div className="chart-message">{candleError}</div>}
    <div className="chart-wrap"><CandleChart candles={candles} showSma={smaOn} showEma={emaOn} resolution={resolution}/></div>
    <div className="chart-legend"><span><i className="legend-up"/>UP</span><span><i className="legend-down"/>DOWN</span>{smaOn&&<span><i className="legend-sma"/>SMA 20</span>}{emaOn&&<span><i className="legend-ema"/>EMA 20</span>}<span>RSI 14 <b>{rsi===null?"—":rsi.toFixed(1)}</b></span></div>
  </section>;
}
function QuoteDetails({quote}:{quote?:QuoteSnapshot}) {
  const metrics=[["OPEN",money(quote?.open)],["DAY HIGH",money(quote?.high)],["DAY LOW",money(quote?.low)],["PREVIOUS CLOSE",money(quote?.previousClose)]];
  return <section className="panel quote-panel"><div className="panel-heading"><div><div className="eyebrow">PROVIDER SNAPSHOT</div><h2>Quote details</h2></div><span className="muted tiny">FINNHUB REST</span></div>
    <div className="metrics-grid">{metrics.map(([label,value])=><div className="metric" key={label}><span>{label}</span><b>{value}</b></div>)}</div>
    <div className="quote-timestamp"><span>PROVIDER TIMESTAMP</span><b>{quote?timeText(quote.timestamp):"—"}</b></div>
    <p className="micro-note">The quote snapshot endpoint does not supply bid/ask depth or consolidated time-and-sales. Those values are not fabricated.</p>
  </section>;
}

function TopOfBookPanel({symbol,quote,state,error,onOpenSettings}:{symbol:string;quote:TopOfBookQuote|null;state:"missing"|"loading"|"ready"|"error";error:string;onOpenSettings:()=>void}) {
  const spread=quote&&quote.bidPrice>0&&quote.askPrice>0?quote.askPrice-quote.bidPrice:null;
  const quoteTime=quote?new Date(quote.timestamp*1000).toLocaleString():"—";
  return <section className="panel top-book-panel">
    <div className="panel-heading">
      <div><div className="eyebrow">ALPACA · IEX FEED</div><h2>Top of Book <span className="book-level">LEVEL 1</span></h2></div>
      <span className={state==="ready"?"book-state good":"book-state"}>{state==="ready"?"QUOTE RECEIVED":state==="loading"?"LOADING":state==="error"?"UNAVAILABLE":"NOT CONNECTED"}</span>
    </div>
    <div className="book-symbol-row"><b>{symbol||"—"}</b><span>Best displayed bid and ask</span></div>
    {state==="missing"&&<div className="book-empty"><p>Add Alpaca credentials in Settings to view this symbol's latest IEX top-of-book quote.</p><button className="small-button primary" onClick={onOpenSettings}>OPEN SETTINGS</button></div>}
    {state==="loading"&&<div className="book-empty">REQUESTING LATEST PROVIDER QUOTE…</div>}
    {state==="error"&&<div className="book-empty"><p>{error}</p></div>}
    {state==="ready"&&quote&&<div className="book-sides">
      <div className="book-side bid-side"><div className="book-side-title">BID <span>BUYERS</span></div><b>{quote.bidPrice>0?money(quote.bidPrice):"NO BID"}</b><div>{quote.bidSize.toLocaleString("en-US")} SHARES</div><small>EXCHANGE {quote.bidExchange}</small></div>
      <div className="book-side ask-side"><div className="book-side-title">ASK <span>SELLERS</span></div><b>{quote.askPrice>0?money(quote.askPrice):"NO ASK"}</b><div>{quote.askSize.toLocaleString("en-US")} SHARES</div><small>EXCHANGE {quote.askExchange}</small></div>
    </div>}
    {state==="ready"&&quote&&<div className="book-meta"><span>DISPLAYED SPREAD</span><b>{spread!==null?money(spread):"—"}</b><span>QUOTE TIME</span><b>{quoteTime}</b></div>}
    <p className="book-disclaimer">Level 1 only: one best bid and one best ask from the IEX feed. This is not a full Level 2 order book or consolidated view of every exchange. No orders are submitted.</p>
  </section>;
}

function WatchlistsPage({lists,activeListId,quotes,selected,onSwitch,onCreate,onRename,onDelete,onSelect,onRemove}:{lists:SavedWatchlist[];activeListId:string;quotes:Record<string,QuoteSnapshot>;selected:string;onSwitch:(id:string)=>void;onCreate:(name:string)=>void;onRename:(id:string,name:string)=>void;onDelete:(id:string)=>void;onSelect:(symbol:string)=>void;onRemove:(symbol:string)=>void}) {
  const active=lists.find(list=>list.id===activeListId)??lists[0];
  const [newName,setNewName]=useState("");const [renameDraft,setRenameDraft]=useState(active?.name??"");
  const [filter,setFilter]=useState("");
  useEffect(()=>setRenameDraft(active?.name??""),[active?.id,active?.name]);
  const rows=(active?.symbols??[]).filter(symbol=>symbol.toLowerCase().includes(filter.toLowerCase()));
  const changes=rows.map(symbol=>quotes[symbol]?.percentChange).filter((value):value is number=>typeof value==="number"&&Number.isFinite(value));
  const mean=changes.length?changes.reduce((sum,value)=>sum+value,0)/changes.length:null;
  return <div className="watchlists-page">
    <section className="panel watchlist-manager-panel">
      <div className="panel-heading"><div><div className="eyebrow">PERSONAL RESEARCH GROUPS</div><h2>Saved watchlists</h2></div><span className="link-badge">{lists.length} LIST{lists.length===1?"":"S"}</span></div>
      <div className="saved-list-grid">{lists.map(list=><button key={list.id} className={list.id===activeListId?"saved-list-card active":"saved-list-card"} onClick={()=>onSwitch(list.id)}><span className="saved-list-icon"><Icon name="list"/></span><b>{list.name}</b><small>{list.symbols.length} symbols</small><i>{list.id===activeListId?"ACTIVE":"OPEN LIST"}</i></button>)}</div>
      <form className="create-list-form" onSubmit={event=>{event.preventDefault();if(newName.trim()){onCreate(newName.trim());setNewName("");}}}>
        <input className="control" value={newName} maxLength={32} onChange={event=>setNewName(event.target.value)} placeholder="Name a new watchlist…"/>
        <button className="small-button primary" disabled={!newName.trim()||lists.length>=20}><Icon name="plus"/> CREATE LIST</button>
      </form>
    </section>
    {active&&<section className="panel watchlist-detail-panel">
      <div className="panel-heading"><div><div className="eyebrow">ACTIVE WATCHLIST</div><h2>{active.name}</h2></div><span className="link-badge">{active.symbols.length} SYMBOLS</span></div>
      <div className="watchlist-edit-row">
        <form className="rename-list-form" onSubmit={event=>{event.preventDefault();if(renameDraft.trim())onRename(active.id,renameDraft.trim());}}><input className="control" value={renameDraft} maxLength={32} onChange={event=>setRenameDraft(event.target.value)}/><button className="small-button" disabled={!renameDraft.trim()||renameDraft.trim()===active.name}>RENAME</button></form>
        <button className="small-button danger" disabled={lists.length<=1} onClick={()=>onDelete(active.id)}>DELETE LIST</button>
      </div>
      <div className="watchlist-summary"><div><span>SYMBOLS</span><b>{active.symbols.length}</b></div><div><span>QUOTED</span><b>{active.symbols.filter(symbol=>quotes[symbol]).length}</b></div><div><span>MEAN CHANGE</span><b className={mean===null?"muted":mean>=0?"positive":"negative"}>{mean===null?"—":mean.toFixed(2)+"%"}</b></div></div>
      <label className="searchbox watchlist-filter"><Icon name="search"/><input value={filter} onChange={event=>setFilter(event.target.value)} placeholder="Filter this list…"/></label>
      <div className="data-table-wrap"><table className="data-table"><thead><tr><th>SYMBOL</th><th>LAST</th><th>CHANGE</th><th>DAY HIGH</th><th>DAY LOW</th><th/></tr></thead><tbody>
        {rows.map(symbol=>{const quote=quotes[symbol];return <tr key={symbol} className={selected===symbol?"row-selected":""}><td><button className="table-symbol" onClick={()=>onSelect(symbol)}><b>{symbol}</b><small>{nameMap[symbol]??"Listed security"}</small></button></td><td className="mono">{money(quote?.current)}</td><td className={quote?(quote.change>=0?"positive":"negative"):"muted"}>{quote?(quote.percentChange>=0?"+":"")+quote.percentChange.toFixed(2)+"%":"—"}</td><td className="mono">{money(quote?.high)}</td><td className="mono">{money(quote?.low)}</td><td><button className="remove-symbol" aria-label={"Remove "+symbol} onClick={()=>onRemove(symbol)}><Icon name="x"/></button></td></tr>})}
        {!rows.length&&<tr><td colSpan={6} className="table-empty">{active.symbols.length?"No symbols match this filter.":"This list is empty. Use Find Symbol to add securities."}</td></tr>}
      </tbody></table></div>
      <p className="micro-note">Watchlists are saved only in this browser. Quotes are provider snapshots, not a streaming feed.</p>
    </section>}
  </div>;
}
function ScannerPage({symbols,quotes,selected,onSelect}:{symbols:string[];quotes:Record<string,QuoteSnapshot>;selected:string;onSelect:(symbol:string)=>void}) {
  const [query,setQuery]=useState("");const [direction,setDirection]=useState("all");const [minimum,setMinimum]=useState("0");const [sort,setSort]=useState("change");
  const rows=useMemo(()=>symbols.map(symbol=>({symbol,quote:quotes[symbol]})).filter(row=>{
    if(!row.quote)return false;
    if(query&&!row.symbol.toLowerCase().includes(query.toLowerCase()))return false;
    if(direction==="up"&&row.quote.percentChange<=0)return false;
    if(direction==="down"&&row.quote.percentChange>=0)return false;
    return Math.abs(row.quote.percentChange)>=Number(minimum);
  }).sort((a,b)=>sort==="price"?(b.quote!.current-a.quote!.current):sort==="symbol"?a.symbol.localeCompare(b.symbol):b.quote!.percentChange-a.quote!.percentChange),[symbols,quotes,query,direction,minimum,sort]);
  const quoted=symbols.filter(symbol=>quotes[symbol]).length;
  return <div className="scanner-page">
    <section className="panel scanner-intro"><div className="panel-heading"><div><div className="eyebrow">LOCAL QUOTE FILTER</div><h2>Watchlist scanner</h2></div><span className="link-badge">READ ONLY</span></div><p>Screen the symbols in your active watchlist using their latest Finnhub quote snapshots. This is not a whole-market scan and does not generate trading signals.</p>
      <div className="scanner-stats"><div><span>LISTED</span><b>{symbols.length}</b></div><div><span>WITH QUOTES</span><b>{quoted}</b></div><div><span>UP</span><b className="positive">{symbols.filter(symbol=>(quotes[symbol]?.percentChange??0)>0).length}</b></div><div><span>DOWN</span><b className="negative">{symbols.filter(symbol=>(quotes[symbol]?.percentChange??0)<0).length}</b></div></div>
    </section>
    <section className="panel scanner-table-panel">
      <div className="scanner-filters"><label className="searchbox"><Icon name="search"/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Filter ticker…"/></label>
        <select className="control scanner-select" value={direction} onChange={event=>setDirection(event.target.value)}><option value="all">All directions</option><option value="up">Positive change</option><option value="down">Negative change</option></select>
        <select className="control scanner-select" value={minimum} onChange={event=>setMinimum(event.target.value)}><option value="0">Any move</option><option value="1">At least 1%</option><option value="2">At least 2%</option><option value="5">At least 5%</option></select>
        <select className="control scanner-select" value={sort} onChange={event=>setSort(event.target.value)}><option value="change">Sort by change</option><option value="price">Sort by price</option><option value="symbol">Sort by symbol</option></select></div>
      <div className="data-table-wrap"><table className="data-table scanner-table"><thead><tr><th>SYMBOL</th><th>LAST</th><th>CHANGE</th><th>OPEN</th><th>HIGH</th><th>LOW</th><th>QUOTE TIME</th></tr></thead><tbody>
      {rows.map(({symbol,quote})=><tr key={symbol} className={selected===symbol?"row-selected":""}><td><button className="table-symbol" onClick={()=>onSelect(symbol)}><b>{symbol}</b><small>{nameMap[symbol]??"Listed security"}</small></button></td><td className="mono">{money(quote?.current)}</td><td className={quote&&quote.percentChange>=0?"positive":"negative"}>{quote?(quote.percentChange>=0?"+":"")+quote.percentChange.toFixed(2)+"%":"—"}</td><td className="mono">{money(quote?.open)}</td><td className="mono">{money(quote?.high)}</td><td className="mono">{money(quote?.low)}</td><td className="muted">{quote?timeText(quote.timestamp):"—"}</td></tr>)}
      {!rows.length&&<tr><td colSpan={7} className="table-empty">{quoted?"No symbols match these filters.":"No verified quote snapshots yet. Configure Finnhub in Settings."}</td></tr>}
      </tbody></table></div>
      <div className="panel-foot"><span>Showing {rows.length} of {symbols.length} tracked symbols</span><span className="provider-label">FINNHUB QUOTE SNAPSHOTS</span></div>
    </section>
  </div>;
}
function NewsPage({connection,configured,selected,onOpenSettings}:{connection:{mode:"local"|"worker";apiKey:string;gateway:string};configured:boolean;selected:string;onOpenSettings:()=>void}) {
  const [scope,setScope]=useState("market");const [items,setItems]=useState<MarketNewsItem[]>([]);
  const [loading,setLoading]=useState(false);const [error,setError]=useState("");const [reload,setReload]=useState(0);
  useEffect(()=>{
    if(!configured){setItems([]);setLoading(false);setError("");return;}
    const controller=new AbortController();setLoading(true);setError("");
    const to=new Date();const from=new Date(to.getTime()-7*86400000);
    const request=scope==="market"?getMarketNews(connection,"general",controller.signal):getCompanyNews(connection,selected,calendarDate(from),calendarDate(to),controller.signal);
    request.then(result=>{setItems(result);}).catch(err=>{if(err instanceof DOMException&&err.name==="AbortError")return;setItems([]);setError(err instanceof Error?err.message:"News request failed.");}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[connection,configured,selected,scope,reload]);
  return <div className="news-page">
    <section className="panel news-feed-panel">
      <div className="panel-heading"><div><div className="eyebrow">FINNHUB NEWS FEED</div><h2>{scope==="market"?"Market headlines":selected+" company news"}</h2></div><button className="small-button" disabled={!configured||loading} onClick={()=>setReload(value=>value+1)}>{loading?"LOADING…":"REFRESH FEED"}</button></div>
      <div className="news-toolbar"><div className="segmented"><button className={scope==="market"?"active":""} onClick={()=>setScope("market")}>MARKET</button><button className={scope==="company"?"active":""} disabled={!selected} onClick={()=>setScope("company")}>{selected||"SYMBOL"} NEWS</button></div><span className="provider-label">{scope==="market"?"GENERAL MARKET CATEGORY":"LAST 7 CALENDAR DAYS"}</span></div>
      {!configured&&<div className="news-empty"><Icon name="news"/><b>Connect market data to load news</b><p>Save a Finnhub key or configure your Worker in Settings. No headlines are fabricated.</p><button className="small-button primary" onClick={onOpenSettings}>OPEN SETTINGS</button></div>}
      {configured&&error&&<div className="chart-message">{error}</div>}
      {configured&&loading&&<div className="news-loading">REQUESTING PROVIDER HEADLINES…</div>}
      {configured&&!loading&&!error&&!items.length&&<div className="news-empty"><Icon name="news"/><b>No provider headlines returned</b><p>Try refreshing later or check whether the selected symbol has company-news coverage.</p></div>}
      {configured&&!loading&&items.length>0&&<div className="news-list">{items.map(item=><article className="news-item" key={item.id+"-"+item.datetime}><div className="news-meta"><span>{item.source}</span><span>{timeAgo(item.datetime)}</span><span>{item.category.toUpperCase()}</span></div><h3><a href={item.url} target="_blank" rel="noopener noreferrer">{item.headline}</a></h3>{item.summary&&<p>{item.summary}</p>}{item.related&&<div className="news-related">RELATED · {item.related}</div>}</article>)}</div>}
      <div className="panel-foot"><span>{items.length} provider articles</span><span className="provider-label">LINKS OPEN THE ORIGINAL PUBLISHER</span></div>
    </section>
    <aside className="panel news-side-panel"><div className="eyebrow">ABOUT THIS FEED</div><h2>News &amp; Tape</h2><p>This module displays headlines and summaries supplied by Finnhub and links to the original publisher.</p><p>It is a news reader, not an exchange time-and-sales tape. No trade prints or market depth are synthesized.</p><div className="connection-row"><span>Selected symbol</span><b>{selected||"—"}</b></div><div className="connection-row"><span>News scope</span><b>{scope==="market"?"General market":"Company"}</b></div></aside>
  </div>;
}


function OptionsMatrixExplorer() {
  const columns=["EARLIER","MIDPOINT","CLOSER","REFERENCE DATE"];
  const rows=[
    {label:"WELL ABOVE",copy:"The underlying price would be well above a chosen reference level. This describes price location only, not whether any contract gains or loses value."},
    {label:"ABOVE",copy:"The underlying price would be above the reference level. The distance from that reference is qualitative here, not a quoted price or a forecast."},
    {label:"AT REFERENCE",copy:"The underlying price would be around the reference level. The reference is a teaching aid, not a selected strike or a live market quote."},
    {label:"BELOW",copy:"The underlying price would be below the reference level. That does not determine the result of an options position by itself."},
    {label:"WELL BELOW",copy:"The underlying price would be well below the reference level. This is a relative price description, not a probability or prediction."}
  ];
  const columnCopy=[
    "Earlier in the conceptual timeline, with more time remaining before the reference date.",
    "A middle point in the conceptual timeline. It is not a specific calendar date.",
    "Closer to the reference date, with less time remaining.",
    "The reference date in this educational diagram. Actual contract expiration and broker cut-off rules can differ."
  ];
  const [selected,setSelected]=useState({row:2,column:1});
  const activeRow=rows[selected.row];
  const activeColumn=columns[selected.column];
  return <section className="panel options-section options-matrix-explorer">
    <div className="panel-heading">
      <div><div className="eyebrow">INTERACTIVE VISUAL REFERENCE</div><h2>Price &amp; time matrix</h2></div>
      <span className="link-badge">LEARNING EXPLORER</span>
    </div>
    <p className="options-intro">Explore the two axes found in a typical options-analysis matrix. Hover, focus, or select a cell to inspect its price context and time context.</p>
    <div className="concept-matrix-wrap">
      <div className="concept-matrix-time-label">TIME CONTEXT · EARLIER → REFERENCE DATE</div>
      <div className="concept-matrix">
        <div className="concept-matrix-corner">PRICE CONTEXT</div>
        {columns.map((column,index)=><div className="concept-matrix-col-label" key={column}><span>{column}</span><small>{index===0?"MORE TIME":index===3?"REFERENCE":index===2?"LESS TIME":"IN BETWEEN"}</small></div>)}
        {rows.map((row,rowIndex)=><div className="concept-matrix-row" key={row.label}>
          <div className="concept-matrix-row-label">{row.label}</div>
          {columns.map((column,columnIndex)=>{
            const isSelected=selected.row===rowIndex&&selected.column===columnIndex;
            const shade=(rowIndex+columnIndex)%4;
            return <button type="button" key={column}
              className={`concept-matrix-cell shade-${shade}${isSelected?" selected":""}`}
              aria-pressed={isSelected}
              aria-label={`${row.label} price context, ${column.toLowerCase()} time context`}
              onMouseEnter={()=>setSelected({row:rowIndex,column:columnIndex})}
              onFocus={()=>setSelected({row:rowIndex,column:columnIndex})}
              onClick={()=>setSelected({row:rowIndex,column:columnIndex})}
            ><span>INSPECT</span><small>{isSelected?"SELECTED":"VIEW"}</small></button>;
          })}
        </div>)}
      </div>
      <div className="concept-matrix-detail" aria-live="polite">
        <div className="concept-detail-heading"><span>SELECTED CELL</span><b>{activeRow.label} · {activeColumn}</b></div>
        <div className="concept-detail-grid">
          <div><span>PRICE AXIS</span><p>{activeRow.copy}</p></div>
          <div><span>TIME AXIS</span><p>{columnCopy[selected.column]}</p></div>
        </div>
        <p className="concept-detail-note">This cell combines two descriptive axes. It does not show profit, loss, probability, a forecast, or the value of an options position.</p>
      </div>
    </div>
    <div className="concept-matrix-legend"><span><i className="concept-swatch shade-a"/>REFERENCE ZONE A</span><span><i className="concept-swatch shade-b"/>REFERENCE ZONE B</span><span><i className="concept-swatch shade-c"/>REFERENCE ZONE C</span><span><i className="concept-swatch shade-d"/>REFERENCE ZONE D</span></div>
    <p className="pnl-static-note">Cell colors are decorative zones only. No numbers or colors represent financial outcomes.</p>
  </section>;
}

function OptionsBasicsPage() {
  const topics=[
    {title:"Call",tag:"CONTRACT TYPE",body:"A call contract gives its holder the right, but not the obligation, to buy the underlying asset at the contract's stated strike price, subject to its terms."},
    {title:"Put",tag:"CONTRACT TYPE",body:"A put contract gives its holder the right, but not the obligation, to sell the underlying asset at the contract's stated strike price, subject to its terms."},
    {title:"Strike price",tag:"CONTRACT TERM",body:"The contract price used to define the exercise right. It does not predict where the underlying asset will trade."},
    {title:"Expiration",tag:"CONTRACT TERM",body:"The date on which the contract expires. After expiration, the contract no longer provides its prior rights. Exercise and broker cut-off rules can matter before that date."},
    {title:"Premium",tag:"CONTRACT VALUE",body:"The quoted price of an option contract. It is affected by the underlying price, time remaining, expected volatility, rates, dividends and market liquidity."},
    {title:"Moneyness",tag:"PRICE RELATIONSHIP",body:"A description of the relationship between the underlying price and a contract's strike. Common labels are in-the-money, at-the-money and out-of-the-money."},
    {title:"Intrinsic value",tag:"VALUE COMPONENT",body:"The amount by which an option is in-the-money, if any, under its contract terms. It is not the same as the option's full market premium."},
    {title:"Time value",tag:"VALUE COMPONENT",body:"The part of an option's premium above its intrinsic value. It generally changes as time passes and as market expectations change."}
  ];
  const greeks=[
    {name:"Delta",symbol:"Δ",desc:"An estimate of how much an option's value may change for a one-unit move in the underlying price, all else equal."},
    {name:"Gamma",symbol:"Γ",desc:"An estimate of how quickly delta may change as the underlying price moves."},
    {name:"Theta",symbol:"Θ",desc:"An estimate of sensitivity to the passage of time. It is a model estimate, not a fixed daily charge."},
    {name:"Vega",symbol:"ν",desc:"An estimate of sensitivity to a change in implied volatility."},
    {name:"Rho",symbol:"ρ",desc:"An estimate of sensitivity to changes in interest rates."}
  ];
  const [expanded,setExpanded]=useState("Delta");
  return <div className="options-reference-page">
    <section className="panel options-hero">
      <div className="eyebrow">REFERENCE LIBRARY / DERIVATIVES</div>
      <h2>Options concepts</h2>
      <p>A plain-language guide to the terms that appear in options research. This page explains concepts only. It does not display contracts, calculate positions, rank strategies, or make trading suggestions.</p>
      <div className="options-hero-tags"><span>EDUCATIONAL</span><span>NO LIVE CONTRACT DATA</span><span>NO ORDER TOOLS</span></div>
    </section>
    <section className="panel options-section">
      <div className="panel-heading"><div><div className="eyebrow">THE BASICS</div><h2>What the contract terms mean</h2></div><span className="link-badge">REFERENCE</span></div>
      <div className="options-topic-grid">{topics.map(topic=><article className="options-topic" key={topic.title}><span>{topic.tag}</span><h3>{topic.title}</h3><p>{topic.body}</p></article>)}</div>
    </section>
    <section className="panel options-section">
      <div className="panel-heading"><div><div className="eyebrow">SENSITIVITY MEASURES</div><h2>The five commonly discussed Greeks</h2></div><span className="link-badge">MODEL ESTIMATES</span></div>
      <p className="options-intro">Greeks describe how theoretical option values may respond to changes in pricing inputs. They are not guarantees, forecasts, or exact measurements of future results.</p>
      <div className="greek-list">{greeks.map(greek=><button key={greek.name} className={expanded===greek.name?"greek-row expanded":"greek-row"} onClick={()=>setExpanded(current=>current===greek.name?"":greek.name)} aria-expanded={expanded===greek.name}><span className="greek-symbol">{greek.symbol}</span><span className="greek-name">{greek.name}</span><span className="greek-copy">{expanded===greek.name?greek.desc:"Select to read the definition."}</span><span className="greek-chevron">{expanded===greek.name?"−":"+"}</span></button>)}</div>
    </section>
    <section className="options-two-column">
      <article className="panel options-section"><div className="eyebrow">VOLATILITY</div><h2>Implied vs. historical</h2>
        <p><b>Implied volatility (IV)</b> is derived from option prices and reflects the volatility level embedded in those prices under a pricing model.</p>
        <p><b>Historical volatility</b> describes how much an asset's price actually fluctuated over a past period.</p>
        <p>They measure different things. Neither tells you with certainty what will happen next.</p>
      </article>
      <article className="panel options-section"><div className="eyebrow">MARKET QUALITY</div><h2>Liquidity and quotes</h2>
        <p><b>Bid</b> is a displayed buying price; <b>ask</b> is a displayed selling price. The difference is called the spread.</p>
        <p>Open interest and volume describe different aspects of contract activity. Neither guarantees that a contract can be traded at a displayed price.</p>
        <p>Displayed quotes can be delayed, incomplete, or stale.</p>
      </article>
    </section>
    <OptionsMatrixExplorer/>
    <section className="panel options-risk-panel">
      <div className="options-risk-icon">!</div>
      <div><div className="eyebrow">IMPORTANT RISK NOTES</div><h2>Expiration, exercise and assignment are not small print</h2>
        <p>Options are complex contracts. A holder's rights and a writer's obligations differ. Exercise can result in an underlying position; assignment can require a writer to fulfill the contract. Early exercise, automatic exercise policies, corporate actions, expiration cut-offs and broker procedures can change outcomes.</p>
        <p>Buying an option can result in losing the full premium paid. Writing some options can create losses substantially larger than the initial amount received, and certain short-option exposures can be theoretically unlimited. These concepts are not a complete risk assessment.</p>
      </div>
    </section>
    <section className="options-source-note">
      <b>Scope of this page</b>
      <p>Educational definitions only. No strategy templates, payoff calculators, probability rankings, option-chain lookup, live options flow, alerts, or saved positions are provided.</p>
    </section>
  </div>;
}

function TermsConditionsPage() {
  return <div className="terms-page">
    <section className="panel terms-hero">
      <div className="eyebrow">STOCK CHECKER · SITE TERMS</div>
      <h2>Terms &amp; Conditions</h2>
      <p>Last updated: December 24, 2026</p>
      <p>These draft terms describe the intended use and limits of Stock Checker. They should be reviewed by the adult responsible for the site and, where appropriate, a qualified attorney before the site is offered as a public service.</p>
    </section>
    <div className="terms-grid">
      <section className="panel terms-section"><span>01 · ACCEPTABLE USE</span><h3>Use the site responsibly</h3>
        <p>Use Stock Checker only for lawful, personal research and educational purposes. Do not misuse the service, attempt to disrupt it, or misrepresent its data or features.</p>
      </section>
      <section className="panel terms-section"><span>02 · INFORMATION ONLY</span><h3>No financial advice or recommendations</h3>
        <p>Stock Checker displays general market information and educational material. It does not provide personalized investment, trading, tax, or legal advice, and it does not recommend buying, selling, or holding any security or contract.</p>
        <p>Nothing on the site is an offer, solicitation, or promise of any financial result. Do not treat a chart, scanner result, news item, educational diagram, or market quote as a recommendation.</p>
      </section>
      <section className="panel terms-section"><span>03 · DATA &amp; AVAILABILITY</span><h3>Third-party data can be incomplete</h3>
        <p>Market information may be supplied by third-party providers, including Finnhub and Alpaca. Data may be delayed, incomplete, stale, unavailable, or inaccurate. Different feeds may show different prices, sizes, timestamps, and coverage.</p>
        <p>Stock Checker does not guarantee that any quote, candle, timestamp, headline, or other displayed information is accurate, complete, current, uninterrupted, or suitable for a particular purpose.</p>
      </section>
      <section className="panel terms-section"><span>04 · READ-ONLY SCOPE</span><h3>No order placement</h3>
        <p>Stock Checker is designed as a read-only research interface. It does not submit orders, execute trades, connect to brokerage account or position endpoints, or guarantee that an action can be completed through any third-party service.</p>
        <p>Educational diagrams are illustrative. They are not forecasts, live contract valuations, or calculations of a particular user's position.</p>
      </section>
      <section className="panel terms-section"><span>05 · USER RESPONSIBILITY</span><h3>Independently verify information</h3>
        <p>You are responsible for evaluating information from this site and for decisions you make independently. Before acting on financial information, verify it directly with authoritative sources and consider your own circumstances and the risks involved.</p>
        <p>Past market performance and displayed scenarios do not guarantee future results.</p>
      </section>
      <section className="panel terms-section"><span>06 · BROWSER STORAGE</span><h3>Protect API credentials</h3>
        <p>Some settings, watchlists, and API credentials are stored in the browser's local storage. Browser storage is not secure secret storage. Scripts running on this site and people with access to the browser profile may be able to read those values.</p>
        <p>Do not enter credentials you are not authorized to use, and do not use browser-local credential storage on a shared or untrusted device. Never publish API keys in source code or public repositories.</p>
      </section>
      <section className="panel terms-section"><span>07 · EXTERNAL SERVICES</span><h3>Third-party websites and providers</h3>
        <p>Links and data connections to third-party services are provided for convenience. Those services operate under their own terms, privacy practices, fees, access limits, and availability. Stock Checker does not control or guarantee third-party services.</p>
      </section>
      <section className="panel terms-section"><span>08 · DISCLAIMERS</span><h3>Provided as available</h3>
        <p>To the maximum extent permitted by applicable law, the site and its content are provided on an “as is” and “as available” basis, without warranties of any kind, whether express or implied.</p>
        <p>No disclaimer or acknowledgement on this page is intended to exclude liability or rights that cannot legally be excluded or waived.</p>
      </section>
      <section className="panel terms-section"><span>09 · LIABILITY</span><h3>Limits are subject to applicable law</h3>
        <p>To the extent permitted by applicable law, the site operator is not responsible for indirect, incidental, special, consequential, or punitive losses arising from use of, or inability to use, the site or reliance on displayed information.</p>
        <p>This wording is not a guarantee of legal protection and does not automatically transfer or eliminate liability. Any limitation applies only where legally enforceable.</p>
      </section>
      <section className="panel terms-section"><span>10 · CHANGES</span><h3>Terms may be updated</h3>
        <p>These terms may be revised as the site changes. The “Last updated” date above indicates the current draft revision. Continuing to use the site after an update does not make any term enforceable where applicable law says otherwise.</p>
      </section>
    </div>
    <section className="terms-review-note">
      <b>BEFORE PUBLIC USE</b>
      <p>This is general draft language for a small read-only project, not lawyer-approved legal language. Review it alongside an appropriate privacy notice, data-provider terms, and the laws that apply to the site operator and users.</p>
    </section>
  </div>;
}

function SettingsPage({ mode, apiKey, gateway, chartProvider, alpacaKeyId, alpacaSecret, onModeChange, onApiKeySave, onGatewaySave, onChartProviderChange, onAlpacaSave }: {
  mode:"local"|"worker"; apiKey:string; gateway:string; chartProvider:ChartProvider; alpacaKeyId:string; alpacaSecret:string;
  onModeChange:(mode:"local"|"worker")=>void;
  onApiKeySave:(key:string)=>void; onGatewaySave:(url:string)=>void;
  onChartProviderChange:(provider:ChartProvider)=>void; onAlpacaSave:(keyId:string,secret:string)=>void;
}) {
  const [keyDraft,setKeyDraft]=useState(apiKey);
  const [gatewayDraft,setGatewayDraft]=useState(gateway);
  const [alpacaKeyDraft,setAlpacaKeyDraft]=useState(alpacaKeyId);
  const [alpacaSecretDraft,setAlpacaSecretDraft]=useState(alpacaSecret);
  const [showKey,setShowKey]=useState(false);
  const [showAlpacaSecret,setShowAlpacaSecret]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  function saveKey(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage("");
    try { onApiKeySave(keyDraft.trim()); setMessage(keyDraft.trim() ? "API key saved in this browser." : "Local API key cleared."); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not save the API key."); }
  }
  function saveWorker(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage("");
    try { onGatewaySave(normalizeGateway(gatewayDraft)); setMessage(gatewayDraft.trim() ? "Secure Worker URL saved in this browser." : "Worker URL cleared."); }
    catch (err) { setError(err instanceof Error ? err.message : "Invalid Worker URL."); }
  }
  function saveAlpaca(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage("");
    try { onAlpacaSave(alpacaKeyDraft.trim(),alpacaSecretDraft.trim()); setMessage(alpacaKeyDraft.trim() ? "Alpaca credentials saved in this browser." : "Alpaca credentials cleared."); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not save Alpaca credentials."); }
  }
  return <div className="settings-layout">
    <section className="panel settings-panel">
      <div className="panel-heading"><div><div className="eyebrow">PREFERENCES / DATA SOURCE</div><h2>Market-data connection</h2></div><Badge state={mode==="local"?(apiKey?"connected":"missing"):(gateway?"checking":"missing")}/></div>
      <p className="settings-intro">Choose how this browser connects to Finnhub. Your settings stay in this browser profile and are not committed to GitHub.</p>
      <div className="settings-mode-grid">
        <button type="button" className={mode==="local"?"mode-card selected":"mode-card"} onClick={()=>{onModeChange("local");setMessage("");}}>
          <span className="mode-card-icon"><Icon name="settings"/></span><b>Local API key</b><small>Paste a Finnhub key and store it in this browser.</small><i>{mode==="local"?"SELECTED":"SELECT"}</i>
        </button>
        <button type="button" className={mode==="worker"?"mode-card selected":"mode-card"} onClick={()=>{onModeChange("worker");setMessage("");}}>
          <span className="mode-card-icon"><Icon name="grid"/></span><b>Secure Worker</b><small>Use a Cloudflare Worker with its own server-side secret.</small><i>{mode==="worker"?"SELECTED":"SELECT"}</i>
        </button>
      </div>
      {mode==="local" ? <form className="settings-form" onSubmit={saveKey}>
        <label className="field-label" htmlFor="finnhub-local-key">FINNHUB API KEY</label>
        <div className="secret-input-row">
          <input id="finnhub-local-key" className="control secret-input" type={showKey?"text":"password"} value={keyDraft} onChange={e=>setKeyDraft(e.target.value)} autoComplete="off" spellCheck={false} placeholder="Paste your Finnhub API key"/>
          <button type="button" className="small-button" onClick={()=>setShowKey(v=>!v)}>{showKey?"HIDE":"REVEAL"}</button>
        </div>
        <div className="settings-actions">
          <button className="small-button primary" type="submit">SAVE LOCALLY</button>
          <button className="small-button danger" type="button" onClick={()=>{setKeyDraft("");onApiKeySave("");setMessage("Local API key cleared.");setError("");}}>CLEAR KEY</button>
          <span className="saved-indicator">{apiKey?"KEY SAVED IN THIS BROWSER":"NO LOCAL KEY SAVED"}</span>
        </div>
        <div className="local-key-warning"><b>LOCAL STORAGE NOTICE</b><p>The key is stored in this browser's localStorage, not in GitHub. Finnhub browser requests attach it as a URL parameter, which may be visible in browser network tools. Anyone who can use this browser profile or run scripts on this page may be able to access it. Use this mode only on a device and browser profile you trust.</p></div>
      </form> : <form className="settings-form" onSubmit={saveWorker}>
        <label className="field-label" htmlFor="worker-url">CLOUDFLARE WORKER URL</label>
        <input id="worker-url" className="control" value={gatewayDraft} onChange={e=>setGatewayDraft(e.target.value)} placeholder="https://stock-checker-market-api.example.workers.dev"/>
        <div className="settings-actions"><button className="small-button primary" type="submit">SAVE WORKER URL</button><span className="saved-indicator">{gateway?"WORKER URL SAVED":"NO WORKER URL SAVED"}</span></div>
        <p className="micro-note">The Finnhub token is configured as a Cloudflare Worker secret. Deployment steps are in worker/README.md.</p>
      </form>}
      <div className="settings-form chart-source-settings">
        <div className="eyebrow">CHART HISTORY PROVIDER</div>
        <h3>Choose the candle source</h3>
        <p className="settings-intro">Quotes and symbol search stay on Finnhub. This setting only changes where historical candles come from.</p>
        <div className="settings-mode-grid chart-provider-grid">
          <button type="button" className={chartProvider==="finnhub"?"mode-card selected":"mode-card"} onClick={()=>onChartProviderChange("finnhub")}><b>Finnhub</b><small>Use the current Finnhub candle endpoint.</small><i>{chartProvider==="finnhub"?"SELECTED":"SELECT"}</i></button>
          <button type="button" className={chartProvider==="alpaca"?"mode-card selected":"mode-card"} onClick={()=>onChartProviderChange("alpaca")}><b>Alpaca · IEX</b><small>Use Alpaca historical stock bars on the IEX feed.</small><i>{chartProvider==="alpaca"?"SELECTED":"SELECT"}</i></button>
        </div>
        {chartProvider==="alpaca"&&<form className="alpaca-credentials-form" onSubmit={saveAlpaca}>
          <label className="field-label" htmlFor="alpaca-key-id">ALPACA API KEY ID</label>
          <input id="alpaca-key-id" className="control" type="text" value={alpacaKeyDraft} onChange={e=>setAlpacaKeyDraft(e.target.value)} autoComplete="off" spellCheck={false} placeholder="Paste API key ID"/>
          <label className="field-label" htmlFor="alpaca-secret">ALPACA API SECRET</label>
          <div className="secret-input-row"><input id="alpaca-secret" className="control secret-input" type={showAlpacaSecret?"text":"password"} value={alpacaSecretDraft} onChange={e=>setAlpacaSecretDraft(e.target.value)} autoComplete="off" spellCheck={false} placeholder="Paste API secret"/><button type="button" className="small-button" onClick={()=>setShowAlpacaSecret(v=>!v)}>{showAlpacaSecret?"HIDE":"REVEAL"}</button></div>
          <div className="settings-actions"><button className="small-button primary" type="submit">SAVE LOCALLY</button><button className="small-button danger" type="button" onClick={()=>{setAlpacaKeyDraft("");setAlpacaSecretDraft("");onAlpacaSave("","");setMessage("Alpaca credentials cleared.");setError("");}}>CLEAR CREDENTIALS</button><span className="saved-indicator">{alpacaKeyId&&alpacaSecret?"ALPACA CREDENTIALS SAVED":"NO ALPACA CREDENTIALS SAVED"}</span></div>
          <div className="local-key-warning"><b>BROWSER STORAGE SECURITY</b><p>Both values are stored in this browser’s localStorage and sent in Alpaca request headers. They are not uploaded to GitHub, but they are accessible to scripts running on this page and to anyone with access to this browser profile. Use only credentials you are authorized to use on a trusted device. This connection is read-only and calls the market-data endpoint only.</p></div>
          <p className="micro-note">The free Basic feed is IEX-only and has market-data history limits. It is not the full consolidated SIP feed. Plan permissions and rate limits still apply.</p>
        </form>}
      </div>
      {message&&<p className="settings-success">{message}</p>}
      {error&&<p className="inline-error">{error}</p>}
    </section>
    <aside className="panel settings-side-panel">
      <div className="eyebrow">CONNECTION SUMMARY</div><h2>Current configuration</h2>
      <div className="connection-row"><span>Mode</span><b>{mode==="local"?"Browser-local key":"Secure Worker"}</b></div>
      <div className="connection-row"><span>Local key</span><b>{apiKey?"Saved":"Not saved"}</b></div>
      <div className="connection-row"><span>Worker URL</span><b>{gateway?"Saved":"Not configured"}</b></div>
      <div className="connection-row"><span>Storage</span><b>This browser only</b></div>
      <div className="connection-row"><span>Chart history</span><b>{chartProvider==="alpaca"?"Alpaca IEX":"Finnhub"}</b></div>
      <div className="connection-row"><span>Alpaca credentials</span><b>{alpacaKeyId&&alpacaSecret?"Saved locally":"Not configured"}</b></div>
      <div className="settings-help"><b>Recommended for personal use</b><p>Local mode is convenient for one trusted device. Secure Worker mode is the better choice for shared devices or a public-facing setup.</p></div>
      <div className="settings-help"><b>Data availability</b><p>Finnhub plan limits still apply. Historical stock candles require Premium access on Finnhub.</p></div>
    </aside>
  </div>;
}

function App() {
  const [showRiskNotice,setShowRiskNotice]=useState(()=>{
    try { return window.localStorage.getItem("stockchecker.risk-notice.v1") !== "accepted"; }
    catch { return true; }
  });
  const acknowledgeRiskNotice=()=>{
    try { window.localStorage.setItem("stockchecker.risk-notice.v1","accepted"); } catch {}
    setShowRiskNotice(false);
  };
  const [gateway,setGateway]=useState(getSavedGateway);
  const [apiKey,setApiKey]=useState(getSavedApiKey);
  const [connectionMode,setConnectionMode]=useState(getSavedConnectionMode);
  const [alpacaCredentials,setAlpacaCredentials]=useState(getSavedAlpacaCredentials);
  const [chartProvider,setChartProvider]=useState<ChartProvider>(getSavedChartProvider);
  const [watchlists,setWatchlists]=useState(loadNamedWatchlists);const [activeListId,setActiveListId]=useState(loadActiveWatchlistId);const [selected,setSelected]=useState("AAPL");
  const [quotes,setQuotes]=useState<Record<string,QuoteSnapshot>>({});
  const [topBookQuote,setTopBookQuote]=useState<TopOfBookQuote|null>(null);
  const [topBookState,setTopBookState]=useState<"missing"|"loading"|"ready"|"error">("missing");
  const [topBookError,setTopBookError]=useState("");
  const [connection,setConnection]=useState<"missing"|"checking"|"connected"|"error">("missing");
  const [connectionError,setConnectionError]=useState("");const [lastRefresh,setLastRefresh]=useState(0);const [refreshing,setRefreshing]=useState(false);
  const [resolution,setResolution]=useState("D");const [candles,setCandles]=useState<Candle[]>([]);
  const [candleState,setCandleState]=useState<"idle"|"loading"|"ready"|"error">("idle");const [candleError,setCandleError]=useState("");
  const [activeNav,setActiveNav]=useState("Workspace");const [searching,setSearching]=useState(false);
  const activeList=watchlists.find(list=>list.id===activeListId)??watchlists[0];
  const watchlist=activeList?.symbols??[];
  const symbolKey=watchlist.join(",");
  const connectionConfig=useMemo(()=>({mode:connectionMode,apiKey,gateway}),[connectionMode,apiKey,gateway]);
  const configured=connectionMode==="local"?Boolean(apiKey):Boolean(gateway);
  function updateActiveSymbols(next:string[]|((current:string[])=>string[])){setWatchlists(current=>current.map(list=>list.id===activeListId?{...list,symbols:(typeof next==="function"?next(list.symbols):next).slice(0,50)}:list));}
  useEffect(()=>{saveNamedWatchlists(watchlists);saveActiveWatchlistId(activeListId);saveWatchlist(watchlist);},[watchlists,activeListId,symbolKey]);

  useEffect(()=>{
    if(!watchlist.length){setConnection("missing");setConnectionError("");setQuotes({});return;}
    if(!configured){setConnection("missing");setConnectionError("");setQuotes({});return;}
    const controller=new AbortController();let active=true;
    async function refresh(){
      if(!active)return;setRefreshing(true);
      try{
        const health=await getHealth(connectionConfig,controller.signal);
        if(!health.configured)throw new Error("The selected Finnhub connection is not configured.");
        const response=await getQuotes(connectionConfig,watchlist,controller.signal);
        if(!active)return;
        setQuotes(current=>({...current,...Object.fromEntries(response.results.map(q=>[q.symbol,q]))}));
        setLastRefresh(Date.now());setConnection(response.results.length?"connected":"error");
        setConnectionError(response.errors[0]?.error??(response.results.length?"":"No quote data returned."));
      }catch(err){
        if(!active||(err instanceof DOMException&&err.name==="AbortError"))return;
        setConnection("error");setConnectionError(err instanceof Error?err.message:"Market-data connection failed.");
      }finally{if(active)setRefreshing(false);}
    }
    void refresh();const timer=window.setInterval(()=>void refresh(),30_000);
    return()=>{active=false;controller.abort();window.clearInterval(timer);};
  },[connectionConfig,symbolKey,configured]);

  useEffect(()=>{
    if(!selected){setTopBookQuote(null);setTopBookState("missing");setTopBookError("");return;}
    const hasCredentials=Boolean(alpacaCredentials.apiKeyId.trim()&&alpacaCredentials.apiSecret.trim());
    if(!hasCredentials){setTopBookQuote(null);setTopBookState("missing");setTopBookError("");return;}
    const controller=new AbortController();let active=true;let pending=false;
    setTopBookQuote(null);setTopBookState("loading");setTopBookError("");
    async function refreshTopBook(){
      if(!active||pending)return;
      pending=true;
      try{
        const result=await getAlpacaLatestQuote(alpacaCredentials,selected,controller.signal);
        if(!active)return;
        setTopBookQuote(result);setTopBookState("ready");setTopBookError("");
      }catch(error){
        if(!active||(error instanceof DOMException&&error.name==="AbortError"))return;
        setTopBookState("error");setTopBookError(error instanceof Error?error.message:"Top-of-book request failed.");
      }finally{pending=false;}
    }
    void refreshTopBook();
    const timer=window.setInterval(()=>void refreshTopBook(),30_000);
    return()=>{active=false;controller.abort();window.clearInterval(timer);};
  },[selected,alpacaCredentials]);

  useEffect(()=>{
    if(!selected){setCandles([]);setCandleState("idle");setCandleError("");return;}
    const alpacaConfigured=Boolean(alpacaCredentials.apiKeyId&&alpacaCredentials.apiSecret);
    if(chartProvider==="alpaca"&&!alpacaConfigured){setCandles([]);setCandleState("error");setCandleError("Add both Alpaca credentials in Settings to load historical chart data.");return;}
    if(chartProvider==="finnhub"&&!configured){setCandles([]);setCandleState("idle");setCandleError("");return;}
    const controller=new AbortController();setCandles([]);setCandleState("loading");setCandleError("");
    const now=Math.floor(Date.now()/1000);
    const ranges:Record<string,number>={"1":2*86400,"5":7*86400,"15":14*86400,"60":30*86400,D:365*86400,W:5*365*86400};
    const request=chartProvider==="alpaca"
      ? getAlpacaCandles(alpacaCredentials,selected,resolution,now-ranges[resolution],now,controller.signal)
      : getCandles(connectionConfig,selected,resolution,now-ranges[resolution],now,controller.signal);
    void request.then(result=>{setCandles(result.candles);setCandleState(result.candles.length?"ready":"error");if(!result.candles.length)setCandleError(chartProvider==="alpaca"?"Alpaca returned no IEX candles for this symbol and interval. Check the requested date range and data permissions.":"Finnhub returned no candles for this symbol and interval.");})
      .catch(err=>{if(err instanceof DOMException&&err.name==="AbortError")return;setCandles([]);setCandleState("error");setCandleError(err instanceof Error?err.message:"Historical data request failed.");});
    return()=>controller.abort();
  },[connectionConfig,configured,selected,resolution,chartProvider,alpacaCredentials]);

  function setApiKeyLocally(value:string){saveApiKey(value);setApiKey(value);if(value){saveConnectionMode("local");setConnectionMode("local");}setQuotes({});}
  function setWorkerUrl(value:string){saveGateway(value);setGateway(value);if(value){saveConnectionMode("worker");setConnectionMode("worker");}setQuotes({});}
  function changeConnectionMode(value:"local"|"worker"){saveConnectionMode(value);setConnectionMode(value);setQuotes({});}
  function changeChartProvider(value:ChartProvider){saveChartProvider(value);setChartProvider(value);}
  function saveAlpacaLocally(keyId:string,secret:string){saveAlpacaCredentials(keyId,secret);setAlpacaCredentials({apiKeyId:keyId,apiSecret:secret});}
  function switchWatchlist(id:string){const list=watchlists.find(item=>item.id===id);if(!list)return;setActiveListId(id);setSelected(list.symbols[0]??"");}
  function createWatchlist(name:string){if(watchlists.length>=20)return;const id="list-"+Date.now().toString(36);setWatchlists(current=>[...current,{id,name:name.trim().slice(0,32),symbols:[]}]);setActiveListId(id);setSelected("");}
  function renameWatchlist(id:string,name:string){setWatchlists(current=>current.map(list=>list.id===id?{...list,name:name.trim().slice(0,32)}:list));}
  function deleteWatchlist(id:string){if(watchlists.length<=1)return;const next=watchlists.filter(list=>list.id!==id);setWatchlists(next);if(activeListId===id){setActiveListId(next[0].id);setSelected(next[0].symbols[0]??"");}}
  function addSymbol(result:SymbolSearchResult){const symbol=result.symbol.toUpperCase();updateActiveSymbols(current=>current.includes(symbol)?current:[...current,symbol].slice(0,50));setSelected(symbol);setSearching(false);setActiveNav("Workspace");}
  function removeSymbol(symbol:string){updateActiveSymbols(current=>{const next=current.filter(item=>item!==symbol);if(symbol===selected)setSelected(next[0]??"");return next;});}
  const quote=quotes[selected];const quoteAge=quote?Math.max(0,Math.floor(Date.now()/1000)-quote.timestamp):null;
  const nav=[{group:"WORKSPACE",items:[["Workspace","grid"],["Watchlists","list"],["Charts","chart"]]},{group:"DISCOVERY",items:[["Scanner","scan"],["News & Tape","news"],["Options Basics","book"]]},{group:"PREFERENCES",items:[["Settings","settings"],["Terms & Conditions","book"]]}];
  return <div className="app-shell">
     {showRiskNotice&&<div className="risk-notice-backdrop">
       <section className="risk-notice-dialog" role="dialog" aria-modal="true" aria-labelledby="risk-notice-title" aria-describedby="risk-notice-description">
         <div className="risk-notice-kicker">IMPORTANT · PLEASE READ</div>
         <h2 id="risk-notice-title">Before you continue</h2>
         <p id="risk-notice-description">Stock Checker provides general market information for research and education only. It is not investment, tax, or legal advice, and it does not make recommendations.</p>
         <p><strong>Responsibility for decisions:</strong> Any financial decision you make after viewing information on this site is your own decision and responsibility. You are responsible for independently evaluating the information and any consequences of acting on it.</p>
         <p>Market data, charts, calculations, and third-party news may be delayed, incomplete, inaccurate, or unavailable. Do not rely on this site as your only source of information.</p>
         <p className="risk-notice-footnote">This acknowledgement does not guarantee that the site owner or any other person is released from liability, or change rights that cannot legally be waived.</p>
         <button type="button" className="risk-notice-accept" onClick={acknowledgeRiskNotice}>I UNDERSTAND · CONTINUE</button>
         <div className="risk-notice-storage">This notice is remembered in this browser only.</div>
       </section>
     </div>}

    <header className="topbar">
      <div className="brand"><div className="brand-mark"><span/></div><div><div className="brand-name">STOCK<span>CHECKER</span></div><div className="brand-caption">MARKET RESEARCH WORKSTATION <b>v0.5</b></div></div></div>
      <div className="topbar-center"><span className={connection==="connected"?"data-pulse connected":"data-pulse"}/> MARKET DATA <span className="top-divider"/> SNAPSHOT REFRESH · 30 SEC</div>
      <div className="topbar-actions"><Badge state={connection}/><button className="icon-button" onClick={()=>setActiveNav("Settings")} aria-label="Market-data settings"><Icon name="settings"/></button><div className="avatar">SC</div></div>
    </header>
    <div className="market-ribbon">
      <div><span className="ribbon-label">ACTIVE SYMBOL</span><b className="ribbon-value">{selected}</b></div>
      <div><span className="ribbon-label">LAST PRICE</span><b className="ribbon-value">{money(quote?.current)}</b></div>
      <div><span className="ribbon-label">NET CHANGE</span><b className={`ribbon-value ${quote?(quote.change>=0?"positive":"negative"):""}`}>{quote?`${quote.change>=0?"+":"−"}${money(Math.abs(quote.change))} · ${quote.percentChange.toFixed(2)}%`:"—"}</b></div>
      <div><span className="ribbon-label">QUOTE TIMESTAMP</span><b className="ribbon-value">{quote?timeText(quote.timestamp):"—"}</b></div>
      <div className="ribbon-right"><i className="source-dot"/><div><b>{connection==="connected"?"FINNHUB SNAPSHOT":"PROVIDER UNAVAILABLE"}</b><small>{lastRefresh?`Last refresh ${new Date(lastRefresh).toLocaleTimeString()}`:"No provider response yet"}</small></div></div>
    </div>
    <div className="body-layout">
      <aside className="sidebar"><div className="sidebar-label">RESEARCH DESK</div>
        {nav.map(section=><div className="nav-group" key={section.group}><div className="nav-group-label">{section.group}</div>{section.items.map(([label,icon])=><button key={label} className={activeNav===label?"nav-item active":"nav-item"} onClick={()=>setActiveNav(label)}><Icon name={icon}/><span>{label}</span>{activeNav===label&&<i className="nav-current"/>}</button>)}</div>)}
        <div className="sidebar-bottom"><div className="secure-icon">✓</div><div><b>READ-ONLY WORKSPACE</b><small>No order routing enabled</small></div></div>
      </aside>
      <main className="main-content">
        <div className="page-heading"><div><div className="eyebrow">MARKETS / {activeNav.toUpperCase()}</div><h1>{activeNav==="Workspace"?"Market workspace":activeNav}</h1><p>Provider-backed market information. No trading or account simulation on this page.</p></div><div className="heading-right"><Badge state={connection}/><button className="small-button" onClick={()=>setActiveNav("Settings")}><Icon name="settings"/> DATA SETTINGS</button></div></div>
        {connectionError&&<div className="connection-warning"><b>MARKET DATA NOTICE</b><span>{connectionError}</span></div>}
        {activeNav==="Settings"?<SettingsPage mode={connectionMode} apiKey={apiKey} gateway={gateway} chartProvider={chartProvider} alpacaKeyId={alpacaCredentials.apiKeyId} alpacaSecret={alpacaCredentials.apiSecret} onModeChange={changeConnectionMode} onApiKeySave={setApiKeyLocally} onGatewaySave={setWorkerUrl} onChartProviderChange={changeChartProvider} onAlpacaSave={saveAlpacaLocally}/>:
        activeNav==="Workspace"?<>
          {searching&&<SearchPanel connection={connectionConfig} onAdd={addSymbol}/>}
          <div className="workspace-grid">
            <div className="left-column"><Watchlist symbols={watchlist} quotes={quotes} selected={selected} onSelect={setSelected} onRemove={removeSymbol}/><button className="add-symbol-button" onClick={()=>setSearching(v=>!v)}><Icon name="plus"/> FIND SYMBOL</button></div>
            <div className="center-column"><ChartPanel symbol={selected} quote={quote} candles={candles} candleState={candleState} candleError={candleError} resolution={resolution} onResolution={setResolution} refreshing={refreshing} chartProvider={chartProvider}/><QuoteDetails quote={quote}/><TopOfBookPanel symbol={selected} quote={topBookQuote} state={topBookState} error={topBookError} onOpenSettings={()=>setActiveNav("Settings")}/></div>
            <div className="right-column">
              <section className="panel data-status-panel"><div className="panel-heading"><div><div className="eyebrow">DATA CONNECTION</div><h2>Feed status</h2></div><Badge state={connection}/></div>
                <div className="connection-row"><span>Quote provider</span><b>Finnhub</b></div><div className="connection-row"><span>Connection</span><b>{connectionMode==="local"?(apiKey?"Browser-local key":"Key not saved"):(gateway?new URL(gateway).host:"Worker not configured")}</b></div><div className="connection-row"><span>Quote refresh</span><b>30 seconds</b></div><div className="connection-row"><span>Last request</span><b>{lastRefresh?new Date(lastRefresh).toLocaleTimeString():"—"}</b></div>
                <button className="small-button full" onClick={()=>setActiveNav("Settings")}>CONFIGURE CONNECTION</button><p className="micro-note">Snapshots refresh every 30 seconds. This is polling, not a WebSocket stream.</p>
              </section>
              <section className="panel market-notes"><div className="eyebrow">DATA INTEGRITY</div><h2>What this feed shows</h2><p>Last price, net change, session high/low, open and previous close from the provider.</p><p>Top of Book shows one provider-supplied IEX bid and ask level. Multi-level Level 2 depth and consolidated time &amp; sales are not available here.</p></section>
              <section className="panel research-actions"><div className="eyebrow">SYMBOL DISCOVERY</div><h2>Explore securities</h2><p>Search Finnhub's supported US symbols by ticker or company name.</p><button className="small-button primary full" onClick={()=>setSearching(v=>!v)}><Icon name="search"/> SEARCH SYMBOLS</button></section>
            </div>
          </div>
        </>:
        activeNav==="Watchlists"?<>
          {searching&&<SearchPanel connection={connectionConfig} onAdd={addSymbol}/>}
          <div className="module-action-row"><span>Manage local groups and symbol membership.</span><button className="small-button primary" onClick={()=>setSearching(v=>!v)}><Icon name="plus"/> FIND SYMBOL</button></div>
          <WatchlistsPage lists={watchlists} activeListId={activeListId} quotes={quotes} selected={selected} onSwitch={switchWatchlist} onCreate={createWatchlist} onRename={renameWatchlist} onDelete={deleteWatchlist} onSelect={symbol=>{setSelected(symbol);setActiveNav("Charts");}} onRemove={removeSymbol}/>
        </>:
        activeNav==="Charts"?<>
          <div className="chart-symbol-bar"><span className="eyebrow">CHART SYMBOLS</span><div className="chart-symbol-pills">{watchlist.map(symbol=><button key={symbol} className={selected===symbol?"active":""} onClick={()=>setSelected(symbol)}>{symbol}</button>)}<button className="add-chart-symbol" onClick={()=>setActiveNav("Watchlists")}><Icon name="plus"/> MANAGE</button></div></div>
          <div className="charts-page"><ChartPanel symbol={selected} quote={quote} candles={candles} candleState={candleState} candleError={candleError} resolution={resolution} onResolution={setResolution} refreshing={refreshing} chartProvider={chartProvider}/><QuoteDetails quote={quote}/><TopOfBookPanel symbol={selected} quote={topBookQuote} state={topBookState} error={topBookError} onOpenSettings={()=>setActiveNav("Settings")}/></div>
        </>:
        activeNav==="Scanner"?<ScannerPage symbols={watchlist} quotes={quotes} selected={selected} onSelect={symbol=>{setSelected(symbol);setActiveNav("Charts");}}/>:
        activeNav==="News & Tape"?<NewsPage connection={connectionConfig} configured={configured} selected={selected} onOpenSettings={()=>setActiveNav("Settings")}/>:
        activeNav==="Options Basics"?<OptionsBasicsPage/>:
        activeNav==="Terms & Conditions"?<TermsConditionsPage/>:
        <section className="panel phase-placeholder"><div className="placeholder-icon"><Icon name="grid"/></div><div className="eyebrow">READ-ONLY MODULE</div><h2>{activeNav}</h2><p>This workspace only shows provider-backed information. No account simulation, order routing, or fabricated market data is included.</p><button className="back-button" onClick={()=>setActiveNav("Workspace")}>Return to workspace <Icon name="arrow"/></button></section>}
      </main>
    </div>
    <footer className="statusbar"><span><i className={connection==="connected"?"status-green":"status-amber"}/>{connection==="connected"?"PROVIDER CONNECTED":"NO VERIFIED MARKET FEED"}</span><span>DATA: FINNHUB VIA CONFIGURED SOURCE</span><span>QUOTE AGE <b>{quoteAge===null?"—":`${quoteAge}s`}</b></span><button type="button" className="status-terms-link" onClick={()=>setActiveNav("Terms & Conditions")}>TERMS &amp; CONDITIONS</button><span>STOCK CHECKER BUILD 0.5.0</span></footer>

  </div>;
}
export default App;
