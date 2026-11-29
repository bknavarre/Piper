# Piper Pass 30 - App Store subscriptions

This pass replaces the placeholder purchase layer with RevenueCat's Capacitor SDK (StoreKit on iOS).
It preserves Piper's existing Firestore entitlements and family model.

## Files to replace/add in GitHub
- replace `src/App.tsx`
- replace `src/context/ProContext.tsx`
- replace `src/lib/plans.ts`
- replace `src/lib/purchases.ts`
- replace `src/components/PaywallModal.tsx`
- replace `src/components/PlanSection.tsx`
- replace root `package.json`
- add the `functions/` folder if Firebase Functions is not already configured; if it is, merge its `src/index.ts` export and dependencies instead of replacing existing function files.

Do not replace Pro.css, KeepRecipesPicker, Firebase configuration, family files, or Firestore rules.

## 1. App Store Connect
Create one subscription group: `Piper Membership`.
Create these exact auto-renewable subscription product IDs:
- `com.mypiperapp.piper.pro.monthly` - $9.99/month
- `com.mypiperapp.piper.pro.annual` - $99.99/year
- `com.mypiperapp.piper.family.monthly` - $14.99/month
- `com.mypiperapp.piper.family.annual` - $149.99/year

Set Family products to the higher service level than Pro. Add a 3-month free introductory offer to all four products. Each customer can only use one introductory offer in this subscription group.

## 2. RevenueCat
1. Create a RevenueCat project and add an Apple app with bundle ID `com.mypiperapp.piper`.
2. Connect App Store Connect using RevenueCat's current Apple credentials instructions.
3. Import the four products above.
4. Create two entitlements with these exact identifiers: `pro` and `family`.
5. Attach both Pro products to `pro`; attach both Family products to `family`.
6. Copy the PUBLIC Apple SDK key beginning `appl_`.
7. On the Mac, copy `.env.native.local.example` to `.env.native.local`, then insert the public key. Preserve the existing Worker URL already in that file.

## 3. Install and sync on the Mac
From the Piper folder:
```
git pull
npm install
npm run cap:sync
npx cap open ios
```
The official plugin is `@revenuecat/purchases-capacitor`; do not separately add RevenueCat's Swift package in Xcode because the Capacitor plugin includes it.

## 4. Xcode
Main App target -> Signing & Capabilities -> + Capability -> **In-App Purchase**.
Build Settings -> Swift Language Version -> Swift 5.
Keep the Team and bundle ID `com.mypiperapp.piper` unchanged.

## 5. Deploy the secure entitlement webhook
This is required so a purchase made on iPhone also unlocks mypiperapp.com and family access. The app itself cannot write `entitlements/{uid}`; your Firestore rules correctly reserve that for the server/admin.

Prerequisites: Firebase project `piper-app-4e58f` must be on Blaze. Install/login to Firebase CLI.
From the repository root, initialize Functions only if the repo does not already have Firebase Functions configured:
```
npm install -g firebase-tools
firebase login
firebase use piper-app-4e58f
```
Create a long random webhook secret and store it:
```
firebase functions:secrets:set REVENUECAT_WEBHOOK_SECRET
```
Then install/build/deploy:
```
cd functions
npm install
npm run build
cd ..
firebase deploy --only functions:revenueCatWebhook
```
Copy the HTTPS function URL printed after deployment.

RevenueCat Dashboard -> Project -> Integrations -> Webhooks:
- URL: the deployed function URL
- Authorization header: `Bearer YOUR_SAME_SECRET`
- enable production and sandbox events while testing

The webhook uses Firebase Admin, verifies the secret, ignores anonymous RevenueCat IDs, and writes the existing `entitlements/{FirebaseUID}` format. Cancellation keeps access until the expiration date; EXPIRATION turns access off.

## 6. Build-time environment
`.env.native.local` must contain:
```
VITE_REVENUECAT_IOS_API_KEY=appl_...
```
Do not use a RevenueCat secret key in the app. The `appl_` SDK key is the intended public client key.

## 7. Sandbox tests before submission
Use an App Store Connect Sandbox Tester. Test in this order:
1. Signed-out purchase button is disabled.
2. Sign in, buy Pro Monthly, and confirm Plan says Piper Pro / Billed through Apple.
3. Sign into mypiperapp.com with the same Piper account and confirm Pro appears after the webhook runs.
4. Restore Purchases after reinstall/sign-in.
5. Upgrade Pro -> Family and invite a second Piper account.
6. Manage Subscription opens Apple's subscription page.
7. Cancel: access remains through expiration.
8. Sandbox expiration: account returns to Free and the choose-your-50 flow appears if needed.
9. Confirm all four IDs load. A missing product means App Store Connect agreements, product status, IDs, RevenueCat association, or propagation is incomplete.

## Important release notes
- `BETA_PRO` is now false. Signed-in users no longer receive automatic Pro.
- Existing admin/complementary entitlements still work.
- Web users can use an Apple-purchased entitlement but cannot buy on the website.
- Do not submit until the four subscription products, introductory offers, webhook, sandbox purchase, restore, upgrade and expiration tests work.
