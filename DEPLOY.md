# Deploying DB Internals

## GitHub Pages (recommended path)

The repo ships `.github/workflows/deploy.yml`: on every push to `main` it runs all verification
gates (V1–V10) and deploys `dist/` with the official Pages actions.

1. Push this project to a GitHub repository (default branch `main`).
2. In the repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Push (or re-run the *Verify & Deploy to GitHub Pages* workflow). The site goes live at
   `https://<user>.github.io/<repo>/`.

### Base path (`VITE_BASE_PATH`)

Project Pages serve from `/<repo>/`, so assets must be built with that prefix. The workflow
sets it automatically:

```yaml
- name: Build
  env:
    VITE_BASE_PATH: /${{ github.event.repository.name }}
  run: npm run build
```

For a **user/organization site** (`<user>.github.io` repo), set `VITE_BASE_PATH=/` instead
(that is also the default in `.env.example` for local dev). The app uses `HashRouter`, so no
`404.html` SPA fallback is needed — deep links like
`https://<user>.github.io/<repo>/?lesson=btree-split&step=4` and
`https://<user>.github.io/<repo>/#/lesson/join-spill?step=7` both work.

### Manual deployment (no Actions)

```bash
VITE_BASE_PATH=/<repo> npm run build
npx gh-pages -d dist        # or: push dist/ to the gh-pages branch yourself
```

### Local preview of the built site

```bash
VITE_BASE_PATH=/db-internals npm run build
npx vite preview            # serves dist/ at http://localhost:4173
```

## Optional Clerk auth (`VITE_AUTH_ENABLED=true`)

Auth is **disabled by default** — disabled builds carry zero auth code. All learning content
is and stays public; auth would only gate optional personal notes/bookmarks.

To fully enable:

1. `npm install @clerk/react` (the sole documented FOSS-policy exception, per the master spec).
2. In `src/auth/optionalAuth.tsx`, replace the dynamic-import fallback with a real
   `<ClerkProvider publishableKey={...}>` around `{children}` (keep the anonymous-mode banner
   as the error boundary — §4.1).
3. Set environment variables:

```bash
# .env.local (never commit)
VITE_AUTH_ENABLED=true
VITE_CLERK_PUBLISHABLE_KEY=pk_live_...
```

4. Redeploy; add the same variables as repository Actions secrets if you gate anything.

If Clerk is enabled but fails to initialize (missing dependency, bad key, network), the app
renders a non-blocking banner — *"Sign-in unavailable — learning content remains fully
available."* — and everything else keeps working.

## Gate pipeline (what CI runs)

```bash
npm run typecheck     # V1
npm run lint          # V2  (--max-warnings 0)
npm test              # V3–V7, V10
npm run build         # V9  (manifest emitted for V8)
npm run check:size    # V8  (initial ≤ 250 KB gz · route/data chunks ≤ 60 KB gz)
```

A deploy only happens when every gate passes on `main`.
