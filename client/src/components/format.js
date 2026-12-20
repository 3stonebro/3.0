export const fmtZ = (z) => (z == null || Number.isNaN(z) ? '—' : (z < 0 ? '−' : z > 0 ? '+' : '') + Math.abs(z).toFixed(2))
