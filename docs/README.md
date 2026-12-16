# Bitcoin dashboards

## Design and implementation

| Dashboard | High-level conceptual design | Low-level implementation details |
| --- | --- | --- |
| MVRV Z-Score | [Product requirements](mvrv/BTC-MVRV-PRD.md) | [Implementation guide](mvrv/BTC-MVRV-Implementation.md) |
| 200-week MA | [Product requirements](200wma/BTC-200WMA-PRD.md) | [Implementation guide](200wma/BTC-200WMA-Implementation.md) |

## Running the dashboards

Run `npm start` from the project root with a recent Node.js release (tested on Node 26). Open the URLs printed by the server. The default port is 8787. Run `npm test` for calculation tests.

| Dashboard | Web files | Calculations | Saved results |
| --- | --- | --- | --- |
| [MVRV](http://localhost:8787/mvrv/) | public/mvrv | lib/mvrv | output/mvrv/series.json |
| [200-week MA](http://localhost:8787/200wma/) | public/200wma | lib/200wma | output/200wma/btc-200wma.csv and .json |

The [homepage](http://localhost:8787/) links to both dashboards and the [classic MVRV view](http://localhost:8787/legacy/mvrv/). Each dashboard has a Home link. The classic view served by Node uses the shared history cache. Both dashboards use public/shared for styling and the icon. Serve them through server.js because the browser needs the local API.

The shared input cache is data/history.json. At startup and every ten minutes the server requests daily BTC history from [Coin Metrics](https://community.coinmetrics.io/). The server writes results on loading the cache and after successful refreshes. Leave it running for automatic updates. Weekly averages change once a new completed Sunday is available or source history is revised.

The moving average page checks history every ten minutes and spot every 30 seconds. Its JSON contains weekEnd, latest, lows and history. CSV columns are UTC date, daily BTC price in USD, 200-week average in USD and signed percentage gap. Gap values use percentage points. The history endpoint is /api/200wma and CSV is /api/200wma.csv. MVRV uses /api/series. Both pages use /api/live for Coinbase spot with Kraken fallback.

## Earlier MVRV version

The original Python dashboard is preserved in legacy/mvrv. Run `python3 legacy/mvrv/server.py` from the root for port 8000. It maintains output/mvrv/btc.json independently on an hourly schedule. The design and implementation documents above describe the active Node dashboards.
