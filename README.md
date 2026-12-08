# Burger Town Analytics

**Live dashboard:** [https://burgertown-ba.vercel.app/](https://burgertown-ba.vercel.app/)

An executive sales and operations dashboard for Burger Town's point-of-sale data: 300,000 line-item records covering 110,478 distinct orders from 17 Jun 2025 to 16 Jun 2026. It is built with Next.js (App Router), TypeScript, Tailwind CSS, Recharts and a read-only embedded SQLite database.

## Features

- **KPIs:** total revenue, total orders, line records, items sold and average order value (AOV).
- **Visualizations:** revenue and order trend (area, daily or monthly), outlet performance (bar), order-type and payment-mix (donut), hourly order distribution (bar), menu category revenue (bar) and a top-items table.
- **Filters:** date range, outlet, menu category, order type and settlement, all multi-select, plus daily/monthly trend granularity.
- **Automated insights:** leading outlet, top category, busiest hour, and filtered AOV compared with the all-time baseline.
- **Export:** download the current filtered view as CSV.
- **Responsive layout** for desktop and mobile.

## Tech Stack

| Layer | Choice |
|---|---|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS |
| Charts | Recharts |
| Backend | Next.js Route Handler (Node.js runtime) |
| Database | SQLite via `better-sqlite3` (read-only) |
| ETL | Python (pandas, openpyxl) |
| Hosting | Vercel |

## Local Setup

Prerequisites: Node.js 20.9+, npm and Python 3.10+.

1. Install the Python ETL dependencies:

   ```bash
   python -m pip install -r requirements.txt
   ```

2. Build the SQLite snapshot from `data.xlsx`:

   ```bash
   python scripts/etl.py
   ```

   This writes `data/pos_data.db` and `data/default_analytics.json`. It normalizes column names, derives date, month, hour and revenue fields, creates the query indexes, runs `ANALYZE`, and precomputes the all-data day and month views.

   The generated files are already committed, so you can skip steps 1 and 2 unless you want to rebuild from the workbook.

3. Install JavaScript dependencies and start the dashboard:

   ```bash
   npm install
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000).

Validate a production build with `npm run typecheck` and `npm run build`.

## Architecture & Data Decisions

```text
data.xlsx ──► scripts/etl.py ──► data/pos_data.db (indexed SQLite)
                         └─────► data/default_analytics.json (precomputed all-data view)

Browser ──► /api/analytics?filters… ──► default JSON (no filters)  or  SQLite (filtered)
```

**Approach.** The Excel workbook is ingested once by `scripts/etl.py` into an indexed SQLite file. The workbook is not needed at runtime.

**Why not read the Excel file directly?** Loading and converting the workbook takes roughly 8–12 seconds, and doing that on every dashboard request would make the app unusable.

**Why SQLite instead of a hosted database?** The data is a static 300K-row snapshot. A hosted database (PostgreSQL, MySQL) would add network latency, connection-pool limits and recurring cost without any benefit for read-only analytics. An embedded SQLite file ships with the deployment, has no external dependencies and answers indexed aggregate queries in milliseconds.

**Why precompute the default view?** Most visits start with no filters. The ETL stores that payload (daily and monthly) as JSON, so the first load needs no database scan at all. Filtered requests fall through to SQLite.

**Query layer.**
- The API opens the database with `readonly: true` and `query_only = ON`.
- Filter values are bound parameters. Only the daily/monthly grouping column is chosen, from a fixed allowlist, so there is no SQL injection surface.
- Filter values are validated against the known option lists before use. Date ranges are clamped to the data bounds.
- Indexes cover date, outlet + date, menu group + date, and order type + date.
- The server keeps a small LRU/TTL response cache (48 entries, 60 s), and responses carry `s-maxage` and `stale-while-revalidate` headers.

**Client.** Filter changes are debounced (140 ms) and in-flight requests are aborted when a newer one starts, so the UI stays responsive while users adjust filters.

## Data Assumptions & Trade-offs

- **Line items vs orders.** Each row is a line item. Order counts and AOV use `COUNT(DISTINCT billno)`. "Line records" uses `COUNT(*)`.
- **Revenue** is `price × quantity` per line, summed.
- **Complimentary items.** 8,611 rows for `Dip - BBQ` and `Dip - Mayo` have a price of zero. They count toward units and line records but add no revenue. The dashboard states this in the UI.
- **Item unit price.** The top-items table shows the maximum observed price for each item. Revenue is always summed from line-level values.
- **Snapshot, not live data.** The database is a point-in-time snapshot. New POS activity requires re-running the ETL and redeploying.
- **Serverless caveats.** The response cache lives in memory per instance, so cold starts and separate instances do not share it. Query timing shown in the UI is an observed value, not a guarantee.
- **Native module.** `better-sqlite3` is a native Node module, so deployments must build it for the platform's Node runtime (Node 20+).
- **Single brand.** The dataset contains one brand, so brand is not offered as a filter.

## Performance

- The unfiltered dashboard is served from precomputed JSON with no database scan.
- Filtered queries run against indexed columns in a memory-mapped, read-only SQLite file.
- Repeated queries are served from the response cache.
- The header badge shows "Precomputed" for the default view and the measured SQL time for filtered views.

## Deployment

Deployed on Vercel with the Next.js preset.

- `next.config.ts` lists `better-sqlite3` as an external package and uses `outputFileTracingIncludes` to bundle `data/pos_data.db` and `data/default_analytics.json` into the `/api/analytics` serverless function.
- Both generated data files are committed to the repository so Vercel can package them.
- Set the project's Node.js version to 20 or newer.

## Repository Layout

```text
burgtown-analytics/
├── data/
│   ├── default_analytics.json   # precomputed all-data day/month payloads
│   └── pos_data.db              # indexed SQLite snapshot
├── scripts/
│   └── etl.py                   # Excel → SQLite + snapshot generator
├── src/
│   ├── app/
│   │   ├── api/analytics/route.ts   # cached, parameterized analytics endpoint
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx                 # dashboard page
│   ├── components/
│   │   ├── analytics-charts.tsx
│   │   ├── filter-bar.tsx
│   │   └── items-table.tsx
│   └── lib/analytics-types.ts
├── data.xlsx                    # source workbook
├── requirements.txt
├── package.json
└── README.md
```

## Possible Next Steps

- Move to a hosted database (e.g. PostgreSQL) with an incremental ETL if the data becomes live rather than a snapshot.
- Add authentication and per-outlet access control.
- Add automated tests for the aggregate queries and a scheduled job to refresh the snapshot.
- Add AI-generated narrative insights on top of the aggregates.
