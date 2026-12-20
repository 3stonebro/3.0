import { compute, detectCycles, detectDrawdown, round } from './lib/mvrv/model.js'
import { publish } from './lib/200wma/model.js'
import { buildPayload } from './lib/fng/model.js'
let weekly
let lastWeeklyDay
function updateWeekly(rows) {
  try {
    if (lastWeeklyDay && rows.at(-1)?.time.slice(0,10) < lastWeeklyDay) throw Error('Older history')
    weekly = publish(rows)
    lastWeeklyDay = JSON.parse(weekly.json).latest.date
    return true
  } catch (err) {
    console.error('200W MA refresh failed:', err.message)
  }
}

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(__dirname, "public");
const CACHE = path.join(__dirname, "data", "history.json");
const FNG_CACHE = path.join(__dirname, "data", "fng.json");
const FNG_OUT = path.join(__dirname, "output", "fng", "series.json");
const FNG_URL = "https://api.alternative.me/fng/?limit=0";
const PORT = Number(process.env.PORT) || 8787;
const DISPLAY_FROM = "2011-01-01";
const HISTORY_URL =
  "https://community-api.coinmetrics.io/v4/timeseries/asset-metrics" +
  "?assets=btc&metrics=PriceUSD,CapMrktCurUSD,CapMVRVCur,SplyCur" +
  "&frequency=1d&start_time=2010-07-18&page_size=10000&paging_from=start";

const state = {
  ready: false,
  dailyAsOf: null,
  std: null,
  realizedCap: null,
  supply: null,
  last: null,
  seriesJSON: null,
};

function applySeries(series) {
  const last = series[series.length - 1];
  const cycles = detectCycles(series);
  const drawdown = detectDrawdown(series);
  const shallower = cycles.every((cycle, i) => i === 0 || cycle.z > cycles[i - 1].z);
  const shown = series.filter((point) => point.t >= DISPLAY_FROM);
  const payload = {
    dailyAsOf: last.t,
    historyFrom: "2010-07-18",
    std: last.std,
    realizedCap: last.rc,
    supply: last.supply,
    last: {
      t: last.t,
      price: last.price,
      z: last.z,
      mvrv: last.mvrv,
      mc: last.mc,
      rc: last.rc,
    },
    cycles,
    drawdown,
    shallower,
    t: shown.map((p) => p.t),
    price: shown.map((p) => round(p.price, p.price >= 100 ? 2 : 6)),
    z: shown.map((p) => round(p.z, 5)),
    mc: shown.map((p) => Math.round(p.mc)),
    rc: shown.map((p) => Math.round(p.rc)),
    mvrv: shown.map((p) => round(p.mvrv, 5)),
  };
  state.ready = true;
  state.dailyAsOf = last.t;
  state.std = last.std;
  state.realizedCap = last.rc;
  state.supply = last.supply;
  state.last = last;
  state.seriesJSON = JSON.stringify(payload);

  const dir = path.join(__dirname, "output", "mvrv")
  try {
    fs.mkdirSync(dir,{recursive:true})
    const file = path.join(dir,"series.json")
    fs.writeFileSync(file+"."+process.pid,state.seriesJSON)
    fs.renameSync(file+"."+process.pid,file)
  } catch (error) { console.error("MVRV export failed:", error.message) }

  const implied = (z) => (last.rc + z * last.std) / last.supply;
  const brief = cycles
    .map((c) => `${c.date} ${c.z.toFixed(3)}`)
    .join(" | ");
  console.log(
    `close ${last.t}  Z ${last.z.toFixed(3)}  price $${Math.round(last.price).toLocaleString("en-US")}`
  );
  console.log(`lows  ${brief}`);
  console.log(
    `drawdown ${drawdown.date} ${drawdown.z.toFixed(3)}   2022-level today $${Math.round(implied(-0.36)).toLocaleString("en-US")}`
  );
}

async function fetchHistory() {
  const rows = [];
  let url = HISTORY_URL;
  for (let page = 0; url && page < 20; page += 1) {
    const response = await fetch(url, {
      headers: { accept: "application/json", "user-agent": "mvrv-zscore-local" },
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) throw new Error(`Coin Metrics ${response.status}`);
    const body = await response.json();
    rows.push(...(body.data || []));
    url = body.next_page_url || null;
  }
  if (rows.length < 1000) throw new Error(`short history (${rows.length} rows)`);
  return rows;
}

function saveCache(rows) {
  fs.mkdirSync(path.dirname(CACHE), { recursive: true });
  const tmp = CACHE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(rows));
  fs.renameSync(tmp, CACHE);
}

function loadCache() {
  try {
    const rows = JSON.parse(fs.readFileSync(CACHE, "utf8")).filter(r => r.time.slice(0,10) < new Date().toISOString().slice(0,10));
    if (Array.isArray(rows) && rows.length > 1000) return rows;
  } catch {
    // first run
  }
  return null;
}

let priceRows = [];
let fngRaw = null;
let fngJSON = null;

function loadFngCache() {
  try {
    const body = JSON.parse(fs.readFileSync(FNG_CACHE, "utf8"));
    const rows = Array.isArray(body) ? body : body.data;
    if (Array.isArray(rows) && rows.length > 100) return rows;
  } catch {
    // first run
  }
  return null;
}

function saveFngCache(rows) {
  fs.mkdirSync(path.dirname(FNG_CACHE), { recursive: true });
  const tmp = FNG_CACHE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(rows));
  fs.renameSync(tmp, FNG_CACHE);
}

function rebuildFng() {
  if (!fngRaw || !priceRows.length) return;
  const payload = buildPayload(fngRaw, priceRows);
  fngJSON = JSON.stringify(payload);
  try {
    fs.mkdirSync(path.dirname(FNG_OUT), { recursive: true });
    const tmp = FNG_OUT + "." + process.pid;
    fs.writeFileSync(tmp, fngJSON);
    fs.renameSync(tmp, FNG_OUT);
  } catch (error) {
    console.error("Fear & Greed export failed:", error.message);
  }
  const fullest = payload.bands.reduce((best, band) => (band.days > best.days ? band : best));
  const latest = payload.latest;
  console.log(
    `fng ${latest.date}  ${latest.value} ${latest.classification}  fullest ${fullest.label} (${fullest.days} days)`
  );
}

async function refreshFng() {
  const response = await fetch(FNG_URL, {
    headers: { accept: "application/json", "user-agent": "bitcoin-dashboards" },
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) throw new Error(`Fear & Greed ${response.status}`);
  const body = await response.json();
  const rows = body.data || [];
  if (rows.length < 100) throw new Error(`short fear and greed history (${rows.length} rows)`);
  saveFngCache(rows);
  fngRaw = rows;
  rebuildFng();
}

let refreshing = false;
async function refresh() {
  if (refreshing) return;
  refreshing = true;
  const fngJob = refreshFng().catch((error) => {
    console.error("Fear & Greed refresh failed:", error.message);
  });
  try {
    const rows = (await fetchHistory()).filter(r => r.time.slice(0,10) < new Date().toISOString().slice(0,10));
    if (!updateWeekly(rows)) throw Error("Daily history rejected, retaining cache");
    saveCache(rows);
    priceRows = rows;
    applySeries(compute(rows));
  } finally {
    await fngJob;
    rebuildFng();
    refreshing = false;
  }
}

let spotCache = { usd: null, source: null, at: 0, live: false };

async function fetchSpot() {
  const attempts = [
    async () => {
      const response = await fetch("https://api.coinbase.com/v2/prices/BTC-USD/spot", {
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error("coinbase");
      const body = await response.json();
      return { usd: Number(body.data.amount), source: "Coinbase" };
    },
    async () => {
      const response = await fetch(
        "https://api.kraken.com/0/public/Ticker?pair=XBTUSD",
        { signal: AbortSignal.timeout(8000) }
      );
      if (!response.ok) throw new Error("kraken");
      const body = await response.json();
      const usd = Number(body.result.XXBTZUSD.c[0]);
      return { usd, source: "Kraken" };
    },
  ];
  let lastError = null;
  for (const attempt of attempts) {
    try {
      const quote = await attempt();
      if (quote.usd > 0) return quote;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error("no spot");
}

async function getSpot() {
  if (spotCache.usd && Date.now() - spotCache.at < 5000) return spotCache;
  try {
    const quote = await fetchSpot();
    spotCache = { usd: quote.usd, source: quote.source, at: Date.now(), live: true };
  } catch (error) {
    if (state.last) {
      spotCache = {
        usd: spotCache.usd || state.last.price,
        source: spotCache.live ? spotCache.source : "last daily close",
        at: spotCache.at || Date.now(),
        live: false,
        error: String(error),
      };
    }
  }
  return spotCache;
}

function buildLive(spot) {
  const price = spot.usd ?? state.last.price;
  const marketCap = price * state.supply;
  return {
    dailyAsOf: state.dailyAsOf,
    price,
    spotAt: spot.at,
    spotSource: spot.source,
    spotLive: Boolean(spot.live),
    marketCap,
    realizedCap: state.realizedCap,
    realizedPrice: state.realizedCap / state.supply,
    std: state.std,
    supply: state.supply,
    z: (marketCap - state.realizedCap) / state.std,
    mvrv: marketCap / state.realizedCap,
    prevClose: state.last.price,
    prevZ: state.last.z,
    date: new Date().toISOString().slice(0, 10),
  };
}

const DIST = path.join(__dirname, "dist");
const FAVICON = path.join(PUBLIC, "shared", "favicon.svg");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
};

function distFile(pathname) {
  const rel = pathname.replace(/^\/+/, "");
  if (!rel) return null;
  const file = path.normalize(path.join(DIST, rel));
  if (file !== DIST && !file.startsWith(DIST + path.sep)) return null;
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return null;
  return file;
}

function send(res, status, body, type) {
  res.writeHead(status, {
    "content-type": type,
    "cache-control": "no-store",
  });
  res.end(body);
}

function handler(req, res) {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/api/200wma" || url.pathname === "/api/200wma.csv") {
    if (!weekly) return send(res, 503, "History unavailable", "text/plain")
    const csv = url.pathname.endsWith(".csv")
    return send(res, 200, csv ? weekly.csv : weekly.json, csv ? "text/csv" : "application/json")
  }
  if (url.pathname === "/api/fng") {
    if (!fngJSON) {
      send(res, 503, JSON.stringify({ error: "warming" }), "application/json");
      return;
    }
    send(res, 200, fngJSON, "application/json; charset=utf-8");
    return;
  }
  if (url.pathname === "/api/series") {
    if (!state.seriesJSON) {
      send(res, 503, JSON.stringify({ error: "warming" }), "application/json");
      return;
    }
    send(res, 200, state.seriesJSON, "application/json; charset=utf-8");
    return;
  }
  if (url.pathname === "/api/live") {
    getSpot()
      .then((spot) => {
        if (!state.ready) {
          send(res, 503, JSON.stringify({ error: "warming" }), "application/json");
          return;
        }
        send(res, 200, JSON.stringify(buildLive(spot)), "application/json; charset=utf-8");
      })
      .catch((error) => {
        send(res, 500, JSON.stringify({ error: error.message }), "application/json");
      });
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    send(res, 400, "Bad request", "text/plain; charset=utf-8");
    return;
  }
  if (pathname === "/favicon.svg" || pathname === "/shared/favicon.svg") {
    send(res, 200, fs.readFileSync(FAVICON), TYPES[".svg"]);
    return;
  }
  if (!fs.existsSync(path.join(DIST, "index.html"))) {
    send(res, 503, "The React client is not built. Run npm start.\n", "text/plain; charset=utf-8");
    return;
  }
  if (pathname.startsWith("/assets/")) {
    const file = distFile(pathname);
    if (!file) {
      send(res, 404, "Not found", "text/plain; charset=utf-8");
      return;
    }
    send(res, 200, fs.readFileSync(file), TYPES[path.extname(file)] || "application/octet-stream");
    return;
  }
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (clean === "/" || clean === "/mvrv" || clean === "/200wma" || clean === "/fng") {
    send(res, 200, fs.readFileSync(path.join(DIST, "index.html")), TYPES[".html"]);
    return;
  }
  send(res, 404, "Not found", "text/plain; charset=utf-8");
}

function listen(port) {
  const server = http.createServer(handler);
  server.on("error", (error) => {
    if (error.code === "EADDRINUSE" && port < PORT + 10) {
      listen(port + 1);
      return;
    }
    console.error(error);
    process.exit(1);
  });
  server.listen(port, () => {
    console.log(`Bitcoin dashboards  http://localhost:${port}/  http://localhost:${port}/mvrv/  http://localhost:${port}/200wma/  http://localhost:${port}/fng/`);
  });
}

fngRaw = loadFngCache();
const cached = loadCache();
if (cached) {
  priceRows = cached;
  updateWeekly(cached);
  applySeries(compute(cached));
  rebuildFng();
  listen(PORT);
  refresh().catch((error) => console.error("refresh failed:", error.message));
} else {
  refresh()
    .then(() => listen(PORT))
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}

setInterval(() => {
  refresh().catch((error) => console.error("refresh failed:", error.message));
}, 10 * 60 * 1000);
