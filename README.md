# АвтоШкола 55 · ERP

Standalone repository for the AutoSchool 55 CRM/ERP product. It contains the web app, its API routes, PostgreSQL schema, and the generated API packages needed to build and run this product. Other sites from the original workspace, attached source PDFs, local data, and secrets are not included.

## Requirements

- Node.js 24
- pnpm 10 or newer
- PostgreSQL for database mode

## Install and run

```sh
pnpm install --frozen-lockfile
```

Start the API server in one terminal:

```sh
PORT=8080 pnpm --filter @workspace/api-server run dev
```

Start the web app in another terminal:

```sh
PORT=24219 BASE_PATH=/auto-school-55/ pnpm --filter @workspace/auto-school-55 run dev
```

The app also supports local demo mode without PostgreSQL. Demo records stay in the browser and are synthetic.

## Environment

Copy `.env.example` to `.env` and set values for the environment where the server runs. Never commit `.env`.

- `DATABASE_URL` is required for API startup and PostgreSQL mode.
- `ADMIN_PASSWORD` and a `SESSION_SECRET` of at least 32 characters enable the shared staff sign-in.
- Telegram sign-in and notifications stay disabled until Telegram settings are configured.
- `CRON_SECRET` protects reminder and overdue-payment jobs.

Apply the database schema only after reviewing and backing up the target database:

```sh
pnpm --filter @workspace/db run push
```

## Included workflows

- Cadet progress, installment schedule, driving bookings, and QR confirmation.
- A 12-hour cancellation rule enforced by the API.
- Instructor schedule, lesson completion, fuel logs, and payroll totals.
- Methodist exam-readiness register and printable roster.
- Director overview, payment review, and operational metrics.
- PWA shell caching; API data is not cached as offline data.

Payment reports require staff verification. The app does not charge cards or confirm money movement. Production hosting, individual staff identities and permissions, Telegram setup, and legal/security review for personal data hosting require separate configuration. This repository does not claim 152-FZ compliance.

## Checks

```sh
pnpm run typecheck
PORT=24219 BASE_PATH=/auto-school-55/ pnpm --filter @workspace/auto-school-55 run build
```
