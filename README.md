# WHO IS RICH

Luxury economic simulation for Telegram Mini App. Black-and-gold visual identity.

## Current milestone
A mobile-first playable foundation with a React client, TypeScript/Express API, PostgreSQL schema, and Telegram bot integration scaffold.

## Requirements
- Node.js 20+
- PostgreSQL 15+
- Telegram bot token (optional for local web preview)

## Setup
1. Copy `.env.example` to `.env` and fill in the values.
2. Install dependencies: `npm install`
3. Start development: `npm run dev`
4. Open the Vite URL shown in the terminal.

The client uses a clearly marked local demo session when Telegram WebApp init data is unavailable. Demo balances are not real money and have no cash value.

## Environment
See `.env.example`. Never commit real tokens or secrets.

## Economy safety
All balances and game actions must be validated server-side. The database ledger is the source of truth; clients must never submit a new balance. Production money movement must use atomic database transactions and idempotency keys.

## Planned next
- Persist player profiles, ledger entries, businesses and assets in PostgreSQL.
- Validate Telegram WebApp initData on the server.
- Add business purchase/upgrade transactions and passive income accrual.
- Add bot commands and Mini App launch button.
