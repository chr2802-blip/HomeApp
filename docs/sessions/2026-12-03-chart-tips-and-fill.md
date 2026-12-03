# 2026-12-03 — baby charts: tap for details, fill the screen, portrait lock

**Asked:** lock the app's rotation (opening a chart full screen and turning the phone went
wrong), press points in a chart to see the time and so on, and make every open chart use
the whole height and width.

**Built:**
- `"orientation": "portrait"` in the manifest. Only an installed Android app obeys it; an
  iPhone home-screen app cannot be locked at all. On its side, the open chart now draws
  upright (`.chart-stage` turns it only while the phone is upright), and that looks right.
- `ChartZoom` listens for presses on anything carrying `data-tip` and shows its text beside
  the title. Every mark on Grafer and on Vækst now carries one.
- `Card` in `baby-charts.tsx` renders its chart through `(big) => …`, so the open view draws
  the chart again with flex heights and taller trend view boxes, instead of the card's
  fixed pixel heights.
- `screenshot.ts --click '<selector>'`, for pressing a mark that has no text of its own.

**What should have been quicker:** screenshotting a pressed chart mark. `--tap` finds
things by their text, and a dot has none, so a new step was needed. It is now in
CLAUDE.md beside `ChartZoom`.

## Later the same day: the chart grows and turns into full screen

**Asked:** when a chart is pressed, it should rotate and grow into full screen.

**Built:** `grow` in `chart-zoom.tsx`. It uses Web Animations to go from the card's box
to wherever `.chart-stage` rests, and it reads that resting transform back from the
stylesheet. Closing plays the same animation backwards before unmounting. New tokens are
`--dur-zoom-in`/`-out`, held to `CHART_ZOOM_*_MS` by `motion.test.ts`.

**First try refused:** the stage grew from the card's box with an uneven scale and its own
content faded in. The user: "it should look like the same chart growing and turning". So
now a clone of the pressed card is lifted (even scale plus `rotate(90deg)`), the card
underneath is hidden, and the open view fades in only over the last 30%.

**What should have been quicker:** catching the first frames. `--slow 0.02` slows the
page's own arrival so much that `--press` never finds a stable button. `--slow 0.1` with
`--wait 100` is the earliest frame that works.
