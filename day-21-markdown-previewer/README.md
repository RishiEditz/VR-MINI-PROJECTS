# Day 21: Markdown Previewer

Part of **Exploring Mini Projects**, one small browser project a day, built with plain HTML, CSS and JavaScript. No framework, no build step, no library.

## Run it live

https://rishieditz.github.io/VR-MINI-PROJECTS/day-21-markdown-previewer/

Or open `index.html` in any modern browser.

## Files

- `index.html` the page markup
- `style.css` the layout, the preview styles and the light and dark themes
- `script.js` the Markdown converter, toolbar, stats and storage

## Features

- Type Markdown on one side and see the formatted page update on every keystroke
- Headings, bold, italic, strikethrough, inline code, code blocks, links, quotes, rules, nested lists and checklists
- A toolbar with Heading, Bold, Italic, Strikethrough, Code, Link, List, To-do and Quote, plus Ctrl or Cmd + B and I
- Live word count, character count and reading time
- Copy the result as HTML, or download your notes as a .md file
- Autosave in the browser, so your text is still there next time
- Dark and light themes
- Side by side on wide screens, stacked on phones, scales up to 4K
- Respects reduced motion

## How it works

1. The text is split into lines and read block by block: fenced code, headings, rules, quotes, lists, then paragraphs.
2. Inside a block, inline code and links are set aside first, then the rest is escaped so that raw HTML is shown as text and never runs.
3. Bold, italic and strikethrough are then applied, and the set-aside parts are put back.
4. Links only accept http, https, mailto, anchors and relative paths, so a `javascript:` link stays plain text.
5. Quotes call the same converter again, which is how nested quotes and lists work.
6. The toolbar edits the selection with `execCommand('insertText')` so undo still works, with a fallback to `setRangeText`.
7. Your text is saved to `localStorage` shortly after you stop typing.

## Notes

This is a small converter written to learn how Markdown works, so it covers the common syntax and not every edge case such as tables or images.
