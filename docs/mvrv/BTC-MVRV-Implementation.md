# Bitcoin MVRV Z-Score implementation

**Low-level implementation details · Updated December 13, 2026**

[Conceptual design](BTC-MVRV-PRD.md) · [Setup and project structure](../README.md)

## Runtime

Run `npm start` from the repository root. That builds the React client and serves it at `/mvrv/`. The page is `client/src/pages/MvrvPage.jsx`; `mountMvrv` in `public/mvrv/app.js` draws the chart. The server loads the shared daily cache and checks Coin Metrics on startup and every ten minutes. Use `public/shared/styles.css` for common layout, `comparison.js` for snapshot and scenario formatting, and `year-lows.js` for table selection. Keep the calculator and yearly table independent of chart zoom.

## Calculation pipeline

1. In `lib/mvrv/model.js`, `compute(rows)` reads `CapMrktCurUSD`, `CapMVRVCur`, `PriceUSD` and `SplyCur` in date order. Skip rows with nonpositive or missing inputs.
2. Update the running mean and sum of squared deviations using Welford’s algorithm. Use the population denominator n. Emit a score only once there are two observations and positive deviation.
3. In `server.js`, `applySeries` computes the display payload after processing the full history. Filter the displayed arrays from January 1, 2011. Earlier data still contributes to the standard deviation.
4. In `public/mvrv/app.js`, `buildYearlyLows` supplies daily points to `referenceLows` in `public/shared/year-lows.js`. Use 2022 as the initial selection when available. Route table and chart selections through `selectItem`.

## Response contracts

| Source | Fields and usage |
| --- | --- |
| `GET /api/series` | Align `t`, `price`, `mc`, `rc`, `z` and `mvrv` by index. Dates are UTC calendar strings. Capitalizations are whole USD. Scores and ratios retain five decimals. |
| Daily state | `historyFrom` is the calculation start. `dailyAsOf` is the latest completed day. Use `last`, `std`, `realizedCap` and `supply` for the latest snapshot. Ignore cycle metadata in the UI. |
| `GET /api/live` | Use `price`, `prevClose`, `spotSource`, `spotAt`, `spotLive`, `realizedPrice` and `z`. The source may return a cached quote on failure. Treat `spotLive: false` as non-live. |

## Rendering and refresh

`client/src/pages/Home.jsx` reads all returned daily scores every ten minutes and `/api/live` every five seconds. Render the score in green above zero and red below on a linear axis, with a zero baseline and labeled maximum and minimum scores. Use the earliest occurrence for ties. The card headline uses the live `z`, and the line ends on that live point.

`paintBase` plots capitalization and score history. `paintOverlay` draws the target, selection and pointer markers. Use 1Y, 4Y, and All as viewport filters. The mouse wheel zooms that same time window around the pointer. Drag moves it, as does the bar under the chart. Shift-drag or right-drag zooms to the time span inside the box, and double-click restores All. A custom window clears the pressed range. Zooming alone preserves the scenario. `renderAnswer` applies the numeric or slider target. Use the unrounded live score for reset. `poll` checks the daily date and reloads the series on rollover.

## Yearly selection and chart markers

Use the classic reference years 2011, 2015, 2018 and 2022 plus the latest year to date. Find the earliest minimum daily Z-score within each calendar window. Use the five-decimal historical series before rounding to two decimals for display. Mark incomplete windows unavailable. Exclude live quotes from these calculations.

Circle the selected observation and label its year and Z-score. Draw a horizontal guide for the target. Selecting an off-screen year restores All. Changing the time range alone preserves the scenario. The homepage always marks the full-history maximum and minimum independently of dashboard selections. Omit cycle bars and cycle presets.

## Data and calculations

Use Coin Metrics Community daily USD prices, market cap, MVRV ratio and circulating supply. The shared server checks for completed UTC days every ten minutes. Poll the latest quote every five seconds and reload history when the daily date changes. Use Coinbase with Kraken fallback. Use the daily close if no cached quote is available. A cached fallback can differ from the daily close, so verify the fallback label against the returned price. Retain valid history on refresh failure and offer retry when initial loading fails.

| Quantity | Calculation |
| --- | --- |
| Realized cap R | Daily market cap divided by the daily MVRV ratio |
| Realized price | R divided by circulating supply S |
| Current price ratio | Displayed BTC price divided by realized price |
| Percentage gap | 100 × (current price ratio − 1) |
| Market cap deviation σ | Expanding population standard deviation of daily market cap from July 18, 2010 through the observation date |
| MVRV Z-score | (Market cap − R) / σ |
| Implied price at target z | (R + z × σ) / S |

For the live score, use spot price × S as market cap. Hold R, σ and S at the latest complete close. A Z-score of −0.36 is **not** a 36% discount. The scenario is hypothetical. See [Glassnode’s methodology](https://docs.glassnode.com/basic-api/endpoints/market).

The server reads the shared cache at `data/history.json` and writes `output/mvrv/series.json`. The dashboard uses `/api/series` and `/api/live`.

## Acceptance checks

- Confirm that the homepage includes pre-2020 data and the labeled maximum and minimum match the entire displayed series.
- Select 2022 and verify the marked date, historical price and calculated scenario. Change the range without changing the target.
- Zero returns realized price. Reset reproduces the current BTC quote within one cent. Reject non-finite inputs and negative implied prices.
- With R = $1 trillion, σ = $500 billion and S = 20 million BTC, a target of −0.36 yields $41,000 and an 18% discount.
- Test navigation, keyboard-operated presets, touch inspection, stale quotes and responsive layout. Confirm redistribution rights before public launch.
