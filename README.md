# Cravings Hour — Stall & Partner Finance

Stall and partner financial management system for Cravings Hour: partner authentication with login audit logging, partner and ownership management, menu & categories management, itemized customer orders, sales, purchases (with sub-items), expenses, cash and bank opening balances & transfers, daily closing, sharing periods, set-asides, partner advances, distributions, interactive charts, reports, partner statements, profit and loss estimates, settings, and audit history.

## Stack

- Frontend: React 19, TypeScript, Vite, Tailwind CSS v4, React Router, TanStack Query
- Backend: Node.js, Express 5, TypeScript, Mongoose
- Database: MongoDB Atlas (requires a replica set for transactions)

## Setup

1. Copy `.env.example` to `.env` in the repository root.
2. Fill in your MongoDB Atlas connection string, a long random `JWT_SECRET`, and change `REGISTRATION_CODE`.
3. Install dependencies:

   ```powershell
   npm install
   npm --prefix server install
   npm --prefix client install
   ```

4. Start both apps:

   ```powershell
   npm run dev
   ```

   API: `http://localhost:4000` · Web app: `http://localhost:5173`

   The Vite dev server proxies `/api` to the API, so no browser CORS setup is needed locally.

## First sign-in

Use **Register the first partner** on the login screen with the `REGISTRATION_CODE` from your `.env`. All accounts share the single `partner` role. Additional partner accounts can be created from **Partners → Add partner → Create a login account**.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs API and web app together |
| `npm run build` | Type-checks and builds both apps |
| `npm run typecheck` | Type-checks both apps |
| `npm test` | Runs backend unit tests |

## Implemented API

Auth: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` (cookie session)

Partners: `GET /api/partners`, `POST /api/partners`, `GET /api/partners/:id`, `PATCH /api/partners/:id`, `PATCH /api/partners/:id/status`

Ownership: `GET /api/ownership`, `GET /api/ownership/history`, `POST /api/ownership`

Transactions: `GET /api/transactions`, `GET /api/transactions/summary`, `POST /api/transactions`, `PATCH /api/transactions/:id`, `PATCH /api/transactions/:id/void`

Cash & Bank: `GET /api/cash-bank`, `GET /api/cash-bank/movements`, `PATCH /api/cash-bank/accounts/:key/opening-balance`, `POST /api/cash-bank/transfers`, `PATCH /api/cash-bank/transfers/:id/void`

Menu: `GET /api/menu`, `POST /api/menu/categories`, `PATCH /api/menu/categories/:id`, `POST /api/menu/products`, `PATCH /api/menu/products/:id`

Customer Orders: `GET /api/orders`, `POST /api/orders`, `PATCH /api/orders/:id/void`

Sharing: `GET /api/sharing/overview`, `GET /api/sharing/periods`, `POST /api/sharing/periods`, `POST /api/sharing/periods/:id/close`, `GET /api/sharing/set-asides`, `POST /api/sharing/set-asides`, `PATCH /api/sharing/set-asides/:id/void`

Advances: `GET /api/advances/overview`, `GET /api/advances`, `POST /api/advances`, `PATCH /api/advances/:id/void`

Distributions: `GET /api/distributions/preview`, `GET /api/distributions/overview`, `GET /api/distributions`, `POST /api/distributions`, `POST /api/distributions/:id/confirm`, `PATCH /api/distributions/:id/void`

Closing: `GET /api/closing/preview`, `GET /api/closing`, `GET /api/closing/list`, `POST /api/closing`, `POST /api/closing/:id/confirm`

Reports: `GET /api/reports/overview`, `GET /api/reports/profit-loss`, `GET /api/reports/partners/:id/statement`

Settings: `GET /api/settings`, `PATCH /api/settings/profile`, `POST /api/settings/password`

Audit: `GET /api/audit` · Health: `GET /api/health`

## Financial safety rules already in place

- Ownership is stored in dated periods; the total must be exactly 100% before activation.
- Only one ownership period can be active (partial unique index).
- Ownership activation, partner creation and partner deactivation run inside MongoDB transactions.
- Deactivating a partner also disables their login account and preserves historical records.
- Sensitive changes require an explicit `confirm: true` flag and a reason from the UI.
- Every partner creation, update, status change and ownership change writes an audit entry with actor, time and before/after values.
- Percentages use basis points and all money fields use integer paise, avoiding floating-point drift.
- Cash and UPI splits must add up exactly to the recorded total.
- Sales credit cash/UPI balances; purchases and expenses debit them; transfers move money between cash, UPI and bank.
- Every create, edit and void checks that no account balance falls below zero.
- Voided entries stay in history, are excluded from balances and totals, and require a reason.
- A sharing period copies the active ownership percentages so historical distributions do not change when ownership changes later.
- Set-asides move money from stall cash or UPI into a reserved sharing account; only recorded entries affect balances.
- Advances debit the sharing fund and reduce the partner’s remaining distribution; over-advances are highlighted.
- Distributions are saved as drafts, then confirmed before they debit sharing and credit the selected payout account.
- A verified partner share is calculated with basis points and the rounding remainder is assigned to the final partner so the total matches the set-aside amount.
- A sharing period can only be closed when its reserved balance is zero.
- Daily closings store expected end-of-day balances, actual counted balances and variance by account; confirmed closings are locked.
- Reports ignore void transactions and count only confirmed financial movements.
- Weekly reports use Monday-to-Sunday ranges; monthly reports use calendar months; custom ranges require both dates.
- Profit and loss is a simplified estimate of recorded sales minus purchases and operating expenses, not a tax or inventory valuation statement.
- Partner statements use the ownership snapshot stored on each sharing period, so later ownership changes do not rewrite past statements.
- CSV and Excel exports are generated locally from the same report payload; PDF export uses the browser print dialog for a clean printable report.

## Data model notes

Collections created so far: `users`, `partners`, `ownershipperiods`, `auditlogs`, `transactions`, `transfers`, `accounts`, `sharingperiods`, `setasides`, `advances`, `distributions`, `dailyclosings`. Accounts are seeded as `cash`, `upi`, `bank` and `sharing`; balances are derived from opening balances plus recorded ledger activity. The sharing account is reserved money and is excluded from the Cash & Bank “total available” figure. Reports and profit/loss are derived views over these collections; no new report collections are stored. PWA support remains planned for a later phase.

## Production notes

- Set `NODE_ENV=production`, `COOKIE_SECURE=true`, and a strong `JWT_SECRET`.
- Set `CLIENT_ORIGIN` to the deployed web origin for credentialed cross-origin requests.
- MongoDB Atlas clusters support the transactions used here; standalone MongoDB does not.
- Serve the API over HTTPS and keep `.env` out of version control.
