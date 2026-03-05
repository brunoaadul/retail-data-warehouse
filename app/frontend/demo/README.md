# Bundled dashboard demo data

`orders_clean.csv` is the cleaned Superstore dataset used to run every dashboard page and API route without a PostgreSQL connection.

When `DATABASE_URL` is unset, the API routes calculate their responses from this file. The dashboard's currency formatter converts the source USD amounts to KES for display. When `DATABASE_URL` is set, the API routes use the PostgreSQL mart views instead.

For Vercel, use `app/frontend` as the project root. `next.config.ts` includes this CSV in the API route output traces so it is available in production serverless functions.
