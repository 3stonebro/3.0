// Population z-score. Matches zScores in lib/fng/model.js.
export function zScores(values) {
  const { mean, sd } = zMeanSd(values)
  const out = Array(values.length).fill(null)
  if (!(sd > 0)) return out
  for (let i = 0; i < values.length; i += 1) {
    const value = values[i]
    if (value == null || !Number.isFinite(value)) continue
    out[i] = (value - mean) / sd
  }
  return out
}

export function zMeanSd(values) {
  let n = 0
  let sum = 0
  for (const value of values) {
    if (value == null || !Number.isFinite(value)) continue
    n += 1
    sum += value
  }
  if (n < 2) return { mean: null, sd: null }
  const mean = sum / n
  let m2 = 0
  for (const value of values) {
    if (value == null || !Number.isFinite(value)) continue
    const delta = value - mean
    m2 += delta * delta
  }
  const sd = Math.sqrt(m2 / n)
  return { mean, sd: sd > 0 ? sd : null }
}

export function zOf(value, mean, sd) {
  if (value == null || !Number.isFinite(value) || !(sd > 0)) return null
  return (value - mean) / sd
}
