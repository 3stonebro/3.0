export function RangeButtons({ id = 'ranges', ranges = ['1Y', '4Y', 'All'] }) {
  return (
    <div id={id}>
      {ranges.map((name) => (
        <button key={name} type="button" aria-pressed={name === 'All' ? true : undefined}>{name}</button>
      ))}
    </div>
  )
}

const WINDOWS = [7, 30, 60, 90, 120]

export function WindowButtons({ id, label, noun }) {
  return (
    <div id={id} role="group" aria-label={label}>
      <span className="window-caption">Days</span>
      {WINDOWS.map((days) => (
        <button key={days} type="button" data-window={days} aria-pressed={days === 7} aria-label={`${days}-day ${noun}`}>{days}</button>
      ))}
    </div>
  )
}
