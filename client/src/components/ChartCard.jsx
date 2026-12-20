export function ChartCard({ title, note, noteId, controls, children }) {
  return (
    <article className="card">
      <header className="card-head">
        <div className="card-title">
          <span className="badge" aria-hidden="true">₿</span>
          <div>
            <h2>{title}</h2>
            <p id={noteId}>{note}</p>
          </div>
        </div>
        {controls}
      </header>
      {children}
    </article>
  )
}

export function Plot({ id, className = 'plot', role, label, children }) {
  return (
    <div className={className} id={id} role={role} aria-label={label}>
      {children}
    </div>
  )
}

export function Tip({ id = 'tip' }) {
  return <div id={id} className="tip" hidden></div>
}

export function Readout() {
  return (
    <div className="readout">
      <div className="readout-z num" id="readout-z">—</div>
      <div className="readout-k" id="readout-k"></div>
    </div>
  )
}
