const usd = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD'})
export function renderComparison(price, benchmark) {
  const ratio = price / benchmark
  const gap = (ratio - 1) * 100
  const direction = gap < 0 ? 'below' : gap > 0 ? 'above' : 'equal'
  const distance = document.getElementById('distance')
  document.getElementById('spot').textContent = usd.format(price)
  document.getElementById('average').textContent = usd.format(benchmark)
  distance.dataset.side = direction
  distance.textContent = gap === 0 ? '0.00% · At parity' : Math.abs(gap).toFixed(2) + '% ' + direction
  document.getElementById('difference').textContent =
    ratio.toFixed(3) + '× · ' + (gap > 0 ? '+' : '') + usd.format(price - benchmark)
  return gap
}

export function renderQuote(quote, close, closeDate, benchmarkDate) {
  const live = quote?.spotLive
  const when = live ? new Date(quote.spotAt).toLocaleTimeString('en-US') : ''
  const change = live ? 100*(quote.price/close-1) : 0
  document.getElementById('spot-meta').textContent = live ? quote.spotSource+' · '+when : 'Close · '+closeDate
  document.getElementById('spot-pulse').classList.toggle('off', !live)
  document.getElementById('chg').textContent = live ? (change>0?'+':'')+change.toFixed(2)+'% vs close' : ''
  document.getElementById('benchmark-date').textContent = 'Through '+benchmarkDate
  return when
}

export function scenarioChange(result, price, live) {
  const change = 100*(result/price-1)
  const sign = result>price ? '+' : ''
  return sign+usd.format(result-price)+' ('+sign+change.toFixed(2)+'%) vs. '+(live?'spot':'latest close')
}
