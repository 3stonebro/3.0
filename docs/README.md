# Bitcoin dashboards

## Design and implementation

| Dashboard | High-level conceptual design | Low-level implementation details |
| --- | --- | --- |
| MVRV Z-Score | [Product requirements](mvrv/BTC-MVRV-PRD.md) | [Implementation guide](mvrv/BTC-MVRV-Implementation.md) |
| 200-week MA | [Product requirements](200wma/BTC-200WMA-PRD.md) | [Implementation guide](200wma/BTC-200WMA-Implementation.md) |
| Fear & Greed | [Product requirements](greed/BTC-FNG-PRD.md) | [Implementation guide](greed/BTC-FNG-Implementation.md) |

## Running the dashboards

Run `npm start` from the project root with a recent Node.js release (tested on Node 26). That builds the React client with Vite, then starts the Node server. Open the URLs printed by the server. The default port is 8787. Run `npm test` for calculation tests. `npm run server` starts the API when `dist/` is already built.

| Dashboard | Web files | Calculations | Saved results |
| --- | --- | --- | --- |
| [MVRV](http://localhost:8787/mvrv/) | client/src/pages/MvrvPage.jsx, public/mvrv/app.js | lib/mvrv | output/mvrv/series.json |
| [200-week MA](http://localhost:8787/200wma/) | client/src/pages/WmaPage.jsx, public/200wma/app.js | lib/200wma | output/200wma/btc-200wma.csv and .json |
| [Fear & Greed](http://localhost:8787/fng/) | client/src/pages/FngPage.jsx, public/fng/app.js | lib/fng | output/fng/series.json |

The [homepage](http://localhost:8787/) is `client/src/pages/Home.jsx`. Each dashboard has a Home link. React Router serves `/`, `/mvrv`, `/200wma`, and `/fng`. Chart drawing stays in the `public/*/app.js` controllers, which mount when a page opens and stop their timers when it closes. Shared styling, the icon, and the z-score helper stay in `public/shared`. `server.js` serves the Vite build in `dist/` plus the local API.

The shared input cache is data/history.json. At startup and every ten minutes the server requests daily BTC history from [Coin Metrics](https://community.coinmetrics.io/). The server writes results on loading the cache and after successful refreshes. Leave it running for automatic updates. Weekly averages change once a new completed Sunday is available or source history is revised.

The moving average page checks history every ten minutes and spot every 30 seconds. Its JSON contains weekEnd, latest, lows and history. CSV columns are UTC date, daily BTC price in USD, 200-week average in USD and signed percentage gap. Gap values use percentage points. The history endpoint is /api/200wma and CSV is /api/200wma.csv. MVRV uses /api/series. The Fear & Greed page uses /api/fng. Its own cache is data/fng.json, refreshed on the same ten-minute cycle. A failed index fetch keeps the last cache and does not roll back Coin Metrics. Pages use /api/live for Coinbase spot with Kraken fallback.
