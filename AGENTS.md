# AGENTS.md

QR Generator is a minimal, ad-free QR code generator that runs entirely in the browser. It has no backend, accounts, tracking or cookies. Human contributors should start with [CONTRIBUTING.md](CONTRIBUTING.md); this file adds the details coding agents need.

## Setup and commands

Use Node from `.nvmrc` and pnpm through Corepack: run `corepack enable`, then `pnpm install --frozen-lockfile`.

| Command          | Purpose                                       |
| ---------------- | --------------------------------------------- |
| `pnpm dev`       | Start the development server                  |
| `pnpm build`     | Type-check and build production assets        |
| `pnpm preview`   | Serve the production build                    |
| `pnpm test`      | Run unit and component tests once             |
| `pnpm e2e`       | Run Playwright tests (install Chromium first) |
| `pnpm lint`      | Run ESLint                                    |
| `pnpm typecheck` | Check TypeScript projects                     |
| `pnpm format`    | Format source and documentation               |

Before opening a pull request, `pnpm lint && pnpm typecheck && pnpm test && pnpm build` must pass. Run `pnpm e2e` for browser-facing changes.

## Layout and boundaries

- `src/core/types.ts` holds the shared contracts; read it before changing module interfaces.
- `src/core/`: `defaults.ts` (default design), `payloads/` (encoding and validation), `render/` (matrix and SVG), `export/` (rasterization and scanning), `batch/` (input parsing and ZIP).
- `src/app/`: React layout, state and panels. `src/components/`: reusable controls. `src/styles/`: CSS.
- `tests/e2e/`: browser tests. `docs/architecture.md`: data flow and module responsibilities.

Keep `src/core` framework-free; ESLint forbids React imports there. Browser-only APIs belong in `src/core/export/png.ts` and the browser wrapper in `src/core/export/scan.ts`; keep decoding and contrast math pure. Application code must run entirely in the browser, and content must never leave the device.

## Conventions

- Strict TypeScript, named exports, small pure functions in core, no `any`.
- Tests live beside the source as `*.test.ts` or `*.test.tsx`.
- Format with Prettier. The UI is in English.

## Git workflow

- `main` is protected and always releasable; every merge deploys to production.
- One branch per change, prefixed `feat/`, `fix/`, `refactor/`, `test/`, `docs/`, `ci/` or `chore/`.
- Conventional Commits with an imperative subject of at most 72 characters; explain the why in the body when it is not obvious.
- Open a pull request with Summary, Changes and Testing sections and wait for the required checks. Pull requests are merged with a merge commit.
