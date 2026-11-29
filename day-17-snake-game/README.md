# Day 17: Snake Game

Part of **Exploring Mini Projects**, one small browser project a day, built with plain HTML, CSS and JavaScript. No framework, no build step, no API key.

## Run it live

https://rishieditz.github.io/VR-MINI-PROJECTS/day-17-snake-game/

Or open `index.html` in any modern browser.

## Files

- `index.html` the page markup
- `style.css` the layout, board, touch pad and light and dark themes
- `script.js` the game loop, snake rules, drawing, sound and storage

## Features

- Classic snake on a canvas board that stays sharp on any screen
- Two modes: Walls (hit the edge and it is over) and Wrap (go through one side and come out the other)
- Three speeds: chill, normal and fast, and the game speeds up as you level up
- Three board sizes: small, medium and large
- Gold bonus fruit every five fruits, worth five points, with a countdown ring
- Score, length, speed level and a best score for every mode, speed and size
- Swipe on the board, an on-screen pad, or the keyboard
- Pause, restart and a gentle auto-pause when you leave the tab
- Small sound effects made with the Web Audio API, with a mute button
- Dark and light themes, remembered between visits
- Responsive from small phones to 4K screens
- Respects reduced motion

## Controls

- Arrow keys or W A S D: steer
- Space or P: pause and resume
- R: restart
- Touch: swipe on the board, or use the pad

## How it works

1. The board is a grid. The snake is a list of cells with the head first.
2. A timer adds the elapsed time each frame and moves the snake one cell whenever enough time has passed, so the speed does not depend on the screen refresh rate.
3. Each move adds a new head. If the snake did not eat, the last cell is dropped, which is why the snake can safely move into the cell its tail is leaving.
4. Turns are queued, up to two at a time, so quick double turns are not lost and the snake cannot reverse into itself.
5. Fruit is placed on a random free cell. When no free cell is left, you win.
6. Best scores and settings live in `localStorage`. If storage is blocked, everything else still works.

## Notes

The canvas is resized to the device pixel ratio so the board is crisp on high density screens.
