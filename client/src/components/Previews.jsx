import { zScores } from '../../../public/shared/zscore.js'
import { fmtZ } from './format.js'

const TICKS = [-1, 0, 3, 6, 9, 12]
const PLOT_TOP = 22
const PLOT_HEIGHT = 112

function finitePoints(points) {
  return points.filter((point) => point.value != null && Number.isFinite(point.value))
}

function placeMark(index, value, name, x, yOf) {
  const px = x(index)
  const py = yOf(value)
  const text = `${name} ${fmtZ(value)}`
  const width = text.length * 6.7
  const high = name === 'High'
  let textY = high ? py - 12 : py + 18
  if (high && textY < PLOT_TOP + 8) textY = 14
  if (!high && textY > 152) textY = 152
  let anchor = 'middle'
  let textX = px
  if (textX - width / 2 < 50) {
    anchor = 'start'
    textX = px + 8
  } else if (textX + width / 2 > 362) {
    anchor = 'end'
    textX = px - 8
  }
  return {
    px,
    py,
    textX,
    textY,
    anchor,
    color: value < 0 ? '#fa9c91' : '#75d6a6',
    name,
    value,
  }
}

export function Sparkline({ id, points, caption, options = {} }) {
  const plotted = finitePoints(points)
  const latest = plotted.at(-1)
  const heading = options.headline ?? (latest ? fmtZ(latest.value) : '—')
  const headingColor = options.color ?? 'var(--gold-2)'
  if (plotted.length < 2) {
    return (
      <div id={id}>
        <b style={{ color: headingColor }}>{heading}</b>
        <small>{caption}</small>
      </div>
    )
  }
  const values = plotted.map((point) => point.value)
  let low = Infinity
  let high = -Infinity
  let lowIndex = 0
  let highIndex = 0
  values.forEach((value, i) => {
    if (value < low) { low = value; lowIndex = i }
    if (value > high) { high = value; highIndex = i }
  })
  const top = Math.max(high, TICKS.at(-1))
  const bottom = Math.min(low, TICKS[0])
  const span = top - bottom || 1
  const x = (i) => 46 + (302 * i) / (plotted.length - 1)
  const y = (value) => PLOT_TOP + (PLOT_HEIGHT * (top - value)) / span
  const zero = y(0)
  const line = values.map((value, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)} ${y(value).toFixed(2)}`).join('')
  const lowMark = placeMark(lowIndex, low, 'Low', x, y)
  const highMark = placeMark(highIndex, high, 'High', x, y)
  const label = options.label ?? 'Z-score'
  const marks = highIndex === lowIndex ? [highMark] : [highMark, lowMark]
  return (
    <div id={id}>
      <b style={{ color: headingColor }}>{heading}</b>
      <small>{caption}</small>
      <svg viewBox="0 0 370 185" role="img" aria-label={`${label} from ${plotted[0].date} through ${latest.date}. High of ${fmtZ(high)} on ${plotted[highIndex].date}. Low of ${fmtZ(low)} on ${plotted[lowIndex].date}.`}>
        {TICKS.map((value) => (
          <g key={value}>
            <path d={`M46 ${y(value)} H348`} stroke={value ? '#373630' : '#aba391'} />
            <text x="39" y={y(value) + 4} textAnchor="end">{value < 0 ? `−${Math.abs(value)}` : value}</text>
          </g>
        ))}
        {Array.from({ length: 5 }, (_, j) => {
          const k = Math.round(((plotted.length - 1) * j) / 4)
          return <text key={j} x={x(k)} y="180" textAnchor="middle">{plotted[k].date.slice(0, 4)}</text>
        })}
        <defs>
          <linearGradient id={`${id}-line`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="185">
            <stop offset={zero / 185} stopColor="#75d6a6" />
            <stop offset={zero / 185} stopColor="#fa9c91" />
          </linearGradient>
        </defs>
        <path d={`${line} L348 ${zero} H46 Z`} fill={`url(#${id}-line)`} opacity=".13" />
        <path d={line} stroke={`url(#${id}-line)`} strokeWidth="1.6" strokeLinejoin="round" fill="none" />
        {marks.map((mark) => (
          <g key={mark.name}>
            <circle cx={mark.px} cy={mark.py} r="4" stroke={mark.color} strokeWidth="2" fill="#141411" />
            <text x={mark.textX} y={mark.textY} textAnchor={mark.anchor} fill={mark.color} stroke="#141411" strokeWidth="4" paintOrder="stroke">{mark.name} {fmtZ(mark.value)}</text>
          </g>
        ))}
      </svg>
    </div>
  )
}

export function Sentiment({ data }) {
  const pace = data?.pace?.[60]
  if (!pace || !data.t) return <div id="fng" />
  const scores = zScores(pace)
  const points = data.t.map((date, i) => ({ date, value: scores[i] }))
  const latest = finitePoints(points).at(-1)
  const z = latest?.value
  const tone = z > 0 ? 'var(--up)' : z < 0 ? 'var(--down)' : 'var(--gold-2)'
  const classification = data.latest?.classification
  return (
    <Sparkline
      id="fng"
      points={points}
      caption={`60-day index z-score${classification ? ` · ${classification}` : ''}`}
      options={{ headline: fmtZ(z), color: tone, label: '60-day Fear and Greed index-change z-score' }}
    />
  )
}
