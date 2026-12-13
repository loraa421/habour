# Harbor Demo Bank (Stage 1)

DEMO ONLY: fake data, no real money, no real personal information. Do not enter real SSNs or IDs.

## Run it
Needs Node 18+ (no npm install required).

    npm start        # then open http://localhost:3000

## Demo logins
| Portal | Username | Password |
|---|---|---|
| Customer (Log in) | alex | Alex@123 |
| Staff (landing page > Staff login) | subadmin | Sub@123 |
| Staff | superadmin | Super@123 |

Change these before sharing the link publicly.

## Deploy free
This is a Node server (not a static site), so use Render, Railway or Fly.io:
1. Push this folder to GitHub.
2. Render: New > Web Service > connect repo. Build command: (blank). Start command: `npm start`.
Free hosts sleep when idle and may reset the data file, so open it a few minutes before presenting.

## What is in Stage 1
- Landing page, customer sign-up/login, separate staff portal
- Customer: hello header, checking and savings with hide/show eye, ACH and wire (fees from settings),
  crypto button (KYC pop-up first, then buy/sell with fee), bank and crypto activity kept separate
- Account freeze with custom heading/title/message (supports **bold** and [links](https://...)); pop-up on any outgoing action
- Sub-admin: separate KYC / bank transfer / crypto queues, add/edit/deactivate/delete users, add/subtract money,
  edit transactions, freeze; sees ONLY their own customers
- Super admin: everything, all customers grouped by sub-admin, create sub-admins, access timer
  (1/3/6/12 months, deactivate, reactivate, enforced on every request), fees, audit log

## Not yet built (Stage 2)
Virtual cards, bill pay, check deposit, pay a person, loans, fixed deposit, support tickets, messages/notifications,
freeze message templates, per-module permissions.

## Before any real launch
Remove transaction editing; replace data/db.json with PostgreSQL and an append-only ledger; add MFA, rate limiting,
HTTPS-only cookies; integrate a licensed BaaS, KYC vendor and crypto provider.
