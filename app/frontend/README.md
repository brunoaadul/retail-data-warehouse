# Retail Data Warehouse Dashboard

Next.js retail analytics dashboard. It runs in demo mode from the bundled dataset by default, or can connect to the PostgreSQL warehouse hosted on Neon.

## Architecture

```text
Bundled demo dataset or PostgreSQL marts/views
        -> Next.js API routes
        -> React dashboard pages
        -> Vercel
```

The browser never connects to PostgreSQL directly. Dashboard pages consume JSON from API routes under `app/api/*`.

## Pages

- `/dashboard` - executive overview
- `/dashboard/sales` - sales trends, market revenue, order priority
- `/dashboard/customers` - top customers, segment mix, regional performance
- `/dashboard/products` - category, sub-category, margin, and top product analysis
- `/dashboard/time` - annual, quarterly, monthly, and seasonality analysis
- `/dashboard/insights` - narrative business findings

## API Routes

- `/api/overview`
- `/api/sales`
- `/api/customers`
- `/api/products`
- `/api/time`
- `/api/categories`
- `/api/regions`

When `DATABASE_URL` is configured, API routes query the `marts.vw_*` views. Without it, the routes serve the demo dataset in `demo/orders_clean.csv`.

## Local Development

For live database mode, create `.env.local`:

```bash
DATABASE_URL=your_neon_postgres_connection_string
```

Install dependencies and run the app (no database configuration is required for demo mode):

```bash
npm install
npm run dev
```

Open `http://localhost:3000/dashboard`.

## Deploy the demo to Vercel

1. Import `brunoaadul/retail-data-warehouse` into Vercel.
2. Set the project **Root Directory** to `app/frontend`.
3. Keep `DATABASE_URL` unset to use the bundled demo dataset. Add it only if you want to connect a live PostgreSQL warehouse.
4. Vercel uses `vercel.json` to select Next.js, install with `npm ci`, and build with `npm run build`.
5. Deploy. The dashboard is served at `/dashboard`.

The CSV is included in the API route output traces, so demo mode does not depend on files outside the frontend project or on a database.

## Verification

```bash
npm run lint
npm run build
```
