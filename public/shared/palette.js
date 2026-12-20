export const ink = {
  up: '#75d6a6',
  down: '#fa9c91',
  zero: '#aba391',
  grid: '#373630',
  label: '#bdb8ad',
  price: '#f3f0e8',
  series: '#8ccce9',
  raw: '#baa47a',
  card: '#141411',
  hover: 'rgba(243, 240, 232, 0.35)',
}

export function signColor(value) {
  if (value < 0) return ink.down
  if (value > 0) return ink.up
  return ink.zero
}

// Hard stop at the zero line: green above it, red below it.
export function signGradient(ctx, yZero, top, bottom) {
  const gradient = ctx.createLinearGradient(0, top, 0, bottom)
  const span = bottom - top || 1
  const cut = Math.min(1, Math.max(0, (yZero - top) / span))
  gradient.addColorStop(0, ink.up)
  gradient.addColorStop(Math.max(0, cut - 0.0001), ink.up)
  gradient.addColorStop(cut, ink.down)
  gradient.addColorStop(1, ink.down)
  return gradient
}
