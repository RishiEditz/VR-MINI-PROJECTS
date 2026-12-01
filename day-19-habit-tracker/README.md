# Day 19: Habit Tracker

Part of **Exploring Mini Projects**, one small browser project a day, built with plain HTML, CSS and JavaScript. No framework, no build step, no API key.

## Run it live

https://rishieditz.github.io/VR-MINI-PROJECTS/day-19-habit-tracker/

Or open `index.html` in any modern browser.

## Files

- `index.html` the page markup
- `style.css` the layout, progress ring, week grid and light and dark themes
- `script.js` the habits, streaks, week navigation and storage

## Features

- Add habits with a name and an emoji, or start from four quick suggestions
- A seven day grid for every habit: tap a day to tick it, tap again to undo
- Current streak, best streak and total ticks for each habit
- A progress ring that fills as you complete the week
- Go back in time with the arrows to see earlier weeks, and jump home with Today
- Future days are locked, so you can only tick what has happened
- Remove a habit with a two step confirm, so a stray tap does no harm
- Everything is remembered between visits
- Dark and light themes
- Responsive from small phones to 4K screens
- Respects reduced motion, works with the keyboard and screen readers

## How it works

1. Each habit stores a list of day numbers (days since 1970), so a tick belongs to a calendar day and never shifts with time zones or daylight saving.
2. The current streak counts backwards from today. If today is not ticked yet, it starts from yesterday, so your streak is not lost before the day ends.
3. The best streak sorts the unique ticked days and finds the longest run of consecutive numbers.
4. The ring is a single SVG circle with `pathLength="100"`, so the percentage maps straight to `stroke-dashoffset`.
5. The progress counts only days that have already happened, so the percentage is always fair.
6. Data is saved in `localStorage` after every change. Corrupt or blocked storage falls back to an empty list instead of breaking the page.

## Notes

Habit names are inserted with `textContent`, never as HTML, so anything you type stays plain text.
