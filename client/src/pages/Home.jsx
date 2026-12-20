import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { zMeanSd, zOf } from '../../../public/shared/zscore.js'
import { fmtZ } from '../components/format.js'
import { Sentiment, Sparkline } from '../components/Previews.jsx'

function applyLivePoint(points, date, value) {
  if (!Number.isFinite(value)) return points
  const last = points.at(-1)
  if (!last) return [{ date, value }]
  if (last.date >= date) return points.slice(0, -1).concat({ date, value })
  return points.concat({ date, value })
}

function freshSpot(live) {
  return Boolean(live?.spotLive && live.price > 0 && Date.now() - live.spotAt < 90000)
}

export default function Home() {
  const [mvrv, setMvrv] = useState(null)
  const [wma, setWma] = useState(null)
  const [live, setLive] = useState(null)
  const [fng, setFng] = useState(null)
  const [dateError, setDateError] = useState('')

  useEffect(() => {
    document.title = 'Bitcoin dashboards'
    let alive = true
    let sentimentTries = 0
    let sentimentTimer
    async function loadSentiment() {
      try {
        const response = await fetch('/api/fng')
        if (!response.ok) throw new Error(String(response.status))
        const data = await response.json()
        if (!data.bands) throw new Error('warming')
        if (!alive) return
        setFng(data)
      } catch {
        if (alive && sentimentTries++ < 8) sentimentTimer = setTimeout(loadSentiment, 3000)
      }
    }
    async function loadSeries() {
      try {
        const [series, history] = await Promise.all(['/api/series', '/api/200wma'].map(async (url) => {
          const response = await fetch(url)
          if (!response.ok) throw new Error(String(response.status))
          return response.json()
        }))
        if (!alive) return
        setMvrv(series)
        setWma(history)
        setDateError('')
      } catch {
        if (alive) setDateError('Preview refresh unavailable')
      }
    }
    async function loadLive() {
      try {
        const data = await (await fetch('/api/live')).json()
        if (!alive) return
        setLive(data)
      } catch {
        // Keep the last quote on screen.
      }
    }
    loadSeries()
    loadLive()
    loadSentiment()
    const seriesTimer = setInterval(loadSeries, 600000)
    const liveTimer = setInterval(loadLive, 5000)
    const fngTimer = setInterval(() => { loadSentiment().catch(() => {}) }, 15000)
    return () => {
      alive = false
      clearTimeout(sentimentTimer)
      clearInterval(seriesTimer)
      clearInterval(liveTimer)
      clearInterval(fngTimer)
    }
  }, [])

  const fresh = freshSpot(live)
  let dateText = ''
  if (dateError) dateText = dateError
  else if (mvrv && wma) {
    if (fresh) {
      const when = new Date(live.spotAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
      dateText = `Live spot · ${when}`
    } else if (mvrv.dailyAsOf) dateText = `Daily close · ${mvrv.dailyAsOf} UTC`
  }

  let mvrvPoints = null
  let mvrvZ = null
  let gapPoints = null
  let gapZ = null
  let gapCaption = ''
  if (mvrv?.t && wma?.history?.length) {
    const history = wma.history
    const { mean, sd } = zMeanSd(history.map((point) => point.gap))
    let gap = history.at(-1).gap
    gapPoints = history.map((point) => ({ date: point.date, value: zOf(point.gap, mean, sd) }))
    if (fresh) {
      gap = 100 * (live.price / history.at(-1).average - 1)
      gapPoints = applyLivePoint(gapPoints, live.date, zOf(gap, mean, sd))
    }
    gapZ = gapPoints.at(-1).value
    const where = gap === 0 ? 'at the MA' : `${Math.abs(gap).toFixed(2)}% ${gap < 0 ? 'below' : 'above'}`
    gapCaption = `Gap z-score · ${where} · ${history.at(-1).average.toLocaleString('en-US', { style: 'currency', currency: 'USD' })} MA`
    mvrvPoints = applyLivePoint(mvrv.t.map((date, i) => ({ date, value: mvrv.z[i] })), live?.date, live?.z)
    mvrvZ = mvrvPoints.at(-1).value
  }

  return (
    <main className="wrap home">
      <header><span className="badge">₿</span> Bitcoin <span id="date">{dateText}</span></header>
      <h1>Bitcoin dashboards</h1>
      <p>Explore Bitcoin’s valuation against its cost basis, its long-term price trend, and market sentiment.</p>
      <section aria-label="Dashboards">
        <Link to="/mvrv">
          <span className="kicker">On-chain valuation</span>
          <h2>MVRV Z&#8209;Score <span>↗</span></h2>
          <p>Compare market value with realized value and explore previous market lows.</p>
          {mvrvPoints ? (
            <Sparkline id="mvrv" points={mvrvPoints} caption={`Z-score · ${fresh ? 'Live' : 'Full history'}`} options={{ headline: fmtZ(mvrvZ), color: mvrvZ < 0 ? 'var(--down)' : mvrvZ > 0 ? 'var(--up)' : 'var(--gold-2)', label: 'MVRV Z-score' }} />
          ) : <div id="mvrv" />}
        </Link>
        <Link to="/200wma">
          <span className="kicker">Price trend</span>
          <h2>200-week MA <span>↗</span></h2>
          <p>See how unusual the gap is between Bitcoin’s price and its 200-week moving average.</p>
          {gapPoints ? (
            <Sparkline id="average" points={gapPoints} caption={gapCaption} options={{ headline: fmtZ(gapZ), color: gapZ < 0 ? 'var(--down)' : gapZ > 0 ? 'var(--up)' : 'var(--gold-2)', label: '200-week gap z-score' }} />
          ) : <div id="average" />}
        </Link>
        <Link to="/fng">
          <span className="kicker">Sentiment</span>
          <h2>Fear & Greed <span>↗</span></h2>
          <p>See how unusual the index’s 60-day change is against its own history.</p>
          <Sentiment data={fng} />
        </Link>
      </section>
    </main>
  )
}
