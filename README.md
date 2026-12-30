# Nine Parts (demo)

A 3D sneaker configurator where the screen and the API run the same engine, so both produce the same file, byte for byte. The sneaker, its name and its colours are invented.

![The configurator with the sneaker taken apart into its nine numbered parts](docs/screenshot.png)

**Try it:** https://nine-parts.pages.dev

Pick a colour for each part, take the shoe apart, then press "Compare with the API". The server builds the same design and the page checks that the two files have the same SHA-256.

## Run it

You need Node 22 or newer. There is no key, no account and no database to set up.

```bash
npm install && npm run dev
```

The page and the API both start at the address it prints. To run the built site in Cloudflare's own runtime instead, use `npm run build && npm run preview`.

## How it fits together

```text
 colours ──► engine/ ──► GLB file (geometry + nine materials)
               │
     ┌─────────┴──────────┐
     │                    │
  src/ (browser)       worker/ (API)
  React + Three.js     Cloudflare Pages Functions
```

| Folder | What it holds |
|---|---|
| `engine/` | Pure TypeScript with no DOM, no Three.js and no network. Checks the colours, draws the sneaker and writes the GLB |
| `src/` | The page. `src/stage/` shows whatever GLB it is given |
| `worker/` | The API. It turns requests into engine calls and engine results into responses |
| `tests/` | `unit/` runs in Node, `browser/` in a real Chromium |

**Stack:** TypeScript 7, React 19, Three.js, Vite, Vitest, Playwright, Cloudflare Pages.

This demo runs on Cloudflare. For production apps I use Supabase and Vercel.

### The API

| Request | Answer |
|---|---|
| `GET /api/v1/parts` | The nine parts and their standard colours |
| `POST /api/v1/designs` | A complete design, its code and a link to its model |
| `GET /api/v1/designs/:code` | The same design, read back from its code |
| `GET /api/v1/designs/:code/model.glb` | The 3D file |

```bash
curl https://nine-parts.pages.dev/api/v1/designs \
  -H 'content-type: application/json' \
  -d '{"colors": {"saddle": "#ff0080"}}'
```

Parts you leave out get their standard colour, and the answer lists them under `defaulted`. A part that does not exist is an error, not something the API skips: sending `sole` instead of `outsole` should not get you a shoe in the wrong colours.

## Three decisions

**1. One engine, imported by both sides.** The usual design has one renderer in the browser and another on the server, and sooner or later they disagree about a colour. Here both import `engine/`, and a fingerprint proves that they agree. The catch is that `Math.sin` and `Math.pow` may differ in the last bit between JavaScript engines, which would change the fingerprint of an identical shoe. So the engine rounds positions to a micrometre before writing them, and a test swaps in slightly wrong `Math.sin` and `Math.cos` to check that the file stays the same.

**2. The design is the link.** Nine colours are 27 bytes, which is exactly 36 base64url characters. The code in the address holds the design itself instead of pointing to a saved one. That leaves no database to run, nothing to clean up and no personal data. The price is that a design cannot be edited behind a link that was already shared, and that the order of the parts can never change, which a test guards.

**3. The sneaker is code, not a model file.** Every upper part is a region of one surface, the last, so the parts fit each other by construction. The geometry is built once, when the server or the page starts, and a new colour only rewrites the small JSON header of the file. That keeps each request short enough for the 10 ms of processor time that Cloudflare's free plan gives. The price is that a new silhouette means writing geometry, not importing a file.

The longer version, with what was ruled out, is in [docs/decisions.md](docs/decisions.md).

## Tests

```bash
npm test                 # engine and API, about a second
npx playwright install chromium
npm run test:browser     # the built site, on a desktop and a phone screen
```

- The GLB passes the Khronos glTF validator.
- The file from the API, put on stage, gives the same picture as the browser's own, pixel for pixel.
- The browser tests also cover a broken link, the API being down, a browser without 3D, keyboard use and an accessibility scan with axe.
- The browser tests run in Chromium only. Safari and Firefox have not been tested.

## Left out on purpose

- Accounts, saved designs and orders.
- Importing other models, or marking the parts of a model by hand.
- API keys and rate limits. Past the free plan's daily 100,000 requests, the API stops answering until midnight UTC and the page keeps working.
- Materials and textures. Only colour changes.

On screen a colour also gets light and shadow, so it will not measure as the exact hex. The file stores the exact value.

## Credit

Built by me with AI coding agents.

The typeface is [Archivo](https://github.com/Omnibus-Type/Archivo), under the SIL Open Font License.
