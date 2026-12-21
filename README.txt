PIPER 1.2 - PRE-DEPLOYMENT DEVELOPMENT PACKAGE

This is a candidate update, NOT a tested or deployed release.

Files:
  worker/piper-worker.js -> paste over the Cloudflare Worker code, then Deploy
  src/App.tsx          -> replace existing src/App.tsx
  src/styles.css       -> replace existing src/styles.css
  public/pantry-icons/ -> add this entire folder to the repository

WHAT IS INCLUDED
- Auto category matching for saved recipes, with Other fallback.
- Edit Recipe > Categories: multiple selection, manual override, reset to automatic.
- 64 original cartoon pantry illustrations (128x128 WebP), with category fallback.
- Cooking Mode larger font and hide/show step ingredients.
- Platform-neutral wording, Pearmint style rename, internal version 1.2.
- Gluten-Free Discover filter (ingredient heuristic, not allergy-safe certification).
- Basic chef-name recognition in Discover.
- Pantry to Discover navigation, Can Make Now / Almost There / Explore More,
  missing-ingredient Grocery action, and the client-side Free monthly limit.

NOT YET COMPLETE OR VERIFIED
- Smart (AI) search is ON in the app and needs worker/piper-worker.js (v11) deployed
  to Cloudflare FIRST. If the Worker is older, the app quietly uses normal search.
- Pantry matches ingredient names, not quantities. Can Make Now is a rough
  indicator; do not market it as quantity-verified.
- The one-search-per-month limit is stored in synced preferences, not securely
  enforced server-side. This needs hardening before production monetization.
- A complete npm build, runtime test, Firebase sync verification, and iOS/Android
  regression tests have NOT been performed here.
- App Store/Play version and build numbers must be set separately.
- Do not deploy the older small index 1.js Worker.
- worker/piper-worker.js was rebuilt from chat-pasted code. One line (const meta = in
  pinTarget) could not be recovered exactly; compare it with your live Worker first.

SAFEST NEXT STEP
1. Back up current GitHub and local source.
2. Apply this package in a separate test branch, not production main.
3. Run npm run build:native, npm run build, and test the full recipe lifecycle.
4. Verify user category edits persist after sign-out/sign-in on another device.
5. Test both app stores' subscriptions, Android camera, recipe importing,
   fractions, grocery lists, and all pantry results before merging.

Visual in this file was generated with Microsoft Copilot.
