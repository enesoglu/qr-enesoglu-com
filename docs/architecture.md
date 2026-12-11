# Architecture

The application generates QR codes locally with a small, quiet interface. Content never leaves the device: there is no server, account system, tracking, or cookie storage. After the first visit, the production service worker caches the application files needed for offline generation and export.

## Data flow

```text
Payload → encodePayload → string → renderSvg(design) → SVG → (PNG | SVG | ZIP)
```

`src/core/types.ts` is the source of truth for contracts: `Payload` and `PayloadIssue` describe content and validation; `QrDesign` combines error correction, quiet zone, module shapes, fills, corner colors, background, and an optional logo. `ImageDataLike` and `ScanResult` decouple scanning from browser objects. `BatchRow`, `BatchParseResult`, and `BatchOptions` describe bulk input, diagnostics, render/rasterize callbacks, progress, and cancellation.

## Responsibilities

| Module                        | Responsibility and public entry points                                                                                |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `core/payloads`               | `encodePayload`, `validatePayload`, and `createEmptyPayload`                                                          |
| `core/render`                 | `renderSvg` encodes using `qrcode.create()` and renders its matrix; `QrDataTooLongError` identifies capacity failures |
| `core/export/png`             | `svgToPngBlob` loads an SVG into browser canvas and preserves alpha                                                   |
| `core/export/scan`            | `decodeImageData`, `contrastRatio`, and browser wrapper `checkScannability`                                           |
| `core/batch`                  | `parseBatchInput` and `createBatchZip`                                                                                |
| `app`, `components`, `styles` | React interface, reusable controls, and Tailwind CSS                                                                  |

Core has no React imports. Browser-only APIs are confined to the PNG exporter and scanning wrapper. Tests rasterize SVG with resvg and decode pixels with jsQR, independently checking the rendering pipeline.

## Current behavior

All content kinds encode and validate locally. Body and corner shapes, gradients, logos, transparency, quiet zone, live preview, PNG/SVG downloads and debounced scan diagnostics are connected to the renderer. Scan diagnostics load lazily and expose decoding, contrast, quiet-zone and logo warnings. Bulk mode lazy-loads CSV and ZIP tools, shares the current design and export options, previews the first row, and generates cancellable ZIP downloads with progress. Plain text preserves punctuation and line contents. CSV and TSV use explicit delimiters and an optional header. Bulk input allows up to 10 MiB of UTF-8 text and examines up to 1,000 records, including blank and invalid records, plus an optional header. The parser reports up to 20 individual diagnostics. ZIP generation processes one entry at a time and limits cumulative uncompressed entry bytes to 128 MiB. PNGs are stored directly and SVG compression yields between chunks so cancellation stays responsive. Supported browsers transfer decoded SVG bitmaps to a reusable OffscreenCanvas worker for PNG drawing and encoding; SVG image loading stays on the main thread because worker SVG decoding is not portable. A worker failure disables the worker for that batch and falls back to the main-thread PNG exporter. Cancellation and unmount terminate the worker. Zustand persist stores design preferences, export options and the active content kind under `qr-enesoglu-com:v1`, with schema version 1 and a migration hook. Both hydration and writes whitelist those fields and validate stored values. Transient draft and mode changes skip preference writes. Payload contents (including Wi-Fi passwords and contacts) and bulk input are never persisted. Logo data URLs larger than 500 KB are omitted from storage but remain usable until reload. Reset design removes the saved design customization while retaining export options and active kind. Disabled, corrupt or full localStorage does not prevent generation. Workbox precaches the app shell, icons and JavaScript chunks, including Bulk and scan tools. A newly installed worker waits while editor tabs are open. Reloading the last open tab activates a waiting release before mounting the editor. Closing all tabs also lets the browser activate it. Payloads and generated downloads stay out of the service-worker cache.

## Tooling compatibility

Node 26 LTS and Corepack select the toolchain. TypeScript 7 performs builds; the `typescript` package alias provides the TypeScript 6 API needed by typescript-eslint, following Microsoft's side-by-side guidance. ESLint uses the latest 9.x release because the current JSX accessibility plugin does not declare support for ESLint 10. Revisit these compatibility choices when the plugins support newer APIs.
