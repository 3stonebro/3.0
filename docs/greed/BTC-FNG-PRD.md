# Bitcoin Fear & Greed

**High-level conceptual design · Updated December 19, 2026 · [Open dashboard](http://localhost:8787/fng/)**

[Implementation details](BTC-FNG-Implementation.md) · [Documentation index](../README.md)

## Goal

Help a researcher see how long Bitcoin’s Fear & Greed index stays in each band, where today’s reading sits, and how often the index’s and Bitcoin’s percent-change z-scores land in each range.

## Homepage and navigation

The [homepage](http://localhost:8787/) shows the 60-day z-score of the index’s percent change and the history of that score. Circle the highest and lowest scores and label each to two decimals. Refresh that score with the index history. The card opens the dashboard. Provide Home, [MVRV Z-Score](../mvrv/BTC-MVRV-PRD.md) and [200-week MA](../200wma/BTC-200WMA-PRD.md) links in the dashboard navigation.

## Dashboard experience

Use the same responsive layout as the other dashboards. No account is required. Show five charts in this order.

| Section | Required behavior |
| --- | --- |
| Snapshot | Show the latest index, its classification, the band it falls in, the z-score of the selected index percent change, and Bitcoin’s price. Use the live spot when today’s close is not published yet, and say so. |
| Time in each band | Count days in 0–10, 11–20, 21–30, 31–40, 41–50, 51–60, 61–70, 71–80, 81–90 and 91–100. Print the day count and the share above each bar. Bar width follows the screen. Mark today’s band so it stays obvious while another bar is inspected. Each band can be shown or hidden. Bar height scales to the tallest band still shown, and the columns stay in place. The printed share stays the share of the full history. |
| Index change z-score | Count days by the z-score of the index percent change over 7, 30, 60, 90 or 120 days. Bins run below −2, then every half step from −2 up to 2, then 2 and above. Print the day count and the share above each bar. The share is of days that have a z-score for that window, and it stays that share when a bin is hidden. Bar width follows the screen. Mark today’s bin so it stays obvious while another bar is inspected. Each bin can be shown or hidden. Bar height scales to the tallest bin still shown, and the columns stay in place. This window is independent of the Bitcoin z-score window, the index average, and the velocity chart. |
| Bitcoin price change z-score | Count days by the z-score of Bitcoin’s percent change over 7, 30, 60, 90 or 120 days, using the same bins. Print the day count and the share above each bar. The share is of days that have a z-score for that window, and it stays that share when a bin is hidden. Bar width follows the screen. Mark today’s bin so it stays obvious while another bar is inspected. Each bin can be shown or hidden. Bar height scales to the tallest bin still shown, and the columns stay in place. This window is independent of the index-change window. When today’s close is not published yet, use the live spot for the latest score. |
| Index and Bitcoin price | Draw the daily index and Bitcoin’s close together. Let the reader choose a 7, 30, 60, 90 or 120 day average and lay that curve over the daily index. Shade the band that contains today’s value and label the latest point with the value and the band while the daily index is shown. Each curve can be shown or hidden. The index scale and the price scale refit to the curves that remain. The mouse wheel zooms this chart alone. Drag moves it, as does the bar under the chart. Shift-drag or right-drag zooms to the time span inside the box, and double-click restores the full history. |
| Velocity and Bitcoin price | Draw the z-score of the daily percent change in the index. Choosing 7, 30, 60, 90 or 120 days lays the z-score of the index percent change over that many prints on top of the daily line, and draws the z-score of Bitcoin’s percent change over the same span. Each z-score uses the mean and standard deviation of that one series over the full history, so the index and Bitcoin curves share a scale. Draw the windowed index z-score green above zero and red below. Draw Bitcoin’s close on the same chart. Each curve can be shown or hidden, and both scales refit to what remains. The velocity window is independent of the index window. The mouse wheel zooms this chart alone. Drag moves it, as does the bar under the chart. Shift-drag or right-drag zooms to the time span inside the box, and double-click restores the full history. The band and bin charts do not zoom. |
| Method | Explain the source, the band edges, the index average, the z-score of percent change, and that a positive index z-score moves toward greed. |

Percent change is `(value now − value then) / value then`. The z-score is `(percent change − mean) / standard deviation` for that series. The daily line uses the previous print. A chosen window uses the print that many observations earlier. The same window measures Bitcoin’s price. A positive index z-score means the index rose more than it usually does. A negative index z-score means it fell more than it usually does.

The index scale fits the index curves that are visible. Bitcoin’s price uses a log scale when that curve is shown. Hiding every curve that uses an axis drops that axis. Hiding every curve on a chart leaves the plot empty.

## What today’s band means

Today’s band is the range that contains the latest index print. The value 10 belongs in 0–10. The value 11 belongs in 11–20. The value 100 belongs in 91–100. The highlighted band, the label on the latest point, and the marked bar must name that same range.

## What today’s z-score bin means

Today’s bin is the range that contains the latest z-score for the window selected on that chart. The index chart uses the index percent change. The Bitcoin chart uses Bitcoin’s percent change, and the live spot when today’s close is not published yet. A score of −2 belongs in −2 to −1.5. A score of 2 belongs in 2 and above. The banner, the marked bar, and the detail sentence must name that same range. The first days of a window have no z-score and are left out of the day counts.

## Success criteria

- A visitor can see which band today’s reading falls in without reading a tooltip.
- Each band shows its day count and its share of the history.
- Each index-change z-score bin, and each Bitcoin price-change z-score bin, shows its day count and its share of the scored days.
- Today’s z-score stays marked on each of those charts while another bin is inspected.
- Hiding a z-score bin rescales the remaining bars and leaves the printed shares unchanged.
- The index chart shows the daily index, and a chosen average lies on top of it.
- The velocity chart shows the z-score of the daily percent change in the index, the z-score over the chosen window, and the z-score of Bitcoin’s percent change over that same window.
- Hiding or showing a curve rescales that chart to the curves that remain.
- Changing the index average, either z-score window, or the velocity window leaves the other windows unchanged.
- The page remains readable on a phone and on a desktop.
