export function Method({ summary, children }) {
  return (
    <details className="method">
      <summary>{summary}</summary>
      {children}
    </details>
  )
}

export function YearLows() {
  return <section id="year-lows" aria-label="Yearly lows"></section>
}

export function Status() {
  return <p className="status" id="status" role="status"></p>
}
