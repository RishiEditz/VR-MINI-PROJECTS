# Day 20: Reaction Time Test

Part of **Exploring Mini Projects**, one small browser project a day, built with plain HTML, CSS and JavaScript. No framework, no build step, no API key.

## Run it live

https://rishieditz.github.io/VR-MINI-PROJECTS/day-20-reaction-time-test/

Or open `index.html` in any modern browser.

## Files

- `index.html` the page markup
- `style.css` the layout, the colour states and the light and dark themes
- `script.js` the game flow, timing, ranks, history and storage

## Features

- Tap the big panel to start. Wait for it to turn from red to green, then tap as fast as you can
- Tap too soon and the round is cancelled with a warning, so you cannot cheat
- Five rounds per run, with a dot for each round showing your time
- Your average for the run, plus a rank from Sleepy to Lightning
- Best time ever, number of runs, and a small chart of your recent averages
- A history list of your last runs, with a Clear button
- Everything is remembered between visits
- Works with touch, mouse and keyboard (Space or Enter)
- Dark and light themes
- Responsive from small phones to 4K screens
- Respects reduced motion and works with screen readers

## How it works

1. After you tap start, a timer waits a random time between 1.2 and 4 seconds, so the green flash cannot be predicted.
2. When it turns green, the time is taken with `performance.now()`, which is far more precise than `Date.now()`.
3. The result is measured on `pointerdown`, not on click, so the browser does not add its click delay.
4. A tap during the waiting stage clears the timer and shows the "Too soon" state.
5. The average of five rounds is rounded to whole milliseconds and mapped to a rank.
6. The last 20 runs are saved in `localStorage`. Corrupt or blocked storage falls back to an empty history instead of breaking the page.
7. The chart is a small SVG polyline drawn from the saved averages, where a lower time sits higher.

## Notes

Times include the delay of your screen and input device, so scores differ between devices. For fair comparisons, always play on the same one.
