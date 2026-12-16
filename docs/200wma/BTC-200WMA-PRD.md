# Bitcoin 200-week moving average

**High-level conceptual design · Updated December 13, 2026 · [Open dashboard](http://localhost:8787/200wma/)**

[Implementation details](BTC-200WMA-Implementation.md) · [Documentation index](../README.md)

## Goal

Help a researcher see how far Bitcoin trades above or below its 200-week simple moving average, identify the deepest historical discounts and apply a past percentage gap to the latest average.

## Homepage and navigation

The [homepage](http://localhost:8787/) shows the latest completed daily percentage gap and the corresponding moving average in USD. Preview the **full percentage-gap history from May 11, 2014**. Use a logarithmic price ratio axis labeled in percentages, with green above zero and red below. Circle the deepest discount across the full series and label its percentage to two decimals. Include the low date in the accessible description.

Display the UTC close date. The card opens the dashboard. Provide Home and [MVRV Z-Score](../mvrv/BTC-MVRV-PRD.md) links in the dashboard navigation.

## Dashboard experience

Use the same responsive layout as the MVRV dashboard. Place the current percentage gap beside the title. No account is required.

| Section | Required behavior |
| --- | --- |
| Market snapshot | Show BTC market price, 200-week MA and percentage above or below the average. Include quote source and time, change since close, week-ending date, price ratio and signed USD difference. Use green above, red below and explicit wording at parity. |
| Price scenario | Open with the deepest eligible yearly discount. Show implied price and signed dollar and percentage changes from the displayed quote. Keep the historical date, actual BTC price and historical MA visible. |
| Controls | Provide numeric percentage entry, a slider starting at ±60% that expands for larger comparisons, **At average** for zero and **Reset to current gap**. Editing a scenario leaves the snapshot unchanged. |
| Yearly lows | Show year, low date, historical MA, BTC price and percentage versus MA. Selecting a year updates the scenario and both chart markers. |
| History | Stack the price and percentage charts. Default to All and offer 1Y and 4Y. Synchronize dates, pointer, touch and keyboard inspection across both charts. |
| Downloads and method | Offer daily data downloads. Explain the source, weekly sampling, percentage formula, date coverage and limitations. |

On desktop, place the scenario result beside its controls. On phones, place the two price cards together, the comparison beneath them and the calculator controls below the result. Keep the yearly table readable without horizontal page scrolling.

## What a yearly low means

A yearly low is the greatest percentage discount to the average during that calendar year. Include previous full years only when BTC closed below its average at least once. Always include the latest year to date, even when the price stayed above the average. The first eligible full year is 2015.

The homepage marks the lowest gap across the entire history. On the dashboard, circle the chosen date on both charts and show the actual BTC price above and the percentage gap below. When the date is outside the zoomed range, mark the lowest visible gap while preserving the calculator selection. Keep comparisons focused on yearly lows and omit cycle bars.

## Success criteria

- A visitor can tell whether BTC is above or below its average and by how much, without relying on color.
- The visitor can select a historical discount and distinguish the price on that date from the hypothetical price at today’s average.
- The current quote can change during the week while the completed weekly average stays fixed. Zero returns the average and reset returns the current quote.
- Explain that a scenario cannot predict future prices or weekly closes.
