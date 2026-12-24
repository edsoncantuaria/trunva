# Trunva

Carrier: fleet, drivers, loads and trips under control, with CT-e/MDF-e, freight, costs and margin in one operation.

[English](README.md) · [Español](README.es.md) · [Português](README.pt-BR.md)

![Light editorial landing with a truck photo on the road, trip stages as text, freight and capacity proof, CT-e/MDF-e and margin](capturas/landing-1440.png)
![Dispatch of the day: two-line header with route tabs and counters](capturas/viagens-1440.png)
![Fleet: vehicles and maintenance](capturas/veiculos-1440.png)
![Finances: freight, billing and costs](capturas/financeiro-1440.png)
![Report by vehicle and driver](capturas/relatorio-1440.png)

## Features

- **Vehicles** with photo, plate (validated), type, capacity in kg/m³, odometer, licensing and insurance with expiration alerts, and preventive/corrective **maintenance** with cost and next due by km or date.
- **Drivers** with photo, license (category and expiration alert) and contact; a driver with an expired license is never assigned.
- **Clients/shippers** with logo and contact, and **loads** with origin/destination, weight, volume, cargo value, deadline and photo.
- **Trips** allocating vehicle, driver and loads (capacity checked), status planned → loading → in transit → delivered (or incident/cancelled), a tracking **timeline**, incidents with photo and **proof of delivery** with photo and receiver; delivery or cancellation frees the vehicle and returns the loads.
- **CT-e and MDF-e** recorded with a validated 44-digit access key, number, series, issuer, taker, values and taxes, linked to the trip. **Official issuance only happens through the configured provider** (`FISCAL_PROVIDER_URL`); without it, the document is only recorded and issuance fails with a clear error — authorization is never faked.
- **Freight** from the table (base + per km + per kg, with minimum), client billing with **partial payments and 1–12 installments** via Pix, Stripe or Mercado Pago (signed webhooks), **trip costs** (fuel, tolls, daily allowance) and **margin** per trip.
- **Report** of trips, freight, costs and margin by period, vehicle and driver, with on-time deliveries.
- **Plans** limiting vehicles and users, email reminders (SMTP) for expiring licenses, documents and maintenance.
- Interface in Portuguese, English and Spanish, with owned components (no visible native UI), a **two-line dispatch header** with global search and route tabs with counters, and a mobile bottom bar.

## Identity

- Palette: light neutral field `#F6F7F7` with white surfaces and 1px hairlines, graphite ink `#111A1C`, teal `#0E7C86` for action, route and focus; petroleum `#072025` only in the landing footer; amber for alerts only.
- Type: **Plus Jakarta Sans** for headings and interface, **JetBrains Mono** for small labels, plates, CT-e/MDF-e keys and numbers (variable fonts from Fontsource, bundled locally).
- Icons: only the **lucide-preact** package (ISC license, included in `node_modules/lucide-preact`); the logo is the lucide Route icon on a teal square — the same drawing as `web/public/favicon.svg`. No hand-made icon set.
- Signature motion: the landing opens with the **truck photo easing into view** and the trip stages (origin → loading → in transit → delivered) as interactive text, with the photo caption following the chosen stage; everything transform/opacity and locked under `prefers-reduced-motion`.

## Stack

Astro + Preact islands (TypeScript) on the front, Hono + `node:sqlite` on the back, Vitest and Playwright. No mandatory external service: email, payments and the fiscal provider are configured by environment variables and, when missing, the operation fails with a clear error — never a demo mode.

## How to run

Requires Node.js 22.5 or newer.

```bash
npm ci
npm run build
npm start          # http://localhost:4173
```

To look around with labeled sample data (optional, never on by default; the seed refuses `NODE_ENV=production`):

```bash
SEED_DEMO=1 npm start
```

## Configuration

Copy `.env.example` and set the process environment:

| Variable | What for |
| --- | --- |
| `PORT`, `DATABASE_PATH`, `APP_URL` | Port, SQLite file and public URL (recovery links). With an https `APP_URL`, the session cookie gets `Secure` |
| `NODE_ENV` | Use `production` only in production; with it, the sample seed refuses to run |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Password recovery and expiration reminders |
| `PIX_KEY`, `PIX_CITY` | Pix billing (copy and paste) |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe checkout and webhook (`/api/webhooks/stripe`) |
| `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET` | Mercado Pago checkout and webhook (`/api/webhooks/mercadopago`) |
| `FISCAL_PROVIDER_URL`, `FISCAL_PROVIDER_TOKEN` | Official CT-e/MDF-e issuance through the provider |

## Verification

```bash
npm run check      # typecheck + lint + format:check
npm test           # Vitest (domain, flow and the cross-screen journey)
npm run test:e2e   # Playwright
npm run screenshots
```
