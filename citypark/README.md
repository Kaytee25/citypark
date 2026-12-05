# Citypark

Citypark is an early-stage parking-intelligence demo. Drivers can request a rule-based recommendation from clearly labeled sample zones, choose a parking period, and simulate checkout for a selected zone. Officials can verify tokens by plate and record manual occupancy observations to update the demo's short-term estimate.

The public home page presents the wider proposal: camera-based occupancy, arrival-time forecasting, CAIMEX assistance, EcoCash, dispute evidence, and operations reporting. These integrations are not connected in this demo.

## Run locally

Requirements: Node.js 20 or newer. The app has no third-party package dependencies.

```powershell
npm start
```

Open <http://localhost:3000>. Data is stored in `data/citypark.json` and created automatically.

Driver accounts can be created from the driver demo. The local development official/marshal account is:

- Email: `official@citypark.local`
- Password: `CityParkDev!2026`

Change these before any shared use. The official account is created the first time the data file is initialized.

## Demo behavior and settings

The illustrative demo zones use a sample tariff of USD $1.00 per hour and sample capacity, walking-time, and arrival/departure values. An official can enter a manual occupied-bay count; the demo estimate is calculated as current occupancy plus illustrative expected arrivals minus illustrative expected departures, bounded by the zone capacity. This is a deterministic demonstration, not a trained or validated forecasting model. Recommendations use these estimates and walking-time/budget limits; CAIMEX and live mapping are not connected.

Drivers can choose from 1 to 24 hours. Configure the sample hourly price in cents and currency with environment variables:

```powershell
$env:HOURLY_RATE_CENTS = "100"
$env:CURRENCY = "USD"
npm start
```

Checkout is simulated and clearly labeled. No card or EcoCash details are requested or stored, and the app does not collect real payments. Live EcoCash access requires authorized provider credentials and a server-side confirmation integration before a real parking credential can be issued. Camera input, geofencing, forecasting from measured data, CAIMEX, dispute assistance, and operator analytics are not implemented.

## Production notes

This MVP uses a local JSON file and in-memory sign-in sessions. It is intended for local evaluation, not public deployment or enforcement. Before production, use a managed database, durable session storage, HTTPS, account recovery and verification, operational monitoring, backups, and a real payment provider. Set `NODE_ENV=production` and provide an `OFFICIAL_PASSWORD` of at least 10 characters; use a separate, initially empty `DATA_DIR` for a new production installation.

## Tests

```powershell
npm test
```
