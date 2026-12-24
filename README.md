# AuraSend (planned address: send.auralr.com)

One delivery website for every delivery company in Liberia, built the same way as Aura Shopping and AuraEats. Companies register their vehicles and riders and watch the fleet on one map. Customers choose a pickup and a drop-off, accept a price, and the best rider nearby gets the job.

It uses the same API and accounts as the Aura app and auralr.com.

## What it does

**For customers**
- **Send (`/`):** pickup, drop-off and parcel size, then a price for each vehicle type. Signing in is needed only to request the rider.
- **Deliveries (`/deliveries`, `/deliveries/:id`):** the live map, the rider and plate, the pickup PIN, the recipient's delivery code, a WhatsApp tracking link, cancelling (until the parcel is collected) and a rating.
- **Track (`/track/:token`):** what the recipient sees. No account needed.

**For riders (`/ride`)**
- A rider joins with the link their company sends (`/join/:token`), adds a photo, first and last name and phone, then goes online. Customers see these details.
- New jobs ring and stay open for less than a minute. Each step has one button. The sender's PIN is needed to collect, and the recipient's code to finish.
- The page must stay open while online: a browser cannot send a location from the background. It keeps the screen on where the phone allows it.

**For delivery companies (`/company`)**
- **Live map:** every rider, their status and the job they are on.
- **Vehicles** and **Riders:** add, assign, pause, remove. A plate and a rider belong to one company at a time.
- **Jobs:** the company's own orders waiting for a rider, which the team can send to a rider it chooses; move a job to another rider before pickup; after pickup, close it as returned or delivered with a reason.
- **Report:** parcels, distance and money per rider for today, 7 or 30 days, with a spreadsheet export. Managers also see the cash each rider holds and settle it.
- **Settings:** company details, how the company's own orders are handed out (automatic, or the team chooses), its booking form, and dispatchers invited by email (`/team`).

**A company's booking form (`/book/:companyId`)**
- Goes in the company's own website (iframe) or app (web view). Customers order and track there without signing in, at Aura's prices, and only that company's riders get the job. A guest can have three orders open at once.
- `?ref=` carries the company's own order number to the job. The page posts `{ source: "aurasend", type: "order" | "status", id, ref, status }` to the page around it, and to `ReactNativeWebView`.
- It is the only page other sites may frame (`vercel.json`).

**For Aura (`/admin`)**
- Approve, ask for changes, reject or suspend companies; every online rider and waiting parcel on one map. Needs an Aura admin account.

## How a rider is chosen

All approved companies and Aura's independent drivers share one pool. The job goes to the nearest free rider with the right vehicle, where each star below 5 counts as 10% further away. If they skip it or don't answer, it goes to the next. The price comes from Aura's own pricing, the same for every company. Customers pay the rider directly; the site takes no payment or commission.

## Run locally

```
npm install
npm run dev
```

The site runs on http://localhost:5185. Copy `.env.example` to `.env.local` and fill it in.

### Sandbox (no real data)

In `aura-mobile`:

```
node backend/scripts/sandbox-server.mjs
```

Here:

```
npm run dev:sandbox
```

Place search uses Google when `backend/.env` has `GOOGLE_MAPS_SERVER_KEY` (those searches count towards that key), and made-up places otherwise. Sign in with any name. `company` owns "Demo Riders", whose four riders drive and deliver by themselves. `admin` can approve companies. Everything is in memory and is gone when the server stops.

## Going live

Do these in order. The site shows errors if it goes live before the backend.

1. **Database index.** In `aura-mobile/backend`, run `npx firebase-tools deploy --only firestore:indexes --project auraliberia`. If it offers to delete indexes that are not in the file, answer no. Wait until the new `rides` index (companyId, createdAt) says Enabled in the Firebase console.
2. **Backend.** Merge and deploy `aura-mobile`, then run `npm run check:deployment -- https://aura-mobile-iota.vercel.app` in its `backend` folder. It fails if the delivery feature is missing.
3. **Website.** Import this repository in Vercel (framework: Vite) and add every variable in `.env.example`. A build with a missing setting stops with a message saying which one.
4. **Addresses.** Add send.auralr.com and delivery.auralr.com to the Vercel project. Both are this same app; delivery.auralr.com opens on the company side (`src/lib/start.ts`). The API already accepts every `https://*.auralr.com` site.
5. **Sign-in and maps.** Add both addresses to Firebase Authentication's authorized domains and to the browser Maps key's allowed websites.
   For iPhones, also set `VITE_FIREBASE_MESSAGING_SENDER_ID` and `VITE_FIREBASE_VAPID_KEY` (without them there are no notifications), and add `https://send.auralr.com/__/auth/handler` to the Google OAuth client's redirect URIs, then set `VITE_AUTH_ON_OWN_DOMAIN=true`. Safari limits sign-in through another site's address.
6. **Try it for real** with one company and one rider on a phone: approve the company at `/admin`, go online at `/ride`, and send a parcel. Check GPS, notifications and Google sign-in, which the sandbox cannot test. On an iPhone (iOS 16.4 or later): open the site in Safari, Share, Add to Home Screen, open it from there, sign in, turn notifications on, lock the phone and move a parcel along.

## Checks

```
npm run lint
npm run build
```

The delivery rules are tested in `aura-mobile/backend/test/delivery-companies.test.mjs`.
