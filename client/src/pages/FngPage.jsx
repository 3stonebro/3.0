import Dashboard from '../components/Dashboard.jsx'
import { LiveSpot, PageHeader } from '../components/PageHeader.jsx'
import { Comparison, Metric } from '../components/Comparison.jsx'
import BandChart from '../components/BandChart.jsx'
import { ChartCard, Plot, Tip } from '../components/ChartCard.jsx'
import { Legend, LegendButton } from '../components/Legend.jsx'
import { WindowButtons } from '../components/RangeButtons.jsx'
import { Method, Status } from '../components/Method.jsx'
import { useChart } from '../components/useChart.js'
import { mountFng } from '../../../public/fng/app.js'

export default function FngPage() {
  useChart('Bitcoin Fear & Greed', mountFng)
  return (
    <Dashboard pageClass="page-fng" boot="Loading the Fear & Greed history…">
      <PageHeader title="Fear & Greed"><LiveSpot /></PageHeader>
      <Comparison label="Current index, velocity, and price">
        <Metric label="Index" valueId="index" value="—"><small id="index-meta"></small></Metric>
        <Metric label="Velocity" valueId="velocity" value="—"><small id="velocity-meta"></small></Metric>
        <Metric label="On that day" labelId="then-label" valueId="then-price" value="—"><small id="then-meta"></small></Metric>
      </Comparison>
      <p className="lead" id="lead"></p>
      <BandChart
        title="Time in each band"
        note="Days the index stayed in each range, from the first print through the latest."
        todayId="today-range"
        listId="hist"
        listLabel="Days spent in each Fear and Greed band"
        detailId="hist-detail"
        legendId="band-legend"
        legendLabel="Show or hide bands"
      />
      <BandChart
        title="Index change z-score"
        note="Days the index’s percent-change z-score stayed in each range."
        noteId="zband-note"
        controls={<WindowButtons id="z-ranges" label="Days in the index change" noun="index change" />}
        todayId="z-today"
        listId="z-hist"
        listLabel="Days spent in each index change z-score range"
        detailId="z-detail"
        legendId="z-legend"
        legendLabel="Show or hide z-score ranges"
      />
      <BandChart
        title="Bitcoin price change z-score"
        note="Days Bitcoin’s percent-change z-score stayed in each range."
        noteId="pxband-note"
        controls={<WindowButtons id="px-ranges" label="Days in the Bitcoin price change" noun="Bitcoin price change" />}
        todayId="px-today"
        listId="px-hist"
        listLabel="Days spent in each Bitcoin price change z-score range"
        detailId="px-detail"
        legendId="px-legend"
        legendLabel="Show or hide Bitcoin z-score ranges"
      />
      <ChartCard
        title="Index and Bitcoin price"
        note="The daily index and its average, drawn over the Bitcoin close."
        noteId="index-note"
        controls={<WindowButtons id="index-ranges" label="Days in the index average" noun="index average" />}
      >
        <Plot id="index-plot" className="plot tall">
          <canvas id="index-chart" tabIndex={0} role="slider" aria-label="Fear and Greed index and Bitcoin price" aria-valuemin={0}></canvas>
          <Tip id="index-tip" />
        </Plot>
        <Legend id="index-legend-row">
          <LegendButton series="raw" swatch="raw">Index</LegendButton>
          <LegendButton series="avg" color="#e7d7a1"><span id="index-legend">7-day average</span></LegendButton>
          <LegendButton series="price" swatch="market">BTC price</LegendButton>
        </Legend>
      </ChartCard>
      <ChartCard
        title="Velocity and Bitcoin price"
        note="Z-score of the percent change in the index and in Bitcoin, drawn over the daily close."
        noteId="velocity-note"
        controls={<WindowButtons id="ranges" label="Days in the moving average" noun="moving average" />}
      >
        <Plot id="plot" className="plot tall">
          <canvas id="chart" tabIndex={0} role="slider" aria-label="Z-score of Fear and Greed percent change and Bitcoin price" aria-valuemin={0}></canvas>
          <Tip />
        </Plot>
        <Legend id="pace-legend">
          <LegendButton series="raw" swatch="raw">Daily z-score</LegendButton>
          <LegendButton series="avg" swatch="index"><span id="velocity-legend">7-day z-score</span></LegendButton>
          <LegendButton series="pricePct" swatch="btc"><span id="price-legend">7-day BTC</span></LegendButton>
          <LegendButton series="price" swatch="market">BTC price</LegendButton>
          <span className="asof" id="asof"></span>
        </Legend>
      </ChartCard>
      <Method summary="How these charts are built"><div id="method"></div></Method>
      <Status />
    </Dashboard>
  )
}
