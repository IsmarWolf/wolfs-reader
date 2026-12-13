# Wolf's Reader

A fast, dependency-free CBZ reader that runs in the browser.

- Drop CBZ files or a folder: chapters are grouped into series.
- Manhwa/webtoons (tall strips or full-colour pages) open in **scroll** mode; manga opens in right-to-left **page flip**.
- Switch modes any time (Scroll, Flip ←, Flip →); the choice and your reading progress are remembered per series.
- Files never leave your machine. Pages are read lazily from the archive.

## Run

ES modules need a web server (opening `index.html` directly won't work):

```sh
python -m http.server 8000
```

Then open http://127.0.0.1:8000/.

**Keys:** arrows / Space / PageUp / PageDown to move, Esc to go back. Tap the middle of a page to hide the bars.

## Test

```sh
node test/check.mjs
```
