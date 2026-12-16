# Urgences Québec / Quebec ER Wait

Responsive mobile-first web app displaying live estimated wait times across all 120 Quebec hospital emergency rooms, with bilingual French/English support, automatic light/dark themes, distance filtering, favorites, direct ER phone numbers, Google Maps directions, 911 confirmation, and optional social login (Google, Facebook, X) for syncing family preferences.

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. The app works out of the box without Firebase configured (preferences and favorites are stored in `localStorage`).

## Free Setup for Social Login & Synced Preferences (Firebase + Vercel)

This uses **Firebase Authentication** + **Cloud Firestore** (free Spark plan) and **Vercel** (free Hobby plan).

### 1. Create a Firebase Project
1. Go to the [Firebase Console](https://console.firebase.google.com/) and click **Create a project**.
2. In **Project settings -> General -> Your apps**, click the **Web (`</>`)** icon to register a web app and copy the `firebaseConfig` values.
3. Copy `.env.example` to `.env.local` for local testing and fill in the 6 `NEXT_PUBLIC_FIREBASE_*` values.

### 2. Enable Google, Facebook, and X Sign-In
In Firebase Console -> **Authentication -> Sign-in method**:
- **Google**: Enable and select a support email (works immediately with no external developer keys).
- **Facebook**: Enable, copy the Firebase OAuth redirect URI shown, create an app in [Meta for Developers](https://developers.facebook.com/) (Facebook Login product), add that redirect URI, and paste the App ID and App Secret into Firebase.
- **X (Twitter)**: Enable, copy the Firebase callback URL shown, create an app in the [X Developer Portal](https://developer.twitter.com/), enable OAuth 1.0a / 2.0 callback with that URL, and paste the API Key and API Secret into Firebase.

Also go to **Authentication -> Settings -> Authorized domains** and add your Vercel domain (e.g., `your-app.vercel.app`) once deployed.

### 3. Enable Cloud Firestore & Security Rules
1. In Firebase Console -> **Firestore Database**, click **Create database** (start in production mode; select `northamerica-northeast1` Montreal if desired).
2. Under the **Rules** tab, paste the contents of `firestore.rules`:
   ```
   rules_version = '2';

   service cloud.firestore {
     match /databases/{database}/documents {
       match /users/{userId} {
         allow read, write: if request.auth != null && request.auth.uid == userId;
       }
     }
   }
   ```
3. Click **Publish**.

### 4. Push to GitHub & Deploy to Vercel
1. Push this project folder to a GitHub repository.
2. Go to [Vercel](https://vercel.com/), click **Add New -> Project**, and import your GitHub repository.
3. Under **Environment Variables**, add all 6 `NEXT_PUBLIC_FIREBASE_*` keys from `.env.example`.
4. Click **Deploy**.
5. After deployment, add your `*.vercel.app` domain to Firebase **Authentication -> Settings -> Authorized domains** (and to your Facebook / X developer app settings if required).

## Refreshing the Permanent Hospital Phone & Coordinate Database
All 120 Quebec ER coordinates and phone numbers are stored in `src/data/hospitals.json`. To re-sync manually:

```bash
npm run sync-hospitals
```

`vercel.json` also schedules `/api/hospitals/verify` every 6 months (`0 6 1 1,7 *`).
