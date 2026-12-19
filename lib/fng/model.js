// Crypto Fear & Greed index, from the public alternative.me history.
// Bands are the requested intervals: 0–10, then every ten points through 91–100.
// Velocity is the percent change in the index versus an earlier print.

// Each pace is the percent change versus that many observations ago.
export const PACE_WINDOWS = [7, 30, 60, 90, 120]

export const BANDS = [
  [0, 10],
  [11, 20],
  [21, 30],
  [31, 40],
  [41, 50],
  [51, 60],
  [61, 70],
  [71, 80],
  [81, 90],
  [91, 100],
]

export function bandIndex(value) {
  if (!Number.isFinite(value) || value < 0 || value > 100) return -1
  if (value <= 10) return 0
  return Math.min(BANDS.length - 1, Math.floor((value - 1) / 10))
}

export function classify(value) {
  if (value <= 25) return "Extreme Fear"
  if (value <= 46) return "Fear"
  if (value <= 54) return "Neutral"
  if (value <= 75) return "Greed"
  return "Extreme Greed"
}

function round(n, digits) {
  const p = 10 ** digits
  return Math.round(n * p) / p
}

// alternative.me returns newest first. Dates are the UTC day of the unix timestamp.
export function normalize(rows) {
  const byDate = new Map()
  for (const row of rows || []) {
    const value = Number(row.value)
    const sec = Number(row.timestamp)
    if (!Number.isFinite(value) || !Number.isFinite(sec)) continue
    const date = new Date(sec * 1000).toISOString().slice(0, 10)
    byDate.set(date, {
      date,
      value,
      classification: row.value_classification || classify(value),
    })
  }
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1))
}

export function occupancy(points) {
  const days = Array(BANDS.length).fill(0)
  for (const point of points) {
    const index = bandIndex(point.value)
    if (index >= 0) days[index] += 1
  }
  const total = points.length
  return BANDS.map(([min, max], index) => ({
    label: `${min}–${max}`,
    min,
    max,
    days: days[index],
    share: total ? days[index] / total : 0,
  }))
}

function priceMap(priceRows) {
  const map = new Map()
  for (const row of priceRows || []) {
    const date = String(row.time || row.date || "").slice(0, 10)
    const price = Number(row.PriceUSD ?? row.price)
    if (date && price > 0) map.set(date, price)
  }
  return map
}

// Mean of the last `window` index prints. The first window − 1 values stay empty.
export function movingAverage(values, window) {
  const out = Array(values.length).fill(null)
  if (!(window > 0)) return out
  let sum = 0
  for (let i = 0; i < values.length; i += 1) {
    sum += values[i]
    if (i >= window) sum -= values[i - window]
    if (i >= window - 1) out[i] = sum / window
  }
  return out
}

// Population z-score of a series. Nulls stay null. A constant series stays empty.
export function zScores(values) {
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

// Index-change z-score bins. The first holds every score below −2.
// Interior bins are half-open steps of 0.5. The last holds 2 and above.
export const Z_BANDS = [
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

export function zBandIndex(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return -1
  for (let index = 0; index < Z_BANDS.length; index += 1) {
    const band = Z_BANDS[index]
    const belowMax = index === Z_BANDS.length - 1 ? value <= band.max : value < band.max
    if (value >= band.min && belowMax) return index
  }
  return -1
}

// Day counts for one z-score series. Share is of the scores that are defined.
export function zOccupancy(values) {
  const days = Array(Z_BANDS.length).fill(0)
  let defined = 0
  for (const value of values) {
    const index = zBandIndex(value)
    if (index < 0) continue
    days[index] += 1
    defined += 1
  }
  return Z_BANDS.map((band, index) => ({
    label: band.label,
    min: band.min,
    max: band.max,
    days: days[index],
    share: defined ? days[index] / defined : 0,
  }))
}

// Percent change from a positive base. Null when the earlier value cannot be a base.
export function percentChange(thenValue, nowValue) {
  if (!(thenValue > 0) || !Number.isFinite(nowValue)) return null
  return ((nowValue - thenValue) / thenValue) * 100
}

// Pace over `window` observations is the percent change versus that earlier print.
export function paceOver(points, index, window) {
  if (index < window) return null
  return percentChange(points[index - window].value, points[index].value)
}

function pricePace(points, index, window) {
  if (index < window) return null
  return percentChange(points[index - window].price, points[index].price)
}

export function withVelocity(points, prices) {
  const series = points.map((point, index) => {
    const velocity = index > 0 ? percentChange(points[index - 1].value, point.value) : null
    const pace = {}
    for (const window of PACE_WINDOWS) pace[window] = paceOver(points, index, window)
    const price = prices.get(point.date)
    return {
      date: point.date,
      value: point.value,
      classification: point.classification || classify(point.value),
      velocity,
      velocity7: pace[7],
      pace,
      price: price == null ? null : price,
    }
  })
  return series.map((point, index) => {
    const paced = {}
    for (const window of PACE_WINDOWS) paced[window] = pricePace(series, index, window)
    return { ...point, pricePace: paced }
  })
}

export function buildPayload(fngRows, priceRows) {
  const series = withVelocity(normalize(fngRows), priceMap(priceRows))
  if (!series.length) throw new Error("empty fear and greed series")
  const bands = occupancy(series)
  const latest = series[series.length - 1]
  return {
    source: "https://alternative.me/crypto/fear-and-greed-index/",
    from: series[0].date,
    to: latest.date,
    latest: {
      date: latest.date,
      value: latest.value,
      classification: latest.classification,
      band: bandIndex(latest.value),
      velocity: latest.velocity == null ? null : round(latest.velocity, 4),
      velocity7: latest.velocity7 == null ? null : round(latest.velocity7, 4),
      pace: Object.fromEntries(PACE_WINDOWS.map((window) => [
        window,
        latest.pace[window] == null ? null : round(latest.pace[window], 4),
      ])),
      price: latest.price == null ? null : round(latest.price, 2),
      pricePace: Object.fromEntries(PACE_WINDOWS.map((window) => [
        window,
        latest.pricePace[window] == null ? null : round(latest.pricePace[window], 4),
      ])),
    },
    windows: PACE_WINDOWS,
    bands,
    t: series.map((point) => point.date),
    value: series.map((point) => point.value),
    velocity: series.map((point) => (point.velocity == null ? null : round(point.velocity, 4))),
    velocity7: series.map((point) => (point.velocity7 == null ? null : round(point.velocity7, 4))),
    pace: Object.fromEntries(PACE_WINDOWS.map((window) => [
      window,
      series.map((point) => (point.pace[window] == null ? null : round(point.pace[window], 4))),
    ])),
    price: series.map((point) => (point.price == null ? null : round(point.price, 2))),
    pricePace: Object.fromEntries(PACE_WINDOWS.map((window) => [
      window,
      series.map((point) => (point.pricePace[window] == null ? null : round(point.pricePace[window], 4))),
    ])),
  }
}
