// Bitcoin MVRV Z-Score
// Z = (market cap − realized cap) / σ(market cap)
// σ is the expanding population standard deviation of daily market cap
// since the first Coin Metrics observation (2010-07-18).
// Realized cap = market cap / MVRV. Both caps come from the free
// Coin Metrics community API. The live point reprices market cap with
// the spot price and leaves realized cap and σ on the last daily close.

function daysBetween(a, b) {
  return Math.round(
    (Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000
  );
}

function compute(rows) {
  let n = 0;
  let mean = 0;
  let m2 = 0;
  const series = [];
  for (const row of rows) {
    const mc = Number(row.CapMrktCurUSD);
    const mvrv = Number(row.CapMVRVCur);
    const price = Number(row.PriceUSD);
    const supply = Number(row.SplyCur);
    if (!(mc > 0) || !(mvrv > 0) || !(price > 0) || !(supply > 0)) continue;
    const rc = mc / mvrv;
    n += 1;
    const delta = mc - mean;
    mean += delta / n;
    m2 += delta * (mc - mean);
    if (n < 2) continue;
    const std = Math.sqrt(m2 / n);
    if (!(std > 0)) continue;
    series.push({
      t: row.time.slice(0, 10),
      price,
      mc,
      rc,
      mvrv,
      z: (mc - rc) / std,
      supply,
      std,
    });
  }
  return series;
}

// Bear-market lows: multi-week stretches with Z below −0.25.
// The 2020 crash tagged −0.20 for two days and is left out.
function detectCycles(series) {
  const threshold = -0.25;
  const clusters = [];
  let current = null;
  for (const point of series) {
    if (point.z > threshold) continue;
    if (!current || daysBetween(current.end, point.t) > 180) {
      current = { points: [point], start: point.t, end: point.t };
      clusters.push(current);
    } else {
      current.points.push(point);
      current.end = point.t;
    }
  }
  const lastDay = series[series.length - 1].t;
  const cycles = [];
  for (const cluster of clusters) {
    if (cluster.points.length < 10) continue;
    let low = cluster.points[0];
    for (const point of cluster.points) if (point.z < low.z) low = point;
    const completed = daysBetween(cluster.end, lastDay) > 180;
    if (!completed) continue;
    cycles.push({
      date: low.t,
      year: Number(low.t.slice(0, 4)),
      z: low.z,
      price: low.price,
      completed: true,
    });
  }
  return cycles;
}

// Deepest Z since the market was last clearly elevated (Z ≥ 2).
function detectDrawdown(series) {
  let start = 0;
  for (let i = series.length - 1; i >= 0; i -= 1) {
    if (series[i].z >= 2) {
      start = i + 1;
      break;
    }
  }
  let low = series[start];
  for (let i = start + 1; i < series.length; i += 1) {
    if (series[i].z < low.z) low = series[i];
  }
  return { date: low.t, z: low.z, price: low.price };
}

function round(n, digits) {
  const p = 10 ** digits;
  return Math.round(n * p) / p;
}

export { compute, detectCycles, detectDrawdown, round }
