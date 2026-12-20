export function Comparison({ label, numeric = false, children }) {
  return (
    <section className={numeric ? 'comparison num' : 'comparison'} aria-label={label}>
      {children}
    </section>
  )
}

export function Metric({ label, labelId, valueId, value = '', children }) {
  return (
    <div>
      {labelId ? <span id={labelId}>{label}</span> : label}
      <b id={valueId}>{value}</b>
      {children}
    </div>
  )
}

export function SpotQuote() {
  return (
    <>
      <small><span id="spot-pulse" className="pulse" aria-hidden="true"></span> <span id="spot-meta"></span></small>
      <small id="chg"></small>
    </>
  )
}

export function BenchmarkDate() {
  return <small id="benchmark-date"></small>
}
