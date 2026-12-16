# Bitcoin MVRV Z-Score

**High-level conceptual design · Updated December 13, 2026 · [Open dashboard](http://localhost:8787/mvrv/)**

[Implementation details](BTC-MVRV-Implementation.md) · [Documentation index](../README.md)

## Goal

Help a researcher compare Bitcoin’s market price with its realized price, inspect historical Z-scores and calculate the BTC price implied by a chosen score. Keep the historical price, hypothetical price and current quote distinct.

## Homepage and navigation

The [homepage](http://localhost:8787/) shows the latest completed daily Z-score and its **full displayed history from January 1, 2011**. Plot the daily score in gold against a labeled zero line. Circle the lowest score in the entire displayed series and label it to two decimals. Include the low date in the accessible description.

Display the UTC close date. The card opens the dashboard. Provide Home and [200-week MA](../200wma/BTC-200WMA-PRD.md) links in the dashboard navigation. Keep the classic MVRV view accessible separately from the homepage.

## Dashboard experience

Use the same responsive layout as the 200-week MA dashboard. Place the current Z-score beside the title. No account is required.

| Section | Required behavior |
| --- | --- |
| Market snapshot | Show BTC market price, realized price and percentage above or below realized price. Include quote source and time, change since close, benchmark date, price ratio and signed USD difference. Use green above, red below and explicit wording at parity. |
| Price scenario | Open with the 2022 yearly low when available. Show the implied price and signed dollar and percentage changes from the displayed quote. For a historical selection, show its date, actual BTC price and Z-score. |
| Controls | Provide a numeric target, slider, **At realized price** action for zero and **Reset to current Z-score**. Editing a scenario leaves the market snapshot unchanged. |
| Yearly lows | Show year, low date, Z-score, BTC price and percentage versus realized price. Selecting a row updates the scenario and chart. |
| History | Default to All. Offer 1Y and 4Y. Plot market and realized capitalization on a logarithmic USD axis and Z-score on a linear axis. Use a neutral market line, blue realized line and gold score line. Support pointer and touch inspection. |
| Downloads and method | Offer a daily data download and explain the source, formula, historical window, last complete close and limitations. |

On desktop, place the scenario result beside its controls. On phones, place the two price cards together, the comparison beneath them and the calculator controls below the result. Keep the yearly table readable without horizontal page scrolling.

## What a yearly low means

Use 2011, 2015, 2018 and 2022 as reference years, plus the latest year to date. For each year, show the day with the lowest Z-score, which can differ from the day with the lowest BTC price. Keep incomplete years visible but unavailable for selection.

The homepage marks the lowest score across the full chart. The dashboard circles the selected yearly low, labels its year and score, and shows the target as a horizontal guide. Selecting a year outside the visible range restores All. Zooming alone preserves the scenario. Keep comparisons focused on yearly lows and omit cycle bars.

## Success criteria

- A visitor can distinguish the live quote from the last daily close, the historical price and the implied price.
- A visitor understands that a negative score means BTC trades below realized price. A score of −0.36 does not imply a 36% discount.
- Selecting a year, entering a custom target and resetting are possible on a phone or desktop. Zero returns realized price and reset returns the current quote.
- Explain that a scenario holds today’s cost basis and market cap deviation fixed. It is a hypothetical comparison, not a forecast.
