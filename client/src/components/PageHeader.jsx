export function PageHeader({ title, children }) {
  return (
    <header className="top">
      <div className="brand">
        <p className="kicker">Bitcoin</p>
        <h1>{title}</h1>
      </div>
      {children}
    </header>
  )
}

export function Headline({ label, id }) {
  return (
    <div className="spotblock">
      <span className="kicker">{label}</span>
      <div className="zv num" id={id}>—</div>
    </div>
  )
}

export function LiveSpot() {
  return (
    <div className="spotblock">
      <div className="spotline">
        <span className="pulse" id="spot-pulse" aria-hidden="true"></span>
        <span className="spot num" id="spot">—</span>
      </div>
      <div className="spotmeta"><span id="spot-meta"></span></div>
    </div>
  )
}
