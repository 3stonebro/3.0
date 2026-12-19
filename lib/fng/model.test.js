import test from "node:test"
import assert from "node:assert/strict"
import { bandIndex, buildPayload, classify, movingAverage, occupancy, zBandIndex, zOccupancy, zScores } from "./model.js"

test("bands follow 0–10, then groups of ten through 91–100", () => {
  assert.equal(bandIndex(0), 0)
  assert.equal(bandIndex(10), 0)
  assert.equal(bandIndex(11), 1)
  assert.equal(bandIndex(20), 1)
  assert.equal(bandIndex(21), 2)
  assert.equal(bandIndex(90), 8)
  assert.equal(bandIndex(91), 9)
  assert.equal(bandIndex(100), 9)
  assert.equal(bandIndex(-1), -1)
  assert.equal(bandIndex(101), -1)
  const points = [0, 10, 11, 20, 21, 100].map((value) => ({ value }))
  const bands = occupancy(points)
  assert.equal(bands[0].days, 2)
  assert.equal(bands[1].days, 2)
  assert.equal(bands[2].days, 1)
  assert.equal(bands[9].days, 1)
  assert.equal(bands.reduce((sum, band) => sum + band.days, 0), points.length)
  assert.equal(bands[0].label, "0–10")
  assert.equal(bands[9].label, "91–100")
})

test("classifications match the published index zones", () => {
  assert.equal(classify(25), "Extreme Fear")
  assert.equal(classify(26), "Fear")
  assert.equal(classify(46), "Fear")
  assert.equal(classify(47), "Neutral")
  assert.equal(classify(54), "Neutral")
  assert.equal(classify(55), "Greed")
  assert.equal(classify(75), "Greed")
  assert.equal(classify(76), "Extreme Greed")
})

test("velocity is the percent change versus the earlier print", () => {
  const rows = []
  for (let i = 0; i < 9; i += 1) {
    const date = new Date(Date.UTC(2020, 0, 1 + i))
    rows.push({
      value: String(10 + i),
      value_classification: "Extreme Fear",
      timestamp: String(date.getTime() / 1000),
    })
  }
  // Drop Jan 5. The next print still measures 13 → 15, which is +15.3846%.
  rows.splice(4, 1)
  const prices = rows.map((row) => ({
    time: new Date(Number(row.timestamp) * 1000).toISOString(),
    PriceUSD: 1000,
  }))
  const payload = buildPayload(rows, prices)
  assert.equal(payload.from, "2020-01-01")
  assert.equal(payload.t.length, 8)
  assert.equal(payload.velocity[1], 10)
  const gap = payload.t.indexOf("2020-01-06")
  assert.equal(payload.value[gap - 1], 13)
  assert.equal(payload.value[gap], 15)
  assert.equal(payload.velocity[gap], 15.3846)
  assert.equal(payload.velocity7[7], 80)
  assert.equal(payload.pace["7"][7], 80)
  assert.equal(payload.pace["30"][7], null)
  assert.equal(payload.latest.pace["7"], 80)
  assert.equal(payload.price[3], 1000)
  assert.equal(payload.pricePace["7"][7], 0)
  assert.equal(payload.latest.band, bandIndex(payload.latest.value))
})

test("z-score uses the population mean and standard deviation of that series", () => {
  const scores = zScores([null, 1, 2, 3])
  const sd = Math.sqrt(2 / 3)
  assert.equal(scores[0], null)
  assert.ok(Math.abs(scores[1] - (1 - 2) / sd) < 1e-12)
  assert.equal(scores[2], 0)
  assert.ok(Math.abs(scores[3] - (3 - 2) / sd) < 1e-12)
  assert.deepEqual(zScores([5, 5, 5]), [null, null, null])
  assert.deepEqual(zScores([4]), [null])
})

test("index average is the mean of the last N prints", () => {
  assert.deepEqual(movingAverage([1, 2, 3, 4, 5], 3), [null, null, 2, 3, 4])
  assert.equal(movingAverage([10, 20, 30], 7)[2], null)
})

test("longer windows are the percent change versus that many observations", () => {
  const rows = []
  const prices = []
  for (let i = 0; i < 121; i += 1) {
    const date = new Date(Date.UTC(2020, 0, 1 + i))
    rows.push({ value: String(100 + i), timestamp: String(date.getTime() / 1000) })
    prices.push({ time: date.toISOString(), PriceUSD: 200 + i * 2 })
  }
  const payload = buildPayload(rows, prices)
  assert.equal(payload.pace["7"][10], 6.7961)
  assert.equal(payload.pace["30"][30], 30)
  assert.equal(payload.pace["60"][60], 60)
  assert.equal(payload.pace["90"][90], 90)
  assert.equal(payload.pace["120"][120], 120)
  assert.equal(payload.pace["120"][119], null)
  assert.equal(payload.pricePace["7"][7], 7)
  assert.equal(payload.pricePace["30"][30], 30)
  assert.equal(payload.pricePace["30"][29], null)
  assert.equal(payload.latest.pricePace["120"], 120)
  assert.deepEqual(payload.windows, [7, 30, 60, 90, 120])
})

test("index-change z-score bins use open tails and half-steps of 0.5", () => {
  assert.equal(zBandIndex(-2.01), 0)
  assert.equal(zBandIndex(-2), 1)
  assert.equal(zBandIndex(-1.5), 2)
  assert.equal(zBandIndex(-1), 3)
  assert.equal(zBandIndex(-0.5), 4)
  assert.equal(zBandIndex(0), 5)
  assert.equal(zBandIndex(0.5), 6)
  assert.equal(zBandIndex(1), 7)
  assert.equal(zBandIndex(1.5), 8)
  assert.equal(zBandIndex(1.999), 8)
  assert.equal(zBandIndex(2), 9)
  assert.equal(zBandIndex(9), 9)
  assert.equal(zBandIndex(null), -1)
  assert.equal(zBandIndex(Number.NaN), -1)
  const values = [null, -3, -2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2, 4]
  const bars = zOccupancy(values)
  assert.equal(bars.length, 10)
  assert.deepEqual(bars.map((bar) => bar.days), [1, 1, 1, 1, 1, 1, 1, 1, 1, 2])
  assert.equal(bars.reduce((sum, bar) => sum + bar.days, 0), 11)
  assert.equal(bars[0].share, 1 / 11)
  assert.equal(bars[9].share, 2 / 11)
  assert.equal(bars[0].label, "< −2")
  assert.equal(bars[1].label, "−2–−1.5")
  assert.equal(bars[9].label, "≥ 2")
  assert.equal(zOccupancy([null, null]).reduce((sum, bar) => sum + bar.days, 0), 0)
})
