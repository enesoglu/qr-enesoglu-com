# Deployment

The site is a static build. It has no backend or containers, and all QR processing happens in the browser.

## Pipeline

Every push to `main` runs [`deploy.yml`](../.github/workflows/deploy.yml):

1. **Verify:** the reusable CI workflow runs lint, type checks, unit tests and browser tests against the production build. The tested `dist/` is uploaded as an artifact, with the commit SHA written to `release.txt`.
2. **Release:** [`deploy/release.sh`](../deploy/release.sh) uploads that exact artifact over SSH with rsync into a new `releases/<sha>` directory on the server. It then switches the `current` symlink atomically and keeps the five newest releases. Hashed assets from the preceding release stay reachable for tabs that are still open.
3. **Smoke test:** [`deploy/smoke.sh`](../deploy/smoke.sh) checks the live release SHA, page title, manifest and entry script against the tested artifact.

Deploys run one at a time and are never cancelled midway. Only `main` can deploy, through a GitHub environment named `production`.

## Hosting

[Caddy](https://caddyserver.com) serves the active release and handles HTTPS. [`deploy/Caddyfile.qr`](../deploy/Caddyfile.qr) sets the security headers (CSP, HSTS, frame denial) and the caching rules: hashed assets are immutable, everything else is `no-cache`. CI validates this file with the same Caddy version.

To host your own copy, you need:

- A Linux server with Caddy, rsync, and a dedicated unprivileged SSH user that can write to the release directory.
- These secrets in the `production` environment: `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS` and optionally `DEPLOY_PORT`. If any required secret is missing, the deploy job skips the release without failing.

## Rollback

On the server, point the `current` symlink at a retained release directory. The next deploy from `main` replaces it.
