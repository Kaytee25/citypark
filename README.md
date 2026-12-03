# Citypark

Citypark is an early-stage web MVP and partner-facing concept for city parking prepayment. Its public home page introduces the workflow and pilot considerations for municipalities, parking operators, private venues, and campuses. Drivers can create an account, choose a plate and parking duration, and receive a time-limited token; officials sign in separately and check a plate's current validity.

## Run locally

Requirements: Node.js 20 or newer. The app has no third-party package dependencies.

```powershell
npm start
```

Open <http://localhost:3000>. Data is stored in `data/citypark.json` and created automatically.

Driver accounts can be created from the sign-in page. The local development official account is:

- Email: `official@citypark.local`
- Password: `CityParkDev!2026`

Change these before any shared use. The official account is created the first time the data file is initialized.

## Parking and payment settings

The default tariff is USD $1.00 per hour. Drivers can choose from 1 to 24 hours; the server calculates the amount. Configure the hourly price in cents and currency with environment variables:

```powershell
$env:HOURLY_RATE_CENTS = "100"
$env:CURRENCY = "USD"
npm start
```

Payments are simulated and clearly labeled as sandbox. No card details are requested or stored, and this app does not collect real payments. A real payment integration needs a merchant account and a provider such as Stripe, Flutterwave, or Paystack. Payment confirmation must be verified by the server through the provider before issuing a real parking token.

## Production notes

This MVP uses a local JSON file and in-memory sign-in sessions. It is intended for local evaluation, not public deployment or enforcement. Before production, use a managed database, durable session storage, HTTPS, account recovery and verification, operational monitoring, backups, and a real payment provider. Set `NODE_ENV=production` and provide an `OFFICIAL_PASSWORD` of at least 10 characters; use a separate, initially empty `DATA_DIR` for a new production installation.

## Tests

```powershell
npm test
```
