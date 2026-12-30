# Changelog

All notable changes to this project are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Self-hosted Onest variable typography, brand tokens, QR app mark, favicons and a device-following theme switch with View Transitions dot spread.
- Undo support after resetting the QR design.
- Drag-over visual states on logo and bulk file drop zones without raw browser file inputs.
- Multi-tile bulk QR preview grid and live generation counter (`X of Y`).

### Changed

- Redesign Single and Bulk layouts to match the approved `qr.enesoglu.com` screens across desktop and phone viewports in light and dark themes.
- Keep the QR preview pinned and visible on phones while design rows are opened and edited.
- Collapse secondary design panels (`Shapes`, `Logo`, `Advanced`, and `Colors` on phones) into rows showing their live current values.
- Distinguish `Scannable` and `May not scan` states by both icon and text rather than color alone.
- Keep the QR code surface white in dark theme while preserving backwards compatibility with saved `v1` design preferences.

### Fixed

- Render Single and Bulk PNG exports and clipboard images at the selected size, and download Single SVGs at 1024 px.
- Continue bulk PNG exports on the main thread if the worker fails to start or handle a message.
- Show a new release on the first visit after it is published, and keep the stored version for offline use.
- Hide "Image copied." and "Download ready." once the content, design or export settings change.
- Name the network as well as the password when the Wi-Fi form is empty.
- Use one spelling (Colors, Organization) across the interface.
- Preserve unescaped commas and semicolons in vCard website URLs, and validate and normalize SMS phone numbers.

### Removed

- Remove unused legacy stylesheet rules from `src/styles/index.css`.

## [1.0.1] - 2026-12-11

### Fixed

- Preserve complete plain-text rows, including punctuation and values that resemble column headings.
- Accept TSV uploads, let users specify whether CSV and TSV files have a header, and block export when broken quotes make row boundaries ambiguous.
- Bound bulk input and error reporting. Generate ZIP entries one at a time and cap their total size before compression at 128 MiB.
- Check small PNGs at their selected size, warn when the clear border is under four modules, and keep custom PNG sizes visible after a reload or mode change.
- Escape reserved characters in email recipients and fix the click timing for Copy image in Safari.
- Skip preference writes while users edit draft content or switch editor modes.
- Keep open drafts accessible when Bulk fails to load. A waiting offline update applies when the last editor tab reloads or closes.

### Changed

- Deploy the artifact that passed browser tests and verify the live commit, HTML, and JavaScript entry.
- Serve assets from the preceding release and return HTTP 404 for missing assets.
- Update the architecture and deployment guides to document offline caching and release verification.

### Removed

- Remove an unused icon dependency and an unused error class.

### Security

- Patch development dependencies for eight reported advisories.

## [1.0.0] - 2026-11-09

### Added

- Browser-only QR editor for text, URLs, Wi-Fi, vCard contacts, email, phone and SMS.
- Custom body and finder shapes, solid and gradient fills, transparent backgrounds, embedded logos, quiet zones and error correction controls.
- Live SVG preview, local PNG/SVG downloads, scan decoding and contrast diagnostics.
- CSV, TSV and plain-text bulk input with row diagnostics, custom filenames, ZIP export, progress and cancellation.
- Worker-assisted PNG exports with a main-thread fallback.
- Validated design preferences that persist across reloads without retaining QR payloads or bulk rows.
- Responsive light/dark themes, keyboard navigation, accessibility checks and offline app caching.
- Automated verification, SSH deployment, Caddy security headers and an operational deployment runbook.
- Project documentation, reproducible light/dark screenshots and contribution templates.

[1.0.1]: https://github.com/enesoglu/qr-enesoglu-com/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/enesoglu/qr-enesoglu-com/releases/tag/v1.0.0
