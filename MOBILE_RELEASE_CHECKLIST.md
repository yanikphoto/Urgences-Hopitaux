# Urgences Québec — mobile release checklist

The web/PWA build stays on Vercel (`npm run build`). Native iPhone and Android apps wrap that same Vercel backend so live wait times, drive times, news, and snapshots keep working.

## 1. Web / Vercel

1. Push to `main` and wait for Vercel to deploy `https://urgences-hopitaux.vercel.app`.
2. On the live site, use the **Aperçu Gratuit / Pro** bar to check every tab in both tiers.
3. Native store builds hide that bar automatically. To hide it on a web preview too, set `NEXT_PUBLIC_HIDE_PREVIEW_BAR=true` in Vercel.
4. Wait-time history is saved when people open the app, and once a day by Vercel Cron. The free Hobby plan only allows daily cron jobs.

## 2. One-time native project setup

On a Mac with Xcode, and a computer with Android Studio:

```bash
npm install
npx cap add ios
npx cap add android
npx cap sync
```

The Capacitor config loads `https://urgences-hopitaux.vercel.app`. After each web deploy, run `npx cap sync` before a new store build.

## 3. Apple App Store

1. Create an Apple Developer account and an App Store Connect app named **Urgences Québec**.
2. Bundle ID: `ca.urgencesquebec.app`.
3. Create in-app products:
   - Auto-renewable subscription: `ca.urgencesquebec.pro.annual` — **9,99 $ CAD / an**
   - Non-renewing pass: `ca.urgencesquebec.pro.pass48h` — **2,99 $ CAD**
4. Add the privacy policy URL: `https://urgences-hopitaux.vercel.app/privacy`
5. Add the terms URL: `https://urgences-hopitaux.vercel.app/terms`
6. In Xcode: open `ios/App/App.xcworkspace`, set the team, then Archive and upload.
7. In the review notes, say the app is informational, tells users to call 911, and stores places/doctors only on the device.
8. Wire RevenueCat or StoreKit inside `src/lib/purchases.ts` before the first paid build. The Restore purchases button is already on the Pro tab.

## 4. Google Play

1. Create a Play Console app named **Urgences Québec**.
2. Package name: `ca.urgencesquebec.app`.
3. Create the same two products: annual subscription **9,99 $ CAD** and 48 h pass **2,99 $ CAD**.
4. Privacy policy: `https://urgences-hopitaux.vercel.app/privacy`
5. Open Android Studio with `npx cap open android`, generate a signed App Bundle, and upload it.
6. Complete the Data safety form: location is used for nearby ERs; saved places and doctors stay on the device; no account is required.

## 5. Push notifications (optional for v1)

Wait-time alerts work on the device with local notifications. Remote APNs / FCM can be added later:

- iOS: upload an APNs key in the Apple developer account and enable Push Notifications in Xcode.
- Android: add `google-services.json` from Firebase Cloud Messaging.

## 6. Before you submit

- Check the layout on a 412 px wide phone, light and dark, French and English, Free and Pro.
- Confirm 811, 911, poison control, GAP/RVSQ, directions, and ER phone buttons.
- Confirm Restore purchases is visible on the Pro tab.
- Confirm the medical disclaimer and Quebec public-data credit appear in the footer.
