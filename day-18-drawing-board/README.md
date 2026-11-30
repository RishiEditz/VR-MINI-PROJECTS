# Day 18: Drawing Board

Part of **Exploring Mini Projects**, one small browser project a day, built with plain HTML, CSS and JavaScript. No framework, no build step, no API key.

## Run it live

https://rishieditz.github.io/VR-MINI-PROJECTS/day-18-drawing-board/

Or open `index.html` in any modern browser.

## Files

- `index.html` the page markup
- `style.css` the layout, paper, controls and light and dark themes
- `script.js` the drawing, symmetry, history and storage

## Features

- Draw with a mouse, finger or pen on a smooth canvas
- Three tools: brush, rainbow (the colour keeps shifting as you draw) and eraser
- Symmetry: mirror, 4-way and 8-way, with faint guide lines
- Brush size from 2 to 80 with a live preview dot
- Eleven colours plus a picker for any colour
- Three paper styles: night, white and cream
- Undo and redo for the last 25 changes
- Save your picture as a PNG
- Your drawing and settings are remembered between visits
- Dark and light themes
- Responsive from small phones to 4K screens
- Respects reduced motion

## Controls

- B, R, E: brush, rainbow, eraser
- M: cycle the symmetry mode
- [ and ]: smaller and bigger brush
- Ctrl or Cmd + Z: undo, add Shift to redo

## How it works

1. The canvas has a fixed 1200 by 1200 drawing size and is scaled by CSS, so a picture looks the same on every screen.
2. Pointer events cover mouse, touch and pen with one code path. Pointer capture keeps a stroke going if you leave the canvas.
3. Strokes are drawn as smooth curves through the midpoints of the points, which removes the jagged corners.
4. For symmetry, every point is rotated and flipped around the centre, and the same stroke is drawn once per copy.
5. The eraser uses the `destination-out` blend mode, so it clears pixels instead of painting the paper colour.
6. Before each stroke a copy of the canvas is stored for undo. The drawing is saved to `localStorage` as a PNG after you finish. If storage is blocked, everything else still works.

## Notes

The paper colour is not part of the drawing, so you can switch paper after drawing. It is added when you save the PNG.
