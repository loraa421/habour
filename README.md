# Harbor Bank (test environment)

Sample data only. Use fake names and sample ID images. No real money moves.

## Run on your computer
Needs Node 18+ (no npm install). Run `npm start`, then open http://localhost:3000

## Demo logins
| Where | Username | Password |
|---|---|---|
| Customer (Log in) | alex | Alex@123 |
| Staff login (link at the bottom of the home page) | subadmin | Sub@123 |
| Staff login | superadmin | Super@123 |
Change these (profile menu > Change password) before sharing the link.

## Change the texts, name, color, banner and footer
Open `public/config.js` in Notepad and edit the values: bank name, logo, tagline, color, banner (leave "" to hide it),
footer and routing number. Save, re-upload to GitHub, and Render redeploys automatically.

## Deploy free
GitHub (upload the files) > Render Web Service: Build `npm install`, Start `npm start`, Free instance.
Free hosts sleep when idle and wipe local files on restart. To keep data, set a `DATABASE_URL` environment variable
(free Supabase or Neon Postgres). Look for "Using Postgres storage" in the Render logs. (Written but not testable offline.)

## Features
Customer: dashboard with account numbers, hide/show balances, paged and searchable activity, ACH push and pull with
external accounts, wires, pay a person, bill pay, check deposit, virtual card, loans with schedule, fixed deposits,
support tickets, messages, profile menu (edit profile, change password, external accounts).
Crypto (after KYC approval with ID front/back upload): fund from checking, withdraw to checking, convert between
USD/BTC/ETH/USDT/SOL, send crypto (staff approval), receive addresses, crypto-only activity.
Staff: queues for KYC (with ID images), bank transfers, crypto, check deposits, loans, tickets; add/edit/deactivate/delete
users; add/subtract money and crypto; edit transactions; import transaction history from CSV (backdated, history-only
or applied to balances); freeze with a custom message and templates; block cards; send messages.
Sub-admins see only their own customers. Super admin: all customers grouped by sub-admin, sub-admin access timers,
per-area permissions, fees, crypto prices, audit log, payment confirmation for new sub-admins.

## Automatic cleanup
Settings > "Remove unactivated accounts after (hours)". Default 24; 0 turns it off. A customer is activated when money is
credited to them. A self-registered sub-admin is activated when the Super Admin confirms their payment.

## Sub-admin self sign-up
Staff login > "Become a sub-admin". They create an account and see your payment instructions (set in Settings). You confirm
payment in the Sub-Admins tab. Automatic crypto-gateway checkout needs your gateway account and API keys; not included.

## Before any real launch
Real banking needs a licensed partner. Replace data/db.json with PostgreSQL and an append-only ledger, add MFA, rate limiting,
HTTPS-only cookies, encryption for stored ID images, and real KYC, payment and crypto providers.
