import Dashboard from '../components/Dashboard.jsx'
import { PageHeader, Headline } from '../components/PageHeader.jsx'
import { BenchmarkDate, Comparison, Metric, SpotQuote } from '../components/Comparison.jsx'
import Scenario from '../components/Scenario.jsx'
import { ChartCard, Plot, Tip } from '../components/ChartCard.jsx'
import { Legend, LegendButton, LegendItem } from '../components/Legend.jsx'
import { RangeButtons } from '../components/RangeButtons.jsx'
import { Method, Status, YearLows } from '../components/Method.jsx'
import { useChart } from '../components/useChart.js'
import { mountWma } from '../../../public/200wma/app.js'

export default function WmaPage() {
  useChart('Bitcoin 200-week moving average', mountWma)
  return (
    <Dashboard pageClass="page-wma" boot="Loading Bitcoin’s price history…">
      <PageHeader title="200-week MA">
        <Headline label="Current gap" id="now" />
      </PageHeader>
      <Status />
      <Comparison label="Current Bitcoin price versus 200-week MA" numeric>
        <Metric label="BTC market price" valueId="spot"><SpotQuote /></Metric>
        <Metric label="200-week MA" valueId="average"><BenchmarkDate /></Metric>
        <Metric label="Price vs. 200-week MA" valueId="distance"><small id="difference"></small></Metric>
      </Comparison>
      <Scenario
        kickerId="scenario"
        priceId="price"
        subId="change"
        detailId="detail"
        fieldLabel="Target gap"
        field={<><input id="target" type="number" step="any" min="-100" /> %</>}
        slider={<input id="gap" aria-label="Target gap percentage" type="range" min="-60" max="60" step="0.1" />}
        zeroLabel="At average"
        resetLabel="↺ Reset to current gap"
      />
      <YearLows />
      <ChartCard title="Bitcoin price & 200-week MA" note="Daily close · USD · Log scale" controls={<RangeButtons />}>
        <Plot>
          <canvas id="chart" tabIndex={0} role="slider" aria-label="Inspect a daily close with the arrow keys" aria-valuemin={0}></canvas>
          <Tip />
        </Plot>
        <Legend>
          <LegendButton id="btc" color="#f3f0e8"> BTC price</LegendButton>
          <LegendButton id="ma" color="#8ccce9"> 200-week MA</LegendButton>
          <span id="asof" className="asof"></span>
        </Legend>
        <div className="gap-head">
          <strong>Price vs. 200-week MA</strong>
          <span className="gap-z">Gap z-score <b id="gap-z" className="num">—</b></span>
          <span id="readout"></span>
        </div>
        <Plot className="plot gap-plot">
          <canvas id="history-gap" tabIndex={0} role="slider" aria-valuemin={0} aria-label="Daily percentage above or below the moving average, with the gap z-score on the right axis"></canvas>
        </Plot>
        <Legend>
          <LegendItem color="#75d6a6">Above MA</LegendItem>
          <LegendItem color="#fa9c91">Below MA</LegendItem>
          <span id="scale" className="asof">0% = price equals MA</span>
        </Legend>
      </ChartCard>
      <Method summary="Downloads">
        <a href="/api/200wma.csv" download="btc-200wma.csv">Daily CSV</a> · <a href="/api/200wma" download="btc-200wma.json">JSON</a>
      </Method>
      <Method summary="How this number is built">
        <p>Each Monday UTC we can add the previous Sunday’s closing price and drop the oldest of 200 weekly observations. The average stays fixed between completed weeks. The first available average is May 11, 2014.</p>
        <p>The gap is 100 × (BTC price ÷ average − 1). Its z-score is (gap − mean) / standard deviation across every completed daily gap. The live score uses the spot gap and leaves that mean and deviation unchanged. The table includes each full year when BTC closed below the average at least once, plus the current year regardless of its gap. The chart and exports use completed days only. Choose a yearly low to apply its exact gap to the latest average. Select Reset to current gap to reset.</p>
        <p>Implied price = latest average × (1 + target percentage ÷ 100). This is a hypothetical comparison. The slider covers −60% to +60% and expands to fit larger comparisons. Type a value for a wider range.</p>
        <p>Daily USD prices from <a href="https://community.coinmetrics.io/">Coin Metrics Community</a>. Spot quotes from Coinbase or Kraken when available. The last daily close is used if quotes are unavailable.</p>
      </Method>
    </Dashboard>
  )
}
