export function Legend({ id, label, children }) {
  return (
    <footer className="legend" id={id} aria-label={label}>{children}</footer>
  )
}

export function LegendItem({ swatch, color, children }) {
  const className = swatch ? `swatch ${swatch}` : 'swatch'
  return (
    <span>
      <i className={className} style={color ? { background: color } : undefined}></i>{children}
    </span>
  )
}

export function LegendButton({ id, series, swatch, pressed = true, color, children }) {
  const className = swatch ? `swatch ${swatch}` : 'swatch'
  return (
    <button id={id} type="button" data-series={series} aria-pressed={pressed}>
      <i className={className} style={color ? { background: color } : undefined}></i>{children}
    </button>
  )
}
