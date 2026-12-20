import {ink, signGradient} from '../shared/palette.js'
import {applyWheelZoom, bindChartGestures, sliceSpan} from '../shared/zoom.js'

const $ = (id) => document.getElementById(id)

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

const WINDOWS = [7, 30, 60, 90, 120]

const state = {
  data: null,
  points: [],
  live: null,
  window: 7,
  indexWindow: 7,
  zWindow: 7,
  pxWindow: 7,
  hover: null,
  indexHover: null,
  band: null,
  zBand: null,
  zBars: [],
  pxBand: null,
  pxBars: [],
  fails: 0,
}

const shown = {
  index: { raw: true, avg: true, price: true },
  pace: { raw: true, avg: true, price: true, pricePct: true },
  bands: Array(10).fill(true),
  zBands: Array(10).fill(true),
  pxBands: Array(10).fill(true),
}

const BAND_COLORS = ["#8c3030", "#c45c49", "#d98962", "#e0b15a", "#cabb7a", "#a8b86a", "#6aaa72", "#3d9468", "#217a58", "#145c42"]

const view = {}
const indexView = {}
let mountId = 0
let paceSpan = { start: 0, end: Infinity }
let indexSpan = { start: 0, end: Infinity }
let syncPace = () => {}
let syncIndex = () => {}

function classify(value) {
  if (value <= 25) return "Extreme Fear"
  if (value <= 46) return "Fear"
  if (value <= 54) return "Neutral"
  if (value <= 75) return "Greed"
  return "Extreme Greed"
}

function fmtDay(iso, long = false) {
  const [y, m, d] = iso.split("-").map(Number)
  const name = (long ? MONTHS : SHORT)[m - 1]
  return long ? `${name} ${d}, ${y}` : `${name} ${d}`
}

function fmtPx(n) {
  if (!(n > 0)) return "—"
  if (n >= 1000) return "$" + Math.round(n).toLocaleString("en-US")
  if (n >= 1) return "$" + n.toFixed(2)
  return "$" + n.toFixed(4)
}

function fmtPct(share) {
  return (share * 100).toFixed(1) + "%"
}

function fmtPctChange(n) {
  if (n == null || Number.isNaN(n)) return "—"
  const abs = Math.abs(n)
  const digits = abs >= 100 ? 0 : abs >= 10 ? 1 : 2
  const text = abs.toFixed(digits)
  if (n > 0) return "+" + text + "%"
  if (n < 0) return "−" + text + "%"
  return "0%"
}

function percentChange(thenValue, nowValue) {
  if (!(thenValue > 0) || !Number.isFinite(nowValue)) return null
  return ((nowValue - thenValue) / thenValue) * 100
}

function fmtZ(n) {
  if (n == null || Number.isNaN(n)) return "—"
  const abs = Math.abs(n)
  const digits = abs >= 10 ? 1 : 2
  const text = abs.toFixed(digits)
  if (n > 0) return "+" + text
  if (n < 0) return "−" + text
  return "0"
}

function fmtZChange(z, pct) {
  if (z == null || Number.isNaN(z)) return "—"
  return `${fmtZ(z)} σ · ${fmtPctChange(pct)}`
}

function paceOf(point) {
  return point.pace?.[state.window] ?? null
}

function pricePaceOf(point) {
  return point.pricePace?.[state.window] ?? null
}

function paceZOf(point) {
  return point.paceZ?.[state.window] ?? null
}

function pricePaceZOf(point) {
  return point.pricePaceZ?.[state.window] ?? null
}

function averageOf(point) {
  return point.avg?.[state.indexWindow] ?? null
}

// Mean of the last `window` prints. Matches movingAverage in lib/fng/model.js.
function movingAverage(values, window) {
  const out = Array(values.length).fill(null)
  let sum = 0
  for (let i = 0; i < values.length; i += 1) {
    sum += values[i]
    if (i >= window) sum -= values[i - window]
    if (i >= window - 1) out[i] = sum / window
  }
  return out
}

// Population z-score. Matches zScores in lib/fng/model.js.
function zScores(values) {
  const out = Array(values.length).fill(null)
  let n = 0
  let sum = 0
  for (const value of values) {
    if (value == null || !Number.isFinite(value)) continue
    n += 1
    sum += value
  }
  if (n < 2) return out
  const mean = sum / n
  let m2 = 0
  for (const value of values) {
    if (value == null || !Number.isFinite(value)) continue
    const delta = value - mean
    m2 += delta * delta
  }
  const sd = Math.sqrt(m2 / n)
  if (!(sd > 0)) return out
  for (let i = 0; i < values.length; i += 1) {
    const value = values[i]
    if (value == null || !Number.isFinite(value)) continue
    out[i] = (value - mean) / sd
  }
  return out
}

// Matches Z_BANDS and zBandIndex in lib/fng/model.js.
const Z_BANDS = [
  { label: "< −2", min: -Infinity, max: -2 },
  { label: "−2–−1.5", min: -2, max: -1.5 },
  { label: "−1.5–−1", min: -1.5, max: -1 },
  { label: "−1–−0.5", min: -1, max: -0.5 },
  { label: "−0.5–0", min: -0.5, max: 0 },
  { label: "0–0.5", min: 0, max: 0.5 },
  { label: "0.5–1", min: 0.5, max: 1 },
  { label: "1–1.5", min: 1, max: 1.5 },
  { label: "1.5–2", min: 1.5, max: 2 },
  { label: "≥ 2", min: 2, max: Infinity },
]

function zBandIndex(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return -1
  for (let index = 0; index < Z_BANDS.length; index += 1) {
    const band = Z_BANDS[index]
    const belowMax = index === Z_BANDS.length - 1 ? value <= band.max : value < band.max
    if (value >= band.min && belowMax) return index
  }
  return -1
}

function withZ(points) {
  const velocityZ = zScores(points.map((point) => point.velocity))
  const paceZ = Object.fromEntries(WINDOWS.map((window) => [window, zScores(points.map((point) => point.pace?.[window] ?? null))]))
  const pricePaceZ = Object.fromEntries(WINDOWS.map((window) => [window, zScores(points.map((point) => point.pricePace?.[window] ?? null))]))
  return points.map((point, index) => ({
    ...point,
    velocityZ: velocityZ[index],
    paceZ: Object.fromEntries(WINDOWS.map((window) => [window, paceZ[window][index]])),
    pricePaceZ: Object.fromEntries(WINDOWS.map((window) => [window, pricePaceZ[window][index]])),
  }))
}

function rowsFrom(data) {
  const windows = data.windows || WINDOWS
  const averages = Object.fromEntries(windows.map((window) => [window, movingAverage(data.value, window)]))
  return withZ(data.t.map((date, i) => ({
    date,
    value: data.value[i],
    velocity: data.velocity[i],
    pace: Object.fromEntries(windows.map((window) => [window, data.pace[window][i]])),
    avg: Object.fromEntries(windows.map((window) => [window, averages[window][i]])),
    price: data.price[i],
    pricePace: Object.fromEntries(windows.map((window) => [window, data.pricePace?.[window]?.[i] ?? null])),
  })))
}

function fmtAvg(n) {
  if (n == null || Number.isNaN(n)) return "—"
  return n.toFixed(1)
}

async function getJSON(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(response.status + " " + url)
  return response.json()
}

function el(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text != null) node.textContent = text
  return node
}

function fullestBand() {
  return state.data.bands.reduce((best, band) => (band.days > best.days ? band : best))
}

function renderLead() {
  const band = fullestBand()
  const from = fmtDay(state.data.from, true)
  $("lead").textContent = `Since ${from}, the index has spent ${band.days.toLocaleString("en-US")} days between ${band.label} — more time than in any other band.`
}

function bandSentence(band) {
  const latest = state.data.latest
  const here = latest.value >= band.min && latest.value <= band.max
  const share = fmtPct(band.share)
  const stayed = `${band.days.toLocaleString("en-US")} days, ${share} of the history`
  return here
    ? `The latest reading, ${latest.value}, is in ${band.label}. The index has stayed there for ${stayed}.`
    : `${band.label} accounts for ${stayed}.`
}

function renderToday() {
  const latest = state.data.latest
  const band = state.data.bands[latest.band]
  const node = $("today-range")
  node.replaceChildren()
  node.append(el("span", "today-kicker", "Today"))
  node.append(el("b", null, String(latest.value)))
  node.append(el("span", "today-where", `falls in ${band.label} · ${latest.classification}`))
}

function renderHist({ rootId, legendId, bars, shownFlags, today, selected, onSelect, onToggle }) {
  const root = $(rootId)
  root.replaceChildren()
  const visibleDays = bars.filter((_, index) => shownFlags[index]).map((bar) => bar.days)
  const max = Math.max(...visibleDays, 1)
  bars.forEach((bar, index) => {
    const button = document.createElement("button")
    button.type = "button"
    button.className = "band"
    if (!shownFlags[index]) button.classList.add("is-off")
    button.dataset.band = String(index)
    if (index === today) button.dataset.today = "true"
    button.setAttribute("role", "listitem")
    button.style.setProperty("--p", shownFlags[index] ? String(bar.days / max) : "0")
    const stats = el("span", "bar-stats")
    if (index === today) stats.append(el("span", "today-tag", "Today"))
    stats.append(el("span", "count num", bar.days ? bar.days.toLocaleString("en-US") : "0"))
    stats.append(el("span", "bar-share", fmtPct(bar.share)))
    button.append(stats)
    const meter = el("span", "meter")
    meter.append(document.createElement("i"))
    button.append(meter)
    button.append(el("span", "band-label", bar.axis || bar.label))
    button.addEventListener("click", () => onSelect(index))
    button.addEventListener("mouseenter", () => onSelect(index))
    button.addEventListener("focus", () => onSelect(index))
    root.append(button)
  })
  const legend = $(legendId)
  legend.replaceChildren()
  bars.forEach((bar, index) => {
    const toggle = document.createElement("button")
    toggle.type = "button"
    toggle.dataset.band = String(index)
    toggle.setAttribute("aria-pressed", String(shownFlags[index]))
    toggle.setAttribute("aria-label", `${shownFlags[index] ? "Hide" : "Show"} ${bar.label}`)
    const swatch = el("i", "swatch")
    swatch.style.background = BAND_COLORS[index]
    toggle.append(swatch, document.createTextNode(bar.label))
    toggle.addEventListener("click", () => onToggle(index))
    legend.append(toggle)
  })
  onSelect(selected)
}

function renderBands() {
  const today = state.data.latest.band
  renderHist({
    rootId: "hist",
    legendId: "band-legend",
    bars: state.data.bands,
    shownFlags: shown.bands,
    today,
    selected: state.band ?? today,
    onSelect: selectBand,
    onToggle: (index) => {
      shown.bands[index] = !shown.bands[index]
      renderBands()
    },
  })
}

function occupancyFrom(values) {
  const days = Array(Z_BANDS.length).fill(0)
  let defined = 0
  for (const value of values) {
    const index = zBandIndex(value ?? null)
    if (index < 0) continue
    days[index] += 1
    defined += 1
  }
  return Z_BANDS.map((band, index) => ({
    label: band.label,
    axis: band.label.includes("–") ? band.label.replace("–", "–\n") : band.label,
    days: days[index],
    share: defined ? days[index] / defined : 0,
  }))
}

function zBars(window) {
  return occupancyFrom(state.points.map((point) => point.paceZ?.[window] ?? null))
}

function priceZPoints() {
  return displayPoints()
}

function priceZBars(window) {
  return occupancyFrom(priceZPoints().map((point) => point.pricePaceZ?.[window] ?? null))
}

function zTodayIndex() {
  return zBandIndex(state.points.at(-1)?.paceZ?.[state.zWindow] ?? null)
}

function fullestIndex(bars) {
  let best = 0
  for (let index = 1; index < bars.length; index += 1) {
    if (bars[index].days > bars[best].days) best = index
  }
  return best
}

function zSentence(bar, index) {
  const z = state.points.at(-1)?.paceZ?.[state.zWindow] ?? null
  const stayed = `${bar.days.toLocaleString("en-US")} days, ${fmtPct(bar.share)} of the scored days`
  return index === zBandIndex(z)
    ? `The latest ${state.zWindow}-day index z-score, ${fmtZ(z)}, is in ${bar.label}. The change has landed there for ${stayed}.`
    : `${bar.label} accounts for ${stayed}.`
}

function renderZToday() {
  const z = state.points.at(-1)?.paceZ?.[state.zWindow] ?? null
  const index = zBandIndex(z)
  const node = $("z-today")
  node.replaceChildren()
  node.append(el("span", "today-kicker", "Today"))
  if (index < 0) {
    node.append(el("b", null, "—"))
    node.append(el("span", "today-where", `no ${state.zWindow}-day index z-score yet`))
    return
  }
  node.append(el("b", null, fmtZ(z)))
  node.append(el("span", "today-where", `falls in ${state.zBars[index].label} · ${state.zWindow}-day index`))
}

function renderZBands() {
  const bars = zBars(state.zWindow)
  state.zBars = bars
  const today = zTodayIndex()
  $("zband-note").textContent = `Days the ${state.zWindow}-day index change stayed in each z-score range. The share is of days that have a score.`
  renderHist({
    rootId: "z-hist",
    legendId: "z-legend",
    bars,
    shownFlags: shown.zBands,
    today,
    selected: state.zBand ?? (today >= 0 ? today : fullestIndex(bars)),
    onSelect: selectZ,
    onToggle: (index) => {
      shown.zBands[index] = !shown.zBands[index]
      renderZBands()
    },
  })
  renderZToday()
}

function selectZ(index) {
  state.zBand = index
  for (const button of $("z-hist").querySelectorAll(".band")) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.band) === index))
  }
  $("z-detail").textContent = zSentence(state.zBars[index], index)
}

function priceZValue() {
  return priceZPoints().at(-1)?.pricePaceZ?.[state.pxWindow] ?? null
}

function priceUsesLive() {
  return state.points.at(-1)?.price == null && state.live?.price > 0
}

function priceZSentence(bar, index) {
  const z = priceZValue()
  const stayed = `${bar.days.toLocaleString("en-US")} days, ${fmtPct(bar.share)} of the scored days`
  if (index !== zBandIndex(z)) return `${bar.label} accounts for ${stayed}.`
  const live = priceUsesLive() ? " Today’s close is not in yet, so this score uses the live spot." : ""
  return `The latest ${state.pxWindow}-day Bitcoin z-score, ${fmtZ(z)}, is in ${bar.label}. The change has landed there for ${stayed}.${live}`
}

function renderPriceZToday() {
  const z = priceZValue()
  const index = zBandIndex(z)
  const node = $("px-today")
  node.replaceChildren()
  node.append(el("span", "today-kicker", "Today"))
  if (index < 0) {
    node.append(el("b", null, "—"))
    node.append(el("span", "today-where", `no ${state.pxWindow}-day Bitcoin z-score yet`))
    return
  }
  const live = priceUsesLive() ? " · live spot" : ""
  node.append(el("b", null, fmtZ(z)))
  node.append(el("span", "today-where", `falls in ${state.pxBars[index].label} · ${state.pxWindow}-day Bitcoin${live}`))
}

function renderPriceZBands() {
  const bars = priceZBars(state.pxWindow)
  state.pxBars = bars
  const today = zBandIndex(priceZValue())
  $("pxband-note").textContent = `Days the ${state.pxWindow}-day Bitcoin price change stayed in each z-score range. The share is of days that have a score.`
  renderHist({
    rootId: "px-hist",
    legendId: "px-legend",
    bars,
    shownFlags: shown.pxBands,
    today,
    selected: state.pxBand ?? (today >= 0 ? today : fullestIndex(bars)),
    onSelect: selectPriceZ,
    onToggle: (index) => {
      shown.pxBands[index] = !shown.pxBands[index]
      renderPriceZBands()
    },
  })
  renderPriceZToday()
}

function selectPriceZ(index) {
  state.pxBand = index
  for (const button of $("px-hist").querySelectorAll(".band")) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.band) === index))
  }
  $("px-detail").textContent = priceZSentence(state.pxBars[index], index)
}

function selectBand(index) {
  state.band = index
  for (const button of $("hist").querySelectorAll(".band")) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.band) === index))
  }
  $("hist-detail").textContent = bandSentence(state.data.bands[index])
}

function renderHeader() {
  const latest = state.data.latest
  const live = state.live
  $("index").textContent = String(latest.value)
  $("index").dataset.zone = latest.value <= 46 ? "fear" : latest.value >= 55 ? "greed" : "neutral"
  const band = state.data.bands[latest.band]
  $("index-meta").textContent = `${latest.classification} · ${band.label} · ${fmtDay(latest.date, true)}`
  const pace = latest.pace?.[state.window]
  const paceZ = state.points.at(-1)?.paceZ?.[state.window]
  $("velocity").textContent = fmtZ(paceZ)
  $("velocity").dataset.sign = paceZ > 0 ? "up" : paceZ < 0 ? "down" : "flat"
  $("velocity-meta").textContent = `z-score · ${state.window}-day index · ${fmtPctChange(pace)}`
  const price = latest.price ?? live?.price
  $("then-label").textContent = latest.price ? "On that day" : "Bitcoin"
  $("then-price").textContent = fmtPx(price)
  $("then-meta").textContent = latest.price
    ? `Close on ${fmtDay(latest.date)}`
    : price
      ? "Live spot · today's close is not in yet"
      : "No close for that print"
  if (live) {
    $("spot").textContent = fmtPx(live.price)
    const when = new Date(live.spotAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
    $("spot-meta").textContent = live.spotLive ? `${live.spotSource} · ${when}` : "Last daily close"
    $("spot-pulse").classList.toggle("off", !live.spotLive)
  }
  $("asof").textContent = `${fmtDay(state.data.from, true)} – ${fmtDay(state.data.to, true)}`
  document.title = `Fear & Greed ${latest.value} · BTC ${live ? fmtPx(live.price) : fmtPx(price)}`
  $("velocity-note").textContent = `Z-score of the percent change in the index and in Bitcoin, drawn over the daily close. The ${state.window}-day curves use that span.`
  $("velocity-legend").textContent = `${state.window}-day z-score`
  $("price-legend").textContent = `${state.window}-day BTC`
  const latestAvg = state.points.at(-1)?.avg?.[state.indexWindow]
  $("index-note").textContent = `The daily index and its ${state.indexWindow}-day average (${fmtAvg(latestAvg)} now), drawn over the Bitcoin close.`
  $("index-legend").textContent = `${state.indexWindow}-day average`
}

function renderMethod() {
  const data = state.data
  const root = $("method")
  root.replaceChildren()
  root.append(el("code", "formula", "Z-score = (percent change − mean) / standard deviation"))
  const source = el("p")
  source.append("The index is the daily Crypto Fear & Greed reading from ")
  const link = el("a", null, "alternative.me")
  link.href = data.source
  link.target = "_blank"
  link.rel = "noreferrer"
  source.append(link)
  source.append(`, ${fmtDay(data.from, true)} through ${fmtDay(data.to, true)}. Each bar in the first chart counts calendar days whose print fell in that range. The range 0–10 covers the eleven scores from 0 through 10. Each later range covers ten scores.`)
  root.append(source)
  const zbars = el("p")
  zbars.textContent = "The index-change chart and the Bitcoin chart count days by the z-score of that series’ percent change over the chosen window. Each chart has its own window. Ranges run below −2, then every half step from −2 up to 2, then 2 and above. A score of −2 belongs in −2 to −1.5. A score of 2 belongs in 2 and above. The printed share is of the days that have a z-score for that window. The first days of a window have none. Hiding a range leaves that share unchanged. These windows are separate from the index average and from the velocity chart. When today’s Bitcoin close is not in yet, the Bitcoin chart uses the live spot for the latest score."
  root.append(zbars)
  const pace = el("p")
  pace.textContent = "A percent change is (value now − value then) / value then. The velocity chart turns each percent-change series into a z-score, using that series’ own mean and population standard deviation over the full history. The daily line uses the previous index print. Choosing 7, 30, 60, 90, or 120 days uses the percent change across that many prints for the index and for Bitcoin’s close, then scores each series on its own. A positive index z-score means the index rose more than it usually does, toward greed. A negative index z-score means it fell more than usual, toward fear. The index chart draws each daily print and the mean of the chosen window. Bitcoin’s price line is the Coin Metrics daily close, on a log scale. Each chart can show or hide its series, and the scale refits to what remains. Today’s reading is marked inside its band while an index curve is shown. The header price is the live Coinbase or Kraken spot."
  root.append(pace)
}

function displayPoints() {
  const points = state.points.map((point) => ({ ...point, pricePace: { ...point.pricePace } }))
  const live = state.live
  const last = points[points.length - 1]
  if (live && last && last.price == null && live.price > 0) {
    const pricePace = { ...last.pricePace }
    for (const window of WINDOWS) {
      pricePace[window] = percentChange(points[points.length - 1 - window]?.price, live.price)
    }
    points[points.length - 1] = { ...last, price: live.price, livePrice: true, pricePace }
    return withZ(points)
  }
  return points
}

function fit(canvas, plot) {
  const width = plot.clientWidth
  const height = plot.clientHeight
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
  const nextW = Math.round(width * dpr)
  const nextH = Math.round(height * dpr)
  if (canvas.width !== nextW || canvas.height !== nextH) {
    canvas.width = nextW
    canvas.height = nextH
  }
  return { width, height, dpr }
}

function axisLimit(values) {
  const abs = values.filter((value) => value != null).map((value) => Math.abs(value)).sort((a, b) => a - b)
  if (!abs.length) return 1
  const rank = abs[Math.min(abs.length - 1, Math.floor(abs.length * 0.98))]
  return Math.max(0.05, rank * 1.2)
}

function extent(values) {
  let min = Infinity
  let max = -Infinity
  for (const value of values) {
    if (value == null || !Number.isFinite(value)) continue
    min = Math.min(min, value)
    max = Math.max(max, value)
  }
  if (!Number.isFinite(min)) return null
  if (min === max) return [min - 1, max + 1]
  const pad = (max - min) * 0.08
  return [min - pad, max + pad]
}

function niceTicks(min, max) {
  const raw = Math.max((max - min) / 4, 1e-6)
  const pow = 10 ** Math.floor(Math.log10(raw))
  const n = raw / pow
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow
  const ticks = []
  for (let value = Math.ceil(min / step) * step; value <= max + step * 1e-6; value += step) {
    ticks.push(Math.round(value * 1000) / 1000)
  }
  return ticks
}

function emptyChart(ctx, width, height) {
  ctx.fillStyle = ink.label
  ctx.font = "14px IBM Plex Sans, sans-serif"
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.fillText("All series are hidden", width / 2, height / 2)
}

function labelDates(ctx, points, plot, xOf) {
  const t0 = Date.parse(points[0].date + "T00:00:00Z")
  const t1 = Date.parse(points[points.length - 1].date + "T00:00:00Z")
  ctx.fillStyle = ink.label
  ctx.textAlign = "center"
  ctx.textBaseline = "top"
  if ((t1 - t0) / 31557600000 > 6) {
    const startYear = Number(points[0].date.slice(0, 4))
    const endYear = Number(points[points.length - 1].date.slice(0, 4))
    let lastLabelX = -Infinity
    for (let year = startYear; year <= endYear; year += 1) {
      const x = xOf(year === startYear ? points[0].date : `${year}-01-01`)
      if (x < plot.l + 18 || x > plot.r - 18) continue
      if (x - lastLabelX < 48) continue
      ctx.fillText(String(year), x, plot.b + 8)
      lastLabelX = x
    }
    return
  }
  const count = Math.max(2, Math.floor(plot.w / 78))
  for (let i = 0; i <= count; i += 1) {
    const time = new Date(t0 + ((t1 - t0) * i) / count)
    const label = time.toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" })
    ctx.fillText(label, plot.l + (plot.w * i) / count, plot.b + 8)
  }
}

function paint() {
  const canvas = $("chart")
  const host = $("plot")
  if (!canvas?.isConnected || !host?.isConnected) return
  syncPace()
  const show = shown.pace
  const { width, height, dpr } = fit(canvas, host)
  const ctx = canvas.getContext("2d")
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)
  ctx.textAlign = "left"
  ctx.textBaseline = "alphabetic"
  if (width < 20 || height < 20) return
  if (!show.raw && !show.avg && !show.price && !show.pricePct) {
    emptyChart(ctx, width, height)
    view.points = []
    return
  }
  const points = sliceSpan(displayPoints(), paceSpan).filter((point) => {
    if (show.raw && point.velocityZ != null) return true
    if (show.avg && paceZOf(point) != null) return true
    if (show.pricePct && pricePaceZOf(point) != null) return true
    if (show.price && point.price > 0) return true
    return false
  })
  if (points.length < 2) return
  const pctValues = []
  const priced = []
  for (const point of points) {
    if (show.raw && point.velocityZ != null) pctValues.push(point.velocityZ)
    if (show.avg) {
      const pace = paceZOf(point)
      if (pace != null) pctValues.push(pace)
    }
    if (show.pricePct) {
      const pace = pricePaceZOf(point)
      if (pace != null) pctValues.push(pace)
    }
    if (show.price && point.price > 0) priced.push(point.price)
  }
  const drawPct = pctValues.length >= 2
  const drawPrice = show.price && priced.length >= 2
  if (!drawPct && !drawPrice) {
    emptyChart(ctx, width, height)
    view.points = []
    return
  }
  const narrow = width < 560
  const plot = {
    l: drawPrice ? (narrow ? 48 : 64) : 12,
    r: width - (drawPct ? (narrow ? 58 : 72) : 12),
    t: 16,
    b: height - 32,
  }
  plot.w = plot.r - plot.l
  plot.h = plot.b - plot.t
  const t0 = Date.parse(points[0].date + "T00:00:00Z")
  const t1 = Date.parse(points[points.length - 1].date + "T00:00:00Z")
  const xOf = (date) => {
    const t = Date.parse(date + "T00:00:00Z")
    return plot.l + ((t - t0) / (t1 - t0 || 1)) * plot.w
  }
  const priceMin = drawPrice ? Math.min(...priced) : 1
  const priceMax = drawPrice ? Math.max(...priced) : 1
  const logMin = Math.log(priceMin) - 0.08
  const logMax = Math.log(priceMax) + 0.08
  const yPrice = (price) => plot.b - ((Math.log(price) - logMin) / (logMax - logMin || 1)) * plot.h
  const limit = drawPct ? axisLimit(pctValues) : 1
  const yPace = (value) => {
    const clamped = Math.max(-limit, Math.min(limit, value))
    return plot.b - ((clamped + limit) / (2 * limit)) * plot.h
  }
  view.plot = plot
  view.points = points
  view.xOf = xOf
  view.yPrice = yPrice
  view.yPace = yPace
  view.dpr = dpr
  view.drawPrice = drawPrice
  view.drawPct = drawPct

  ctx.save()
  ctx.beginPath()
  ctx.rect(plot.l, plot.t, plot.w, plot.h)
  ctx.clip()

  ctx.strokeStyle = ink.grid
  ctx.lineWidth = 1
  if (drawPct) {
    for (let tick = -limit; tick <= limit; tick += limit / 2) {
      const y = yPace(tick)
      ctx.beginPath()
      ctx.moveTo(plot.l, y)
      ctx.lineTo(plot.r, y)
      ctx.stroke()
    }
  } else {
    const k0 = Math.ceil(Math.log10(priceMin))
    const k1 = Math.floor(Math.log10(priceMax))
    for (let k = k0; k <= k1; k += 1) {
      const y = yPrice(10 ** k)
      ctx.beginPath()
      ctx.moveTo(plot.l, y)
      ctx.lineTo(plot.r, y)
      ctx.stroke()
    }
  }

  const endYear = Number(points[points.length - 1].date.slice(0, 4))
  const startYear = Number(points[0].date.slice(0, 4))
  ctx.strokeStyle = ink.grid
  for (let year = startYear + 1; year <= endYear; year += 1) {
    const x = xOf(`${year}-01-01`)
    if (x < plot.l || x > plot.r) continue
    ctx.beginPath()
    ctx.moveTo(x, plot.t)
    ctx.lineTo(x, plot.b)
    ctx.stroke()
  }

  const stroke = (read, yOf, color, lineWidth) => {
    ctx.beginPath()
    ctx.lineWidth = lineWidth
    ctx.lineJoin = "round"
    ctx.strokeStyle = color
    let drawing = false
    for (const point of points) {
      const value = read(point)
      if (value == null || !Number.isFinite(value)) {
        drawing = false
        continue
      }
      const x = xOf(point.date)
      const y = yOf(value)
      if (!drawing) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
      drawing = true
    }
    ctx.stroke()
  }
  if (drawPrice) stroke((point) => (point.price > 0 ? point.price : null), yPrice, ink.price, 1.7)
  if (show.raw) stroke((point) => point.velocityZ, yPace, ink.raw, 1)
  if (show.pricePct) stroke(pricePaceZOf, yPace, ink.series, 2.2)
  if (show.avg) stroke(paceZOf, yPace, signGradient(ctx, yPace(0), plot.t, plot.b), 2.4)

  if (drawPct) {
    ctx.setLineDash([3, 3])
    ctx.strokeStyle = ink.zero
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(plot.l, yPace(0))
    ctx.lineTo(plot.r, yPace(0))
    ctx.stroke()
    ctx.setLineDash([])
  }
  ctx.restore()

  ctx.font = "11px IBM Plex Sans, sans-serif"
  ctx.fillStyle = ink.label
  ctx.textBaseline = "middle"
  if (drawPrice) {
    ctx.textAlign = "right"
    const k0 = Math.ceil(Math.log10(priceMin))
    const k1 = Math.floor(Math.log10(priceMax))
    for (let k = k0; k <= k1; k += 1) {
      const value = 10 ** k
      const y = yPrice(value)
      if (y < plot.t + 8 || y > plot.b - 8) continue
      const label = value >= 1e6 ? "$" + value / 1e6 + "M" : value >= 1000 ? "$" + value / 1000 + "k" : "$" + value
      ctx.fillText(label, plot.l - 8, y)
    }
  }
  if (drawPct) {
    ctx.textAlign = "left"
    for (const tick of [-limit, -limit / 2, 0, limit / 2, limit]) {
      ctx.fillText(fmtZ(tick), plot.r + 8, yPace(tick))
    }
  }
  labelDates(ctx, points, plot, xOf)

  if (state.hover != null) paintHover()
}

function paintHover() {
  if (!view.plot || state.hover == null || !view.points[state.hover]) return
  const { plot, points, xOf, yPrice, yPace, dpr, drawPrice, drawPct } = view
  const show = shown.pace
  const ctx = $("chart").getContext("2d")
  const point = points[state.hover]
  const x = xOf(point.date)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.save()
  ctx.beginPath()
  ctx.rect(plot.l, plot.t, plot.w, plot.h)
  ctx.clip()
  ctx.strokeStyle = ink.hover
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(x, plot.t)
  ctx.lineTo(x, plot.b)
  ctx.stroke()
  const dot = (y, color) => {
    if (!Number.isFinite(y)) return
    ctx.beginPath()
    ctx.fillStyle = color
    ctx.arc(x, y, 3.5, 0, Math.PI * 2)
    ctx.fill()
  }
  if (drawPct && show.raw && point.velocityZ != null) dot(yPace(point.velocityZ), ink.raw)
  if (drawPct && show.pricePct && pricePaceZOf(point) != null) dot(yPace(pricePaceZOf(point)), ink.series)
  if (drawPct && show.avg && paceZOf(point) != null) dot(yPace(paceZOf(point)), point && paceZOf(point) < 0 ? ink.down : ink.up)
  if (drawPrice && point.price > 0) dot(yPrice(point.price), ink.price)
  ctx.restore()
}

function nearest(clientX) {
  return nearestIn(clientX, $("plot"), view)
}

function showTip(index, clientX, clientY) {
  const point = view.points[index]
  const tip = $("tip")
  tip.replaceChildren()
  tip.append(el("div", "tip-date", point.livePrice ? `${fmtDay(point.date, true)} · live price` : fmtDay(point.date, true)))
  const rows = []
  if (shown.pace.raw) rows.push(["Daily z-score", fmtZChange(point.velocityZ, point.velocity)])
  if (shown.pace.avg) rows.push([`${state.window}-day z-score`, fmtZChange(paceZOf(point), paceOf(point))])
  if (shown.pace.pricePct) rows.push([`${state.window}-day BTC`, fmtZChange(pricePaceZOf(point), pricePaceOf(point))])
  if (shown.pace.price) rows.push(["BTC price", fmtPx(point.price)])
  for (const [name, value] of rows) {
    const row = el("div", "tip-row")
    row.append(el("span", null, name), el("span", "num", value))
    tip.append(row)
  }
  tip.hidden = false
  const rect = $("plot").getBoundingClientRect()
  const leftRaw = clientX - rect.left + 16
  const tipW = tip.offsetWidth
  const left = leftRaw + tipW > rect.width - 8 ? clientX - rect.left - tipW - 16 : leftRaw
  tip.style.left = Math.max(8, left) + "px"
  tip.style.top = "12px"
  $("chart").setAttribute("aria-valuenow", String(index))
  $("chart").setAttribute("aria-valuetext", `${point.date}, daily ${fmtZ(point.velocityZ)} σ, ${state.window}-day ${fmtZ(paceZOf(point))} σ, BTC ${fmtZ(pricePaceZOf(point))} σ, price ${fmtPx(point.price)}`)
}

function hideTip() {
  state.hover = null
  $("tip").hidden = true
  paint()
}

function onMove(event) {
  const index = nearest(event.clientX)
  if (index < 0) {
    if (state.hover != null) hideTip()
    return
  }
  state.hover = index
  paint()
  showTip(index, event.clientX, event.clientY)
}

function moveHover(step) {
  if (!view.points) return
  const next = Math.max(0, Math.min(view.points.length - 1, (state.hover ?? view.points.length - 1) + step))
  state.hover = next
  paint()
  const rect = $("plot").getBoundingClientRect()
  showTip(next, rect.left + view.xOf(view.points[next].date), rect.top + 40)
}

function fmtTick(n) {
  const rounded = Math.round(n * 10) / 10
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

function paintIndex() {
  const canvas = $("index-chart")
  const host = $("index-plot")
  if (!canvas?.isConnected || !host?.isConnected) return
  syncIndex()
  const show = shown.index
  const { width, height, dpr } = fit(canvas, host)
  const ctx = canvas.getContext("2d")
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)
  ctx.textAlign = "left"
  ctx.textBaseline = "alphabetic"
  if (width < 20 || height < 20) return
  if (!show.raw && !show.avg && !show.price) {
    emptyChart(ctx, width, height)
    indexView.points = []
    return
  }
  const points = sliceSpan(displayPoints(), indexSpan).filter((point) => {
    if (show.raw && point.value != null) return true
    if (show.avg && averageOf(point) != null) return true
    if (show.price && point.price > 0) return true
    return false
  })
  if (points.length < 2) return
  const indexValues = []
  const priced = []
  for (const point of points) {
    if (show.raw && point.value != null) indexValues.push(point.value)
    if (show.avg) {
      const avg = averageOf(point)
      if (avg != null) indexValues.push(avg)
    }
    if (show.price && point.price > 0) priced.push(point.price)
  }
  const drawIndex = indexValues.length >= 2
  const drawPrice = show.price && priced.length >= 2
  if (!drawIndex && !drawPrice) {
    emptyChart(ctx, width, height)
    indexView.points = []
    return
  }
  const narrow = width < 560
  const plot = {
    l: drawPrice ? (narrow ? 48 : 64) : 12,
    r: width - (drawIndex ? (narrow ? 40 : 48) : 12),
    t: 16,
    b: height - 32,
  }
  plot.w = plot.r - plot.l
  plot.h = plot.b - plot.t
  const t0 = Date.parse(points[0].date + "T00:00:00Z")
  const t1 = Date.parse(points[points.length - 1].date + "T00:00:00Z")
  const xOf = (date) => {
    const t = Date.parse(date + "T00:00:00Z")
    return plot.l + ((t - t0) / (t1 - t0 || 1)) * plot.w
  }
  const priceMin = drawPrice ? Math.min(...priced) : 1
  const priceMax = drawPrice ? Math.max(...priced) : 1
  const logMin = Math.log(priceMin) - 0.08
  const logMax = Math.log(priceMax) + 0.08
  const yPrice = (price) => plot.b - ((Math.log(price) - logMin) / (logMax - logMin || 1)) * plot.h
  const domain = drawIndex ? extent(indexValues) : [0, 100]
  const yIndex = (value) => plot.b - ((value - domain[0]) / (domain[1] - domain[0] || 1)) * plot.h
  const indexTicks = drawIndex ? niceTicks(domain[0], domain[1]) : []
  indexView.plot = plot
  indexView.points = points
  indexView.xOf = xOf
  indexView.yPrice = yPrice
  indexView.yIndex = yIndex
  indexView.dpr = dpr
  indexView.drawPrice = drawPrice
  indexView.drawIndex = drawIndex

  ctx.save()
  ctx.beginPath()
  ctx.rect(plot.l, plot.t, plot.w, plot.h)
  ctx.clip()
  ctx.lineWidth = 1
  ctx.strokeStyle = ink.grid
  if (drawIndex) {
    for (const tick of indexTicks) {
      const y = yIndex(tick)
      ctx.beginPath()
      ctx.moveTo(plot.l, y)
      ctx.lineTo(plot.r, y)
      ctx.stroke()
    }
  } else {
    const k0 = Math.ceil(Math.log10(priceMin))
    const k1 = Math.floor(Math.log10(priceMax))
    for (let k = k0; k <= k1; k += 1) {
      const y = yPrice(10 ** k)
      ctx.beginPath()
      ctx.moveTo(plot.l, y)
      ctx.lineTo(plot.r, y)
      ctx.stroke()
    }
  }
  const endYear = Number(points[points.length - 1].date.slice(0, 4))
  const startYear = Number(points[0].date.slice(0, 4))
  ctx.strokeStyle = ink.grid
  for (let year = startYear + 1; year <= endYear; year += 1) {
    const x = xOf(`${year}-01-01`)
    if (x < plot.l || x > plot.r) continue
    ctx.beginPath()
    ctx.moveTo(x, plot.t)
    ctx.lineTo(x, plot.b)
    ctx.stroke()
  }

  const todayBand = state.data.bands[state.data.latest.band]
  if (drawIndex) {
    const bandTop = yIndex(todayBand.max)
    const bandBottom = yIndex(todayBand.min)
    ctx.fillStyle = BAND_COLORS[state.data.latest.band] + "33"
    ctx.fillRect(plot.l, bandTop, plot.w, bandBottom - bandTop)
    ctx.strokeStyle = BAND_COLORS[state.data.latest.band]
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(plot.l, bandTop)
    ctx.lineTo(plot.r, bandTop)
    ctx.moveTo(plot.l, bandBottom)
    ctx.lineTo(plot.r, bandBottom)
    ctx.stroke()
  }

  const stroke = (read, yOf, color, lineWidth) => {
    ctx.beginPath()
    ctx.lineWidth = lineWidth
    ctx.lineJoin = "round"
    ctx.strokeStyle = color
    let drawing = false
    for (const point of points) {
      const value = read(point)
      if (value == null || !Number.isFinite(value)) {
        drawing = false
        continue
      }
      const x = xOf(point.date)
      const y = yOf(value)
      if (!drawing) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
      drawing = true
    }
    ctx.stroke()
  }
  if (drawPrice) stroke((point) => (point.price > 0 ? point.price : null), yPrice, ink.price, 1.7)
  if (show.raw) stroke((point) => point.value, yIndex, ink.raw, 1)
  if (show.avg) stroke(averageOf, yIndex, "#e7d7a1", 2.4)

  const latestPoint = points[points.length - 1]
  ctx.restore()
  if (show.raw && latestPoint.value != null) {
    const markY = yIndex(latestPoint.value)
    const markX = xOf(latestPoint.date)
    const mark = `Today ${latestPoint.value} · ${todayBand.label}`
    ctx.font = "600 12px IBM Plex Sans, sans-serif"
    ctx.textAlign = "right"
    ctx.textBaseline = "middle"
    const markWidth = ctx.measureText(mark).width
    const markRight = Math.min(markX - 12, plot.r - 8)
    const markLeft = Math.max(plot.l + 8, markRight - markWidth)
    ctx.fillStyle = "#1c1b18"
    ctx.fillRect(markLeft - 6, markY - 11, markRight - markLeft + 12, 22)
    ctx.fillStyle = ink.price
    ctx.fillText(mark, markRight, markY)
    ctx.beginPath()
    ctx.fillStyle = BAND_COLORS[state.data.latest.band]
    ctx.arc(markX, markY, 5, 0, Math.PI * 2)
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = ink.card
    ctx.stroke()
  }

  ctx.font = "11px IBM Plex Sans, sans-serif"
  ctx.fillStyle = ink.label
  ctx.textBaseline = "middle"
  if (drawPrice) {
    ctx.textAlign = "right"
    const k0 = Math.ceil(Math.log10(priceMin))
    const k1 = Math.floor(Math.log10(priceMax))
    for (let k = k0; k <= k1; k += 1) {
      const value = 10 ** k
      const y = yPrice(value)
      if (y < plot.t + 8 || y > plot.b - 8) continue
      const label = value >= 1e6 ? "$" + value / 1e6 + "M" : value >= 1000 ? "$" + value / 1000 + "k" : "$" + value
      ctx.fillText(label, plot.l - 8, y)
    }
  }
  if (drawIndex) {
    ctx.textAlign = "left"
    ctx.fillStyle = ink.label
    for (const tick of indexTicks) {
      const y = yIndex(tick)
      if (y < plot.t + 8 || y > plot.b - 8) continue
      ctx.fillText(fmtTick(tick), plot.r + 8, y)
    }
  }
  labelDates(ctx, points, plot, xOf)
  if (state.indexHover != null) paintIndexHover()
}

function paintIndexHover() {
  if (!indexView.plot || state.indexHover == null || !indexView.points[state.indexHover]) return
  const { plot, points, xOf, yPrice, yIndex, dpr, drawPrice, drawIndex } = indexView
  const show = shown.index
  const ctx = $("index-chart").getContext("2d")
  const point = points[state.indexHover]
  const x = xOf(point.date)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.save()
  ctx.beginPath()
  ctx.rect(plot.l, plot.t, plot.w, plot.h)
  ctx.clip()
  ctx.strokeStyle = ink.hover
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(x, plot.t)
  ctx.lineTo(x, plot.b)
  ctx.stroke()
  const dot = (y, color) => {
    if (!Number.isFinite(y)) return
    ctx.beginPath()
    ctx.fillStyle = color
    ctx.arc(x, y, 3.5, 0, Math.PI * 2)
    ctx.fill()
  }
  if (drawIndex && show.raw && point.value != null) dot(yIndex(point.value), ink.raw)
  if (drawIndex && show.avg && averageOf(point) != null) dot(yIndex(averageOf(point)), "#e7d7a1")
  if (drawPrice && point.price > 0) dot(yPrice(point.price), ink.price)
  ctx.restore()
}

function nearestIn(clientX, box, frame) {
  if (!frame.points?.length || !frame.plot) return -1
  const rect = box.getBoundingClientRect()
  const x = clientX - rect.left
  if (x < frame.plot.l || x > frame.plot.r) return -1
  let best = 0
  let bestD = Infinity
  for (let i = 0; i < frame.points.length; i += 1) {
    const d = Math.abs(frame.xOf(frame.points[i].date) - x)
    if (d < bestD) {
      bestD = d
      best = i
    }
  }
  return best
}

function showIndexTip(index, clientX) {
  const point = indexView.points[index]
  const tip = $("index-tip")
  tip.replaceChildren()
  tip.append(el("div", "tip-date", point.livePrice ? `${fmtDay(point.date, true)} · live price` : fmtDay(point.date, true)))
  const rows = []
  if (shown.index.raw) rows.push(["Index", `${point.value} · ${classify(point.value)}`])
  if (shown.index.avg) rows.push([`${state.indexWindow}-day average`, fmtAvg(averageOf(point))])
  if (shown.index.price) rows.push(["BTC price", fmtPx(point.price)])
  for (const [name, value] of rows) {
    const row = el("div", "tip-row")
    row.append(el("span", null, name), el("span", "num", value))
    tip.append(row)
  }
  tip.hidden = false
  const rect = $("index-plot").getBoundingClientRect()
  const leftRaw = clientX - rect.left + 16
  const left = leftRaw + tip.offsetWidth > rect.width - 8 ? clientX - rect.left - tip.offsetWidth - 16 : leftRaw
  tip.style.left = Math.max(8, left) + "px"
  tip.style.top = "12px"
  $("index-chart").setAttribute("aria-valuenow", String(index))
  $("index-chart").setAttribute("aria-valuetext", `${point.date}, index ${point.value}, ${state.indexWindow}-day average ${fmtAvg(averageOf(point))}, price ${fmtPx(point.price)}`)
}

function hideIndexTip() {
  state.indexHover = null
  $("index-tip").hidden = true
  paintIndex()
}

function onIndexMove(event) {
  const index = nearestIn(event.clientX, $("index-plot"), indexView)
  if (index < 0) {
    if (state.indexHover != null) hideIndexTip()
    return
  }
  state.indexHover = index
  paintIndex()
  showIndexTip(index, event.clientX)
}

function moveIndexHover(step) {
  if (!indexView.points) return
  const next = Math.max(0, Math.min(indexView.points.length - 1, (state.indexHover ?? indexView.points.length - 1) + step))
  state.indexHover = next
  paintIndex()
  const rect = $("index-plot").getBoundingClientRect()
  showIndexTip(next, rect.left + indexView.xOf(indexView.points[next].date))
}

function setIndexWindow(window) {
  state.indexWindow = window
  for (const button of document.querySelectorAll("#index-ranges button")) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.window) === window))
  }
  state.indexHover = null
  $("index-tip").hidden = true
  renderHeader()
  paintIndex()
}

function setZWindow(window) {
  state.zWindow = window
  state.zBand = null
  for (const button of document.querySelectorAll("#z-ranges button")) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.window) === window))
  }
  renderZBands()
}

function setPxWindow(window) {
  state.pxWindow = window
  state.pxBand = null
  for (const button of document.querySelectorAll("#px-ranges button")) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.window) === window))
  }
  renderPriceZBands()
}

function setWindow(window) {
  state.window = window
  for (const button of document.querySelectorAll("#ranges button")) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.window) === window))
  }
  state.hover = null
  $("tip").hidden = true
  renderHeader()
  paint()
}

function showApp() {
  $("boot").hidden = true
  $("app").hidden = false
}

async function boot() {
  const id = mountId
  try {
    const [data, live] = await Promise.all([
      getJSON("/api/fng"),
      getJSON("/api/live").catch(() => null),
    ])
    if (id !== mountId) return
    state.data = data
    state.live = live
    state.points = rowsFrom(data)
    showApp()
    renderLead()
    renderToday()
    renderBands()
    renderZBands()
    renderPriceZBands()
    renderHeader()
    renderMethod()
    requestAnimationFrame(() => {
      if (id !== mountId) return
      paint()
      paintIndex()
    })
  } catch (error) {
    if (id !== mountId) return
    $("boot").replaceChildren(document.createTextNode("The Fear & Greed history didn’t load. "))
    const button = el("button", null, "Retry")
    button.type = "button"
    button.addEventListener("click", () => {
      $("boot").textContent = "Loading the Fear & Greed history…"
      boot()
    })
    $("boot").append(button)
    console.error(error)
  }
}

async function pollLive() {
  if (!state.data) return
  const id = mountId
  try {
    const live = await getJSON("/api/live")
    if (id !== mountId) return
    state.live = live
    state.fails = 0
    $("status").textContent = ""
    renderHeader()
    if (state.points.at(-1)?.price == null) {
      renderPriceZBands()
      paint()
      paintIndex()
    }
  } catch {
    if (id !== mountId) return
    state.fails += 1
    if (state.fails > 2) $("status").textContent = "Live price paused. Showing the last close."
  }
}

async function pollSeries() {
  if (!state.data) return
  const id = mountId
  try {
    const data = await getJSON("/api/fng")
    if (id !== mountId) return
    if (data.to !== state.data.to || data.latest.value !== state.data.latest.value) {
      state.data = data
      state.points = rowsFrom(data)
      renderLead()
      renderToday()
      renderBands()
      renderZBands()
      renderPriceZBands()
      renderHeader()
      renderMethod()
      paint()
      paintIndex()
    }
  } catch {
    // The last series stays on screen.
  }
}

function bindLegend(id, group, repaint) {
  const root = $(id)
  const onClick = (event) => {
    const button = event.target.closest("button[data-series]")
    if (!button || !root.contains(button)) return
    const key = button.dataset.series
    shown[group][key] = !shown[group][key]
    button.setAttribute("aria-pressed", String(shown[group][key]))
    repaint()
  }
  root.addEventListener("click", onClick)
  return () => root.removeEventListener("click", onClick)
}

function listen(cleanups, el, type, fn, options) {
  el.addEventListener(type, fn, options)
  cleanups.push(() => el.removeEventListener(type, fn))
}

function readWindow(span) {
  const count = displayPoints().length
  if (count < 2) return null
  const end = Math.min(count, Number.isFinite(span.end) ? span.end : count)
  return { count, start: Math.min(span.start || 0, Math.max(0, end - 2)), end }
}

function writeWindow(span, next, clear) {
  const count = displayPoints().length
  span.start = next.start
  span.end = next.end >= count ? Infinity : next.end
  clear()
}

function frameGeometry(frame, el) {
  if (!frame.plot) return null
  return { plotLeft: frame.plot.l, plotRight: el.clientWidth - frame.plot.r }
}

function zoomSpan(event, span, frame, clear) {
  const all = displayPoints()
  if (all.length < 2) {
    event.preventDefault()
    return
  }
  const end = Math.min(all.length, Number.isFinite(span.end) ? span.end : all.length)
  const next = applyWheelZoom(event, {
    plotLeft: frame.plot?.l ?? 64,
    plotRight: frame.plot ? event.currentTarget.clientWidth - frame.plot.r : 48,
    count: all.length,
    start: Math.min(span.start || 0, Math.max(0, end - 2)),
    end,
  })
  if (!next) return
  span.start = next.start
  span.end = next.end >= all.length ? Infinity : next.end
  clear()
}

export function mountFng() {
  mountId += 1
  const id = mountId
  state.data = null
  state.points = []
  state.live = null
  state.window = 7
  state.indexWindow = 7
  state.zWindow = 7
  state.pxWindow = 7
  state.hover = null
  state.indexHover = null
  state.band = null
  state.zBand = null
  state.zBars = []
  state.pxBand = null
  state.pxBars = []
  state.fails = 0
  shown.index = { raw: true, avg: true, price: true }
  shown.pace = { raw: true, avg: true, price: true, pricePct: true }
  shown.bands = Array(10).fill(true)
  shown.zBands = Array(10).fill(true)
  shown.pxBands = Array(10).fill(true)
  view.points = []
  indexView.points = []
  paceSpan = { start: 0, end: Infinity }
  indexSpan = { start: 0, end: Infinity }

  const cleanups = []
  cleanups.push(bindLegend("index-legend-row", "index", () => {
    state.indexHover = null
    $("index-tip").hidden = true
    paintIndex()
  }))
  cleanups.push(bindLegend("pace-legend", "pace", () => {
    state.hover = null
    $("tip").hidden = true
    paint()
  }))
  for (const button of document.querySelectorAll("#ranges button")) {
    listen(cleanups, button, "click", () => setWindow(Number(button.dataset.window)))
  }
  for (const button of document.querySelectorAll("#index-ranges button")) {
    listen(cleanups, button, "click", () => setIndexWindow(Number(button.dataset.window)))
  }
  for (const button of document.querySelectorAll("#z-ranges button")) {
    listen(cleanups, button, "click", () => setZWindow(Number(button.dataset.window)))
  }
  for (const button of document.querySelectorAll("#px-ranges button")) {
    listen(cleanups, button, "click", () => setPxWindow(Number(button.dataset.window)))
  }
  const plot = $("plot")
  const indexPlot = $("index-plot")
  const chart = $("chart")
  const indexChart = $("index-chart")
  const clearPace = () => {
    state.hover = null
    $("tip").hidden = true
    paint()
  }
  const clearIndex = () => {
    state.indexHover = null
    $("index-tip").hidden = true
    paintIndex()
  }
  listen(cleanups, plot, "wheel", (event) => zoomSpan(event, paceSpan, view, clearPace), { passive: false })
  listen(cleanups, indexPlot, "wheel", (event) => zoomSpan(event, indexSpan, indexView, clearIndex), { passive: false })
  const paceGesture = bindChartGestures(plot, {
    geometry: () => frameGeometry(view, plot),
    readSpan: () => readWindow(paceSpan),
    writeSpan: (next) => writeWindow(paceSpan, next, clearPace),
    reset: () => writeWindow(paceSpan, { start: 0, end: Infinity }, clearPace),
    hover: onMove,
    leave: hideTip,
  })
  syncPace = paceGesture.sync
  cleanups.push(paceGesture)
  const indexGesture = bindChartGestures(indexPlot, {
    geometry: () => frameGeometry(indexView, indexPlot),
    readSpan: () => readWindow(indexSpan),
    writeSpan: (next) => writeWindow(indexSpan, next, clearIndex),
    reset: () => writeWindow(indexSpan, { start: 0, end: Infinity }, clearIndex),
    hover: onIndexMove,
    leave: hideIndexTip,
  })
  syncIndex = indexGesture.sync
  cleanups.push(indexGesture)
  listen(cleanups, chart, "keydown", (event) => {
    if (event.key === "ArrowRight") moveHover(1)
    if (event.key === "ArrowLeft") moveHover(-1)
  })
  listen(cleanups, indexChart, "keydown", (event) => {
    if (event.key === "ArrowRight") moveIndexHover(1)
    if (event.key === "ArrowLeft") moveIndexHover(-1)
  })
  const paceObserver = new ResizeObserver(() => {
    paint()
    paintIndex()
  })
  paceObserver.observe(plot)
  const indexObserver = new ResizeObserver(() => paintIndex())
  indexObserver.observe(indexPlot)
  document.fonts.ready.then(() => {
    if (id !== mountId || !state.points.length) return
    paint()
    paintIndex()
  })
  const liveTimer = setInterval(pollLive, 15000)
  const seriesTimer = setInterval(pollSeries, 10 * 60 * 1000)
  boot()
  return () => {
    mountId += 1
    clearInterval(liveTimer)
    clearInterval(seriesTimer)
    paceObserver.disconnect()
    indexObserver.disconnect()
    syncPace = () => {}
    syncIndex = () => {}
    for (const undo of cleanups) undo()
  }
}
