# Burger Town Analytics

**Live dashboard:** [`https://your-vercel-deployment-url.vercel.app`](https://burgertown-ba.vercel.app/) (replace after deployment)

Executive sales and operations dashboard for Burger Town's 300,000-row point-of-sale snapshot. It uses Next.js App Router, TypeScript, Tailwind CSS, Recharts, and a read-only embedded SQLite database.

## Local Setup

Prerequisites: Node.js 20.9+, npm, and Python 3.10+.

1. Install the Python ETL dependencies:

   ```powershell
   python -m pip install -r requirements.txt
   ```

2. Build the SQLite snapshot from `data.xlsx`:

   ```powershell
   python scripts/etl.py
   ```

   The command writes `data/pos_data.db` and `data/default_analytics.json`, normalizes the source columns, derives date/hour/revenue fields, creates the query indexes, runs `ANALYZE`, and precomputes the all-data day/month views.

3. Install JavaScript dependencies and start the dashboard:

   ```powershell
   npm install
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000). Run `npm run typecheck` and `npm run build` to validate a production build.

The workbook is intentionally not required at runtime. Keep both generated files in the deployment artifact: the API serves the precomputed unfiltered view immediately and uses SQLite for filtered requests. `next.config.ts` adds both files to the `/api/analytics` serverless function's traced files.

## Architecture & Data Decisions

`data.xlsx` is ingested once by `scripts/etl.py` into `data/pos_data.db`; the ETL also writes compact day/month aggregate payloads for the initial all-data view. Parsing Excel on every dashboard request would repeatedly pay roughly 8–12 seconds of workbook loading and conversion overhead. A hosted database would add network latency, connection-pooling limits, and recurring service/hosting costs for a static 300K-row snapshot. An indexed, local SQLite file keeps filtered analytics self-contained, while the precomputed snapshot avoids rescanning every line for the initial dashboard.

The API opens `better-sqlite3` with `readonly: true` and `query_only = ON`. Filter values are bound parameters; only the `day`/`month` grouping expression is selected from a fixed allowlist. The process keeps a small TTL/LRU response cache, and responses include shared-cache headers. Indexes support date, outlet/date, menu-group/date, and order-type/date predicates.

The API computes aggregate results for KPIs, time series, outlet and category performance, top items, order/payment mix, and hourly distribution. The browser provides bounded date inputs, multi-value filters, trend granularity, item search/sort, CSV export, and filtered-versus-all-time AOV insights.

## Data Assumptions & Trade-offs

- This is a read-only point-in-time snapshot, not a transactional order system. New POS activity requires regenerating and redeploying the database.
- Source rows are line items, not orders. `COUNT(DISTINCT billno)` is used for order counts and AOV; `COUNT(*)` is used for line records.
- Revenue is `price * quantity`. The 8,611 zero-priced `Dip - BBQ` and `Dip - Mayo` rows are complimentary add-ons: they contribute to item quantities and line counts, but not revenue. The dashboard discloses this treatment.
- Item leaderboard unit price uses the maximum observed line price for that item. Revenue is aggregated from line-level price times quantity.
- SQL execution timing is an observed request duration, not a hard latency guarantee; serverless cold starts and platform conditions can exceed the target. Indexing and warm-instance caching reduce repeat-query work.
- `better-sqlite3` is a native Node module. Vercel must build it for its Node runtime; test deployments with the same Node major version used locally.

## Deployment

Import the repository into Vercel, select the Next.js preset, and deploy. Commit `data/pos_data.db` so the tracing include can bundle it with the API route. The workbook is source-only and may remain local if the deployment uses an already-created database; include it in Git only if publication is intended. Set the project Node.js version to 20 or newer. After deployment, replace the live URL placeholder at the top of this README.

## Repository Layout

```text
burger_town_analytics/
├── .gitignore
├── data/
│   ├── default_analytics.json
│   └── pos_data.db
├── scripts/
│   └── etl.py
├── src/
│   ├── app/
│   │   ├── api/analytics/route.ts
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/
│   │   ├── analytics-charts.tsx
│   │   ├── filter-bar.tsx
│   │   └── items-table.tsx
│   └── lib/analytics-types.ts
├── data.xlsx
├── eslint.config.mjs
├── next-env.d.ts
├── next.config.ts
├── package-lock.json
├── package.json
├── postcss.config.mjs
├── README.md
├── requirements.txt
├── tailwind.config.ts
└── tsconfig.json
```

## Suggested Atomic Git Commit Plan

1. `chore: scaffold Next.js analytics application` — package/configuration, Tailwind, and base layout.
2. `data: add repeatable POS workbook ETL` — pandas pipeline and SQLite index generation.
3. `api: add cached read-only SQLite analytics endpoint` — parameterized filters and aggregate response contract.
4. `feat: add interactive Burger Town analytics dashboard` — filters, charts, table, insights, and CSV export.
5. `docs: document setup and analytics assumptions` — local setup, architecture, trade-offs, and deployment notes.

Keep the database and workbook inclusion choice consistent with the dataset's publication/privacy requirements before pushing a public repository.
