# Doorbook

A rental manager for landlords. Properties, tenants, rent, bills, expenses and repairs in one place, with a separate login for each tenant.

Built with React, Express, MongoDB and Node.js.

## Run it on your computer

You need Node.js 20 or newer, and MongoDB (installed locally, or a free MongoDB Atlas database).

**1. Backend**

```
cd backend
npm install
```

Copy `.env.example` to `.env` and fill in two values:

- `MONGO_URI`: your MongoDB address. The one in the file works for a local MongoDB.
- `JWT_SECRET`: a long random text. Make one with
  `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

Then:

```
npm run seed     (optional, adds demo data)
npm run dev
```

**2. Frontend**, in a second terminal

```
cd frontend
npm install
npm run dev
```

Open http://localhost:5173

## Demo logins

After `npm run seed`:

| Who | Email | Password |
| --- | --- | --- |
| Landlord | landlord@doorbook.demo | demo1234 |
| Tenant | tenant@doorbook.demo | demo1234 |

Running the seed again replaces only the demo account.

## What it does

**Landlord**

- Home: what was collected this month, and every unit as a door: green is paid, amber is due, red is late.
- Properties: a new building's units are made from its number of floors and flats. Each property is shown floor by floor.
- Tenants: lease, deposit, bills, payments, printable statement, planned rent changes, and move-out with a deposit settlement.
- Rent: made automatically on the 1st of each month, with fixed extras such as a service charge.
- Bills: bill a whole property at once from meter readings, by splitting one total, or by typing amounts.
- Payments: numbered receipts to print or send on WhatsApp.
- Repairs: photos, messages, worker, visit date and cost. The cost becomes your expense or a bill for the tenant.
- Expenses: unpaid bills, and bills that repeat every month.
- Notices, reports, CSV exports, search, notifications, dark mode.

**Tenant** (joins with a link from the landlord)

- Sees bills, receipts, notices, lease terms and how to pay.
- Says "I have paid". It counts once the landlord confirms it.
- Asks for repairs with photos and follows what happens.

## How the money works

- A payment goes to the bill it was recorded for, then to the oldest unpaid bill. Anything left is kept as credit for the next bill.
- The first month can be billed by the day, and so can the last.
- Rent keeps being billed after the lease end date until the tenant is moved out.
- Rent and repeating bills are made the first time anyone opens the app that day, so no scheduler is needed.
- At move-out, rent paid ahead is given back together with the deposit.
- Someone who never moved in can be taken off with Cancel move-in. Their rent is removed and the home is free again.
- A late fee can be turned on in Settings. It is off at first.

The rules are in `backend/utils/billing.js`.

## Good to know

- Payments are recorded, not charged. There is no payment gateway.
- WhatsApp buttons open a ready-written message. Nothing is sent by itself.
- Password reset emails need the SMTP values in `backend/.env`. Until then, the link is printed in the backend terminal.
- Repair photos are stored in MongoDB.

## Put it online

- **Backend** (for example Render): root folder `backend`, build `npm install`, start `npm start`. Set `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL` (the frontend address) and `NODE_ENV=production`.
- **Frontend** (for example Vercel): root folder `frontend`. Set `VITE_API_URL` to the backend address followed by `/api`.
