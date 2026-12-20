import Dashboard from '../components/Dashboard.jsx'
import { PageHeader, Headline } from '../components/PageHeader.jsx'
import { BenchmarkDate, Comparison, Metric, SpotQuote } from '../components/Comparison.jsx'
import Scenario from '../components/Scenario.jsx'
import { ChartCard, Plot, Readout, Tip } from '../components/ChartCard.jsx'
import { Legend, LegendItem } from '../components/Legend.jsx'
import { RangeButtons } from '../components/RangeButtons.jsx'
import { Method, Status, YearLows } from '../components/Method.jsx'
import { useChart } from '../components/useChart.js'
import { mountMvrv } from '../../../public/mvrv/app.js'

export default function MvrvPage() {
  useChart('Bitcoin MVRV Z-Score', mountMvrv)
  return (
    <Dashboard boot="Loading Bitcoin’s on-chain series…">
      <PageHeader title="MVRV Z-Score">
        <Headline label="Current Z-score" id="now-z" />
      </PageHeader>
      <Status />
      <Comparison label="Current Bitcoin price versus Realized price" numeric>
        <Metric label="BTC market price" valueId="spot"><SpotQuote /></Metric>
        <Metric label="Realized price" valueId="average"><BenchmarkDate /></Metric>
        <Metric label="Price vs. realized price" valueId="distance"><small id="difference"></small></Metric>
      </Comparison>
      <Scenario
        kickerId="answer-kicker"
        priceId="answer-px"
        subId="answer-sub"
        detailId="answer-detail"
        fieldLabel="Target Z-score"
        field={<input id="target" type="number" step="any" />}
        slider={<><div className="ticks" id="ticks"></div><input id="z" aria-label="Target Z-score" type="range" step="0.005" /></>}
        zeroLabel="At realized price"
        resetLabel="↺ Reset to current Z-score"
      />
      <YearLows />
      <ChartCard title="Bitcoin MVRV Z-Score" note="Market cap and realized cap · USD · Log scale" controls={<RangeButtons />}>
        <Plot id="plot" role="img" label="Bitcoin market cap, realized cap, and MVRV Z-score since 2011">
          <canvas id="base"></canvas>
          <canvas id="overlay"></canvas>
          <Tip />
        </Plot>
        <Legend>
          <LegendItem swatch="realized">Realized cap</LegendItem>
          <LegendItem swatch="market">Market cap</LegendItem>
          <LegendItem swatch="zscore">Z-score</LegendItem>
          <span className="asof" id="asof"></span>
        </Legend>
        <Readout />
      </ChartCard>
      <Method summary="Downloads"><a href="/api/series" download="btc-mvrv.json">JSON</a></Method>
      <Method summary="How this number is built"><div id="method"></div></Method>
    </Dashboard>
  )
}
