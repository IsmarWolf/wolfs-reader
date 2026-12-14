# Wolf's Reader

A fast, dependency-free CBZ reader that runs in the browser.

- Drop CBZ files or a folder: chapters are grouped into series.
- Manhwa/webtoons (tall strips or full-colour pages) open in **scroll** mode; manga opens in right-to-left **page flip**.
- Switch modes any time (Scroll, Flip ←, Flip →); the choice and your reading progress are remembered per series.
- Pages are read lazily from the archive. In static mode files never leave your machine.

## Run as a server (read from your phone)

```sh
node server.js              # library lives in ./library
node server.js ~/Comics     # or point it at any folder
```

No dependencies, Node 18+. It prints two addresses: open the `Phone / LAN` one on any device on the same Wi-Fi.

- The library is the server's folder. Put CBZ files there (subfolders become series), or use **Add files / Add folder** (or drag and drop) from any device: they upload to the server and show up everywhere.
- Pages are read lazily with HTTP Range requests, so a phone only downloads the pages it shows.
- Reading progress and mode are stored per device (browser storage).
- `PORT=9000 node server.js` changes the port. If the phone can't connect, allow Node through the computer's firewall.
- There is no login. Run it only on a network you trust, and don't expose the port to the internet.

## Run without a server (local files only)

ES modules need a web server (opening `index.html` directly won't work). Any static server works, e.g. `python -m http.server 8000`. In this mode files are opened from your device and never uploaded.

**Keys:** arrows / Space / PageUp / PageDown to move, Esc to go back. Tap the middle of a page to hide the bars.

## Test

```sh
node test/check.mjs
```
