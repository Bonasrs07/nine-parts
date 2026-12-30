# Decisions

Each entry says what was chosen, what was ruled out and what the choice costs.

## 1. One engine for the page and the API

**Chosen:** `engine/` is plain TypeScript that both sides import. It has no DOM, no Three.js and no network, so it runs unchanged in a browser, in Node and in Cloudflare's runtime.

**Ruled out:** rendering with Three.js on the server. It would need a fake DOM, and the page would still colour its own copy of the model.

**Cost:** the engine writes the GLB format itself, under 200 lines, instead of using a library. The Khronos validator checks the result in the tests.

**Watch out for:** anything that makes the bytes depend on the machine. Trigonometry and powers may differ in the last bit between JavaScript engines, so `quantised` and `hexToLinear` round what they produce.

## 2. A design is a link, not a record

**Chosen:** the code is version `1` plus nine colours in base64url, 37 characters in all.

**Ruled out:** saving designs in D1 or KV. It would add storage, cleaning up and a way to abuse both, for something that fits in the address.

**Cost:** the order of `PARTS` is part of the public format. Changing it needs a version `2` that is read next to `1`.

## 3. The sneaker is drawn by code

**Chosen:** one surface, the last, with a coordinate round the foot and one up the side. The toe guard, saddle, heel counter and eyestay are regions of it, raised by one to two millimetres.

**Ruled out:** a bought or downloaded model. Its licence would have to allow publishing the file, and its parts would have to be separated by hand.

**Cost:** a new silhouette is a programming task.

## 4. Cloudflare Pages, with the API as its one function

**Chosen:** the page is static files. The API is built into a single `_worker.js`, and `_routes.json` sends only `/api/*` to it, so opening the page never counts towards the limits below.

**Ruled out:** a Worker with static files, which Cloudflare recommends for new projects and which this code also runs on unchanged. Its free address includes the name of the account, and a `pages.dev` address does not.

**Limits of the free plan** (Cloudflare documentation, read on 30 December 2026): 100,000 requests a day, 10 ms of processor time per request and 1 second to start.

**Measured here, on Node 22:** about 0.15 s to load the engine and build the geometry, and under 2 ms to build and fingerprint a file.

**Measured on Cloudflare**, over the first 80 or so requests after the deploy on 30 December 2026: 0.5 ms of processor time in the middle and 5.7 ms at the 99th percentile, so inside the 10 ms. That is a small sample, taken by one person.

## 5. A neutral page

**Chosen:** the interface is grey and black. Colour is judged against its surround, so the only saturated thing on the page is the shoe.

## 6. No licence yet

**Chosen:** `UNLICENSED`. A licence can be added at any time but cannot be taken back.
