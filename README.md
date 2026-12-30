# Piper

**Good food, made easier.**

Piper is a recipe saver, meal planner, and pantry-balanced grocery list. Save
your own recipes from anywhere — websites, AI chats, reels, cookbook photos,
and handwritten cards — clean them up, plan the week, and shop a grocery list
organized by aisle that leaves off what your pantry already has.

- Web: https://mypiperapp.com
- App Store: https://apps.apple.com/us/app/piper-your-kitchen-smarter/id6837469096
- Google Play: https://play.google.com/store/apps/details?id=com.mypiperapp.piper

Piper Free holds 15 saved recipes. Piper Pro removes the limits and starts
with a 1-month free trial.

## Stack

One codebase serves web, iOS, and Android:

- React 18 + Vite + TypeScript
- Capacitor 8 for the native iOS/Android shells
- Firebase (auth, Firestore sync)
- RevenueCat (Pro/Family subscriptions)
- Cloudinary (recipe photos)
- Tesseract.js (on-device OCR), JSZip (bulk recipe migration), Lucide icons
- A Cloudflare Worker (`worker/`) for recipe import, Discover search,
  Piper Chef, nutrition, kitchen scan, and receipt scan

## Run / build / test

```bash
npm install
npm run dev            # local web dev server
npm run build          # web build (tsc + vite build)
npm run build:native   # native-mode build for Capacitor
npm run preview        # preview the web build
npm run cap:sync       # build:native + cap sync
npm run ios            # cap:sync + open Xcode project
npm run android        # cap:sync + open Android Studio project
```

Tests are plain Node scripts in `scripts/` — run any one directly, or all:

```bash
node scripts/test-receipt.mjs
for f in scripts/test-*.mjs; do node "$f" || break; done
```

The Worker URL comes from `VITE_RECIPE_SCRAPER_URL` (GitHub Actions variable
for web; `.env.native` for native builds). Never commit real secrets — API
keys and bindings live in Cloudflare/Firebase, referenced by name only.

## Deploying

**Web:** push to `main`. GitHub Actions (`.github/workflows/deploy.yml`)
builds and deploys to GitHub Pages at mypiperapp.com. A push to main *is* a
web deploy — don't push half-finished work there.

**Native:** changes are delivered as a ZIP overlay. Unzip it **over** the
Piper folder on the Mac (replace all — deletions do not propagate, remove
deleted files by hand), then archive in Xcode (iOS) / build in Android
Studio and submit through App Store Connect / Play Console. Bump the native
version/build in the Xcode configs (and Android versionName/versionCode)
for each store release.

**Worker:** paste `worker/piper-worker.js` into the Cloudflare dashboard
editor and Deploy. Do **not** deploy with wrangler — the live Worker has
dashboard-managed bindings (AI, KV, secrets) that aren't in the repo TOML,
and a wrangler deploy could drop them. `worker/src/index.js` and
`worker/piper-worker.js` are identical copies; keep them in sync. After
pasting, check the Worker's `?action=health` endpoint for the new version.

**Update bar:** `public/version.json` drives the "Update available" bar in
older native apps. Only raise `latest` after that version is actually live
in both stores (per-platform `ios`/`android` overrides exist if only one
store is live yet) — never ahead of the stores.

**Spanish:** the Spanish UI is gated to web only (`mypiperapp.com/es`);
native builds force English until the translation review is done and it's
deliberately ungated for a store release.

## Layout

- `src/` — app code (`App.tsx`, components, `src/lib/` feature logic)
- `public/` — static pages (SEO, privacy/terms/support), `version.json`, PWA assets
- `worker/` — Cloudflare Worker source + dashboard-paste copy
- `scripts/` — Node test scripts
- `ios/` — Capacitor iOS project (Android project lives on the Mac)
