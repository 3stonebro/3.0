# Bitcoin Fear & Greed implementation

**Low-level implementation details · Updated December 19, 2026**

[Conceptual design](BTC-FNG-PRD.md) · [Setup and project structure](../README.md)

## Runtime

Run `npm start` from the repository root. That builds the React client and serves it at `/fng/`. The page is `client/src/pages/FngPage.jsx`; `mountFng` in `public/fng/app.js` draws the charts. The server loads `data/fng.json` and the shared Coin Metrics cache, then refreshes both on startup and every ten minutes. A failed Fear & Greed fetch keeps the last index cache and does not roll back Coin Metrics. Use `public/shared/styles.css` for common layout and `public/fng/styles.css` for this page.

## Calculation pipeline

1. Fetch `https://api.alternative.me/fng/?limit=0`. Keep every row. Dates are the UTC day of the unix timestamp. Reject a response shorter than 100 rows.
2. In `lib/fng/model.js`, `bandIndex` maps 0–10 to the first band and then each ten scores through 91–100. `occupancy` counts days and share.
3. `percentChange` is `(now − then) / then × 100`, and it is null when `then` is not positive. `paceOver` applies that to the index print N observations earlier. Windows are 7, 30, 60, 90 and 120. The first N observations have no pace. The one-observation pace is `velocity`.
4. `pricePace` uses the same percent change on the joined close, for the same windows.
5. `movingAverage` is the mean of the last N prints. The page computes it in `public/fng/app.js` from the returned `value` array. The same function is tested from `lib/fng/model.js`.
6. `zScores` is the population z-score of one series, `(value − mean) / standard deviation`, ignoring nulls. The page applies it separately to the daily index change, each index window, and each Bitcoin window. A constant series stays empty.
7. `zBandIndex` maps a z-score onto ten bins: below −2, half-open steps of 0.5 from −2 up to 2, and 2 or above. `zOccupancy` counts days and the share of scores that are defined. The page copies both into `public/fng/app.js`. The index chart counts `paceZ` and the Bitcoin chart counts `pricePaceZ`, each for its own window. The first days of a window stay out of the count.
8. Join `PriceUSD` from the Coin Metrics rows on the UTC date. Today’s index can exist before today’s close. The client fills a missing final price from `/api/live`, labels it live, and recomputes that point’s price percent change and the Bitcoin z-scores.

## Response contract

`GET /api/fng` returns `from`, `to`, `latest`, `windows`, `bands`, and parallel arrays `t`, `value`, `velocity`, `velocity7`, `pace`, `price` and `pricePace`. `latest.band` is the band index of the newest print. `pace` and `pricePace` are keyed by window and hold percent changes. The saved copy is `output/fng/series.json`.

## Rendering

`public/fng/app.js` draws five cards in order: time in each band, index-change z-score, Bitcoin price-change z-score, index with Bitcoin price, then velocity with Bitcoin price.

The band chart is a row of buttons. Today’s button keeps `data-today` while hover only changes `aria-pressed` and the detail sentence. The legend under the bars toggles each band. A hidden bar keeps its column and its printed share. Its height drops to zero, and the remaining bars scale to the tallest visible day count. The index-change chart and the Bitcoin chart use the same bar behavior for the ten z-score bins. Each day control defaults to 7 and does not move the other windows. The printed share is of days with a z-score for that window. The Bitcoin chart reads `pricePaceZ` after the live spot fills a missing close.

The index chart scales to the visible index curves, with padding. It fills and outlines the band around today’s value while an index curve is shown, draws the daily index and the selected average when those are shown, and draws the log price when that curve is shown. The latest-point label is drawn when the daily index is shown. Hiding the price drops the left axis. Hiding both index curves drops the right axis.

The velocity chart’s right axis is symmetric around zero and fits the visible z-score curves: the daily index change, the selected index change, and the Bitcoin change over that same window. The left axis is the log price, and it is drawn only while the price curve is shown. Tooltip rows list only the curves that are shown, with the z-score and the percent change it came from. A legend button with `aria-pressed` false keeps the button and hides that curve.

The index, both z-score charts, and the velocity window controls default to 7 days and update only their own chart. The mouse wheel zooms the index chart and the velocity chart independently and leaves the day windows unchanged. Drag moves a chart, as does the bar under it. Shift-drag or right-drag zooms it to the time span inside the box, and double-click restores its full history. The band and bin charts do not zoom. History refreshes every ten minutes. The live quote refreshes every 15 seconds and updates the Bitcoin z-score bars while today’s close is missing.
