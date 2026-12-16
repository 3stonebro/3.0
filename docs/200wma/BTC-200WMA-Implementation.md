# Bitcoin 200-week moving average implementation

**Low-level implementation details · Updated December 13, 2026**

[Conceptual design](BTC-200WMA-PRD.md) · [Setup and project structure](../README.md)

## Runtime

Run `npm start` from the repository root. The Node server serves `public/200wma/index.html` at `/200wma/`. It loads the shared daily cache and checks Coin Metrics on startup and every ten minutes. Use `public/shared/styles.css` for common layout, `comparison.js` for snapshot and scenario formatting, and `year-lows.js` for table selection. Keep the calculator and yearly table independent of chart zoom.

## Calculation pipeline

1. In `lib/200wma/model.js`, `calculate(rows, today)` reads `time` and `PriceUSD` in ascending order. Exclude today and later dates. Require finite positive prices and exactly 86,400,000 milliseconds between successive UTC dates.
2. On each UTC Sunday append the price to a 200-item queue and evict the oldest entry if necessary. Emit the first daily point when the queue fills. Reject history with fewer than 200 completed observations.
3. Update the minimum for a calendar year only when the new gap is strictly smaller. Exclude the partial opening year. Preserve all eligible annual minima in the JSON response.
4. In `public/shared/year-lows.js`, `weeklyLows` filters those minima for display. In `public/200wma/app.js`, `build` initializes the deepest eligible low. `choose` updates selection and `render` recalculates the scenario.

## Response contracts

| Source | Fields and usage |
| --- | --- |
| `GET /api/200wma` | `weekEnd` identifies the latest completed Sunday. `latest` is the last daily point. `history` and `lows` are ordered arrays of daily points. |
| Daily point | `date` is a UTC calendar string. `price` and `average` are USD per BTC. `gap` is a signed number in percentage points. For example, −9.63 means 9.63% below. |
| `GET /api/200wma.csv` | Export `date_utc,btc_usd,sma_200_week_usd,gap_percent` in chronological order. |
| `GET /api/live` | Accept the spot quote only if `spotLive` is true and `spotAt` is less than 90 seconds old. Otherwise use `latest.price`. |

## Rendering and refresh

`public/shared/home.js` reloads the daily series every ten minutes. Plot all gaps from May 11, 2014. Map percentages with `log1p(gap / 100)`, label ticks in percentage points and split the color gradient at zero. Use the latest close for the headline and label the earliest full-history minimum.

The dashboard polls the local quote endpoint every 30 seconds and history every ten minutes. `draw` and `drawGap` share the date index. Match selection by ISO date because the low and history arrays contain distinct objects. `annotateLow` draws the ring and numeric label, adjusting placement at chart edges. The slider starts at ±60% and expands for larger comparisons, with a lower bound of −100%.

## Weekly benchmark and live quotes

Use Coin Metrics Community daily BTC prices in USD from July 18, 2010. Average the most recent **200 consecutive completed Sunday UTC closes**, each weighted equally. Include Sunday only once that UTC day has ended. Hold the average constant through the following Saturday. The first valid average is May 11, 2014. Leave the earlier period empty and reject missing daily observations.

| Quantity | Calculation |
| --- | --- |
| Price ratio | BTC price / 200-week MA |
| Percentage gap | 100 × (price ratio − 1) |
| Dollar difference | BTC price − 200-week MA |
| Implied BTC price | Latest MA × (1 + target percentage / 100) |

Use the latest spot quote for the snapshot and completed daily closes for history, yearly lows, previews and exports. Poll Coinbase or Kraken through `/api/live` every 30 seconds. Fall back to the dated daily close when a fresh quote is unavailable. Check daily history every ten minutes. Warn about stale data, retain the last valid result after a failed refresh and provide retry on initial failure.

## Yearly lows and chart markers

- From 2015 onward, find the earliest minimum unrounded daily gap in each complete calendar year. Include a past year only if its minimum was strictly negative. Always include the latest year to date, even if its minimum is positive.
- Select the deepest eligible low on initial load. Apply the selected gap at full precision to the latest average. Never hard-code a year or price.
- Plot daily BTC price and the weekly MA step line on a logarithmic USD axis. Allow either series to be hidden. Circle the BTC price on the date of the selected gap and label its year and USD value.
- Plot the percentage gap beneath the price chart, using a zero line and separate colors for premiums and discounts. When the maximum exceeds 200%, use a logarithmic price ratio scale labeled in percentages. Circle and label the same date with its year and signed percentage.
- If zoom excludes the selected date, mark the lowest gap in the visible range without changing the calculator. Selecting a year outside the range restores All. Keep the homepage minimum independent of selections. Omit cycle bars and cycle presets.

## Data files and acceptance checks

The server reads `data/history.json` and writes `output/200wma/btc-200wma.csv` and `output/200wma/btc-200wma.json`. Serve them through `/api/200wma.csv` and `/api/200wma`. Preserve the complete daily history regardless of table filters.

- Verify the first two rolling averages against independently sampled Sunday prices. A midweek spot update must leave the average unchanged.
- With the December 2026 reference dataset, include March 12, 2020 at −9.63% and exclude 2018 because its minimum was +0.30%. Verify that March 16, 2020 at −9.06% remains visible in daily history.
- Verify the homepage and initial dashboard markers against the full history. Select 2020 and confirm that the upper chart marks $4,959.31 and the lower chart marks −9.63%.
- Zero returns the latest MA. Reset returns the displayed BTC price. Reject non-finite targets and values below −100%.
- Test both ranges, All, keyboard inspection, touch interaction, navigation and quote fallback at phone and desktop widths. Confirm redistribution rights before public launch.

The calculator holds the latest average fixed. It cannot predict future prices or weekly closes.
