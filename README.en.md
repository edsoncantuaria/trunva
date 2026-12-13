# Trunva

Carrier: fleet, drivers, loads and trips under control, with CT-e/MDF-e, freight, costs and margin in one operation.

[English](README.en.md) · [Español](README.es.md) · [Português](README.pt-BR.md)

![Deep cobalt landing with trip route, CT-e/MDF-e strip and margin equation](capturas/landing-1440.png)
![Trips with detail, timeline and deep cobalt sidebar](capturas/viagens-1440.png)
![Vehicles and maintenance](capturas/veiculos-1440.png)
![Finances: freight, billing and costs](capturas/financeiro-1440.png)
![Report by vehicle and driver](capturas/relatorio-1440.png)

## Features

- **Vehicles** with photo, plate (validated), type, capacity in kg/m³, odometer, licensing and insurance with expiration alerts, and preventive/corrective **maintenance** with cost and next due by km or date.
- **Drivers** with photo, license (category and expiration alert) and contact; a driver with an expired license is never assigned.
- **Clients/shippers** with logo and contact, and **loads** with origin/destination, weight, volume, cargo value, deadline and photo.
- **Trips** allocating vehicle, driver and loads (capacity checked), status planned → loading → in transit → delivered (or incident), a tracking **timeline**, incidents with photo and **proof of delivery** with photo and receiver.
- **CT-e and MDF-e** recorded with a validated 44-digit access key, number, series, issuer, taker, values and taxes, linked to the trip. **Official issuance only happens through the configured provider** (`FISCAL_PROVIDER_URL`); without it, the document is only recorded and issuance fails with a clear error — authorization is never faked.
- **Freight** from the table (base + per km + per kg, with minimum), client billing with **partial payments and 1–12 installments** via Pix, Stripe or Mercado Pago (signed webhooks), **trip costs** (fuel, tolls, daily allowance) and **margin** per trip.
- **Report** of trips, freight, costs and margin by period, vehicle and driver, with on-time deliveries.
- **Plans** limiting vehicles and users, email reminders (SMTP) for expiring licenses, documents and maintenance.
- Interface in Portuguese, English and Spanish, with owned components (no visible native UI) and a mobile bottom bar.

## Stack

Astro + Preact islands (TypeScript) on the front, Hono + `node:sqlite` on the back, Vitest and Playwright. No mandatory external service: email, payments and the fiscal provider are configured by environment variables and, when missing, the operation fails with a clear error — never a demo mode.

## How to run

Requires Node.js 22.5 or newer.

```bash
npm ci
npm run build
npm start          # http://localhost:4173
```

Optional labeled sample data (never on by default): `SEED_DEMO=1 npm start`.

## Configuration

Copy `.env.example` and set in the process environment: `PORT`, `DATABASE_PATH`, `APP_URL`, `SMTP_*`, `PIX_KEY`/`PIX_CITY`, `STRIPE_*`, `MERCADOPAGO_*`, `FISCAL_PROVIDER_URL`/`FISCAL_PROVIDER_TOKEN`.

## Verification

```bash
npm run check
npm test
npm run test:e2e
npm run screenshots
```
