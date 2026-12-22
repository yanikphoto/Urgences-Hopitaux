# Urgences Québec / Quebec ER Wait

Mobile-ready bilingual app for live wait times in Quebec emergency rooms. The same Next.js app powers the Vercel PWA and the Capacitor iPhone / Android shells.

## What is included

- Live wait times and occupancy from the Government of Quebec
- 4 tabs: Urgences, Alertes, Aide, Pro
- Free tools: GPS distance, wait sort, search, radius, directions, ER phone, 811, 911, poison control, GAP/RVSQ, checklist, triage guide, hospital news
- Pro tools: total time (drive + wait), specialty filters, wait-time alerts, closure feed, best-time charts, saved places, saved doctors, share, nearest 24 h pharmacy
- No login. Pro is meant to be unlocked by Apple / Google store receipts
- On the Vercel site, a small Free / Pro preview bar lets you check both tiers

## Local development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Data providers

Quebec is the first region in `src/lib/providers/`. Other provinces or US states can be added later without rewriting the screens. API routes send CORS headers so the native apps can call the Vercel backend.

## Mobile builds

See `MOBILE_RELEASE_CHECKLIST.md` for Capacitor sync and App Store / Google Play steps.

## Hospital phone and coordinate refresh

```bash
npm run sync-hospitals
```

Specialty tags in `src/data/hospitals.json` are preserved when that script rewrites the file.
