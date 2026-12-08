import Database from "better-sqlite3";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { AnalyticsPayload, Filters } from "@/lib/analytics-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Row = Record<string, string | number | null>;
type CacheEntry = { value: AnalyticsPayload; expiresAt: number };
type ReferenceData = {
  bounds: { min: string; max: string };
  options: { outlets: string[]; groups: string[]; orderTypes: string[]; settlements: string[] };
  baseline: { revenue: number; orders: number; aov: number };
};

const CACHE_LIMIT = 48;
const CACHE_TTL_MS = 60_000;
const cache = new Map<string, CacheEntry>();
let database: Database.Database | undefined;
let referenceData: ReferenceData | undefined;
let defaultPayloads: { day: AnalyticsPayload; month: AnalyticsPayload } | undefined;

function getDatabase() {
  if (!database) {
    database = new Database(path.join(process.cwd(), "data", "pos_data.db"), {
      readonly: true,
      fileMustExist: true,
    });
    database.pragma("query_only = ON");
    database.pragma("temp_store = MEMORY");
    database.pragma("cache_size = -32000");
    database.pragma("mmap_size = 268435456");
  }
  return database;
}

function getDefaultPayloads() {
  if (!defaultPayloads) {
    defaultPayloads = JSON.parse(
      readFileSync(path.join(process.cwd(), "data", "default_analytics.json"), "utf8"),
    ) as { day: AnalyticsPayload; month: AnalyticsPayload };
  }
  return defaultPayloads;
}

function parseList(value: string | null) {
  return value?.split(",").map((item) => item.trim()).filter(Boolean) ?? [];
}

function normalizeList(requested: string[], allowed: string[]) {
  const allowedSet = new Set(allowed);
  return [...new Set(requested.filter((item) => allowedSet.has(item)))].sort();
}

function makeWhere(filters: Filters) {
  const clauses = ["order_date >= ?", "order_date <= ?"];
  const params: (string | number)[] = [filters.startDate, filters.endDate];
  const groups: [string, string[]][] = [
    ["outlet_name", filters.outlets],
    ["menu_group", filters.groups],
    ["order_type", filters.orderTypes],
    ["settlement", filters.settlements],
  ];

  for (const [column, values] of groups) {
    if (values.length) {
      clauses.push(`${column} IN (${values.map(() => "?").join(",")})`);
      params.push(...values);
    }
  }
  return { sql: clauses.join(" AND "), params };
}

function rows(db: Database.Database, sql: string, params: (string | number)[] = []) {
  return db.prepare(sql).all(...params) as Row[];
}

function number(value: string | number | null | undefined) {
  return Number(value ?? 0);
}

function getReferenceData(): ReferenceData {
  if (referenceData) return referenceData;

  const snapshot = getDefaultPayloads().day;
  const options = {
    outlets: snapshot.options.outlets,
    groups: snapshot.options.groups,
    orderTypes: snapshot.options.orderTypes,
    settlements: snapshot.options.settlements,
  };
  referenceData = { bounds: snapshot.options.dateBounds, options, baseline: snapshot.baseline };
  return referenceData;
}

function createPayload(db: Database.Database, search: URLSearchParams): AnalyticsPayload {
  const start = performance.now();
  const reference = getReferenceData();
  const { bounds } = reference;
  const optionValues = reference.options;
  const startDate = search.get("startDate") || bounds.min;
  const endDate = search.get("endDate") || bounds.max;
  const granularity = search.get("granularity") === "month" ? "month" : "day";
  const filters: Filters = {
    startDate: startDate < bounds.min ? bounds.min : startDate > bounds.max ? bounds.max : startDate,
    endDate: endDate > bounds.max ? bounds.max : endDate < bounds.min ? bounds.min : endDate,
    outlets: normalizeList(parseList(search.get("outlet")), optionValues.outlets),
    groups: normalizeList(parseList(search.get("group")), optionValues.groups),
    orderTypes: normalizeList(parseList(search.get("orderType")), optionValues.orderTypes),
    settlements: normalizeList(parseList(search.get("settlement")), optionValues.settlements),
  };

  if (filters.startDate > filters.endDate) {
    [filters.startDate, filters.endDate] = [filters.endDate, filters.startDate];
  }

  const { sql: where, params } = makeWhere(filters);
  const kpi = rows(
    db,
    `SELECT COUNT(*) AS totalRecords, COALESCE(SUM(line_revenue), 0) AS totalRevenue,
       COUNT(DISTINCT billno) AS totalOrders, COALESCE(SUM(quantity), 0) AS totalItemsSold
     FROM pos_lines WHERE ${where}`,
    params,
  )[0];
  const totalRevenue = number(kpi.totalRevenue);
  const totalOrders = number(kpi.totalOrders);
  const periodColumn = granularity === "month" ? "order_month" : "order_date";
  const trendRows = rows(
    db,
    `SELECT ${periodColumn} AS period, SUM(line_revenue) AS revenue, COUNT(DISTINCT billno) AS orders
     FROM pos_lines WHERE ${where} GROUP BY ${periodColumn} ORDER BY ${periodColumn}`,
    params,
  );
  const outletRows = rows(
    db,
    `SELECT outlet_name AS outletName, SUM(line_revenue) AS revenue,
       COUNT(DISTINCT billno) AS orders FROM pos_lines WHERE ${where}
     GROUP BY outlet_name ORDER BY revenue DESC`,
    params,
  );
  const categoryRows = rows(
    db,
    `SELECT menu_group AS menuGroup, SUM(line_revenue) AS revenue, SUM(quantity) AS quantity
     FROM pos_lines WHERE ${where} GROUP BY menu_group ORDER BY revenue DESC`,
    params,
  );
  const itemRows = rows(
    db,
    `SELECT item, menu_group AS menuGroup, SUM(line_revenue) AS revenue, SUM(quantity) AS quantity,
       MAX(price) AS unitPrice FROM pos_lines WHERE ${where}
     GROUP BY item, menu_group ORDER BY revenue DESC, quantity DESC LIMIT 15`,
    params,
  );
  const orderTypeRows = rows(
    db,
    `SELECT order_type AS name, SUM(line_revenue) AS revenue, COUNT(DISTINCT billno) AS orders
     FROM pos_lines WHERE ${where} GROUP BY order_type ORDER BY revenue DESC`,
    params,
  );
  const settlementRows = rows(
    db,
    `SELECT settlement AS name, SUM(line_revenue) AS revenue, COUNT(DISTINCT billno) AS orders
     FROM pos_lines WHERE ${where} GROUP BY settlement ORDER BY revenue DESC`,
    params,
  );
  const hourlyRows = rows(
    db,
    `SELECT order_hour AS hour, SUM(line_revenue) AS revenue, COUNT(DISTINCT billno) AS orders
     FROM pos_lines WHERE ${where} GROUP BY order_hour ORDER BY order_hour`,
    params,
  );

  const shareRows = (source: Row[]) => source.map((row) => ({
    name: String(row.name),
    revenue: number(row.revenue),
    orders: number(row.orders),
    orderShare: totalOrders ? number(row.orders) / totalOrders : 0,
  }));

  return {
    options: { dateBounds: { min: bounds.min, max: bounds.max }, ...optionValues },
    appliedFilters: filters,
    kpis: {
      totalRecords: number(kpi.totalRecords),
      totalRevenue,
      totalOrders,
      totalItemsSold: number(kpi.totalItemsSold),
      aov: totalOrders ? totalRevenue / totalOrders : 0,
    },
    baseline: reference.baseline,
    trend: trendRows.map((row) => ({ period: String(row.period), revenue: number(row.revenue), orders: number(row.orders) })),
    outlets: outletRows.map((row) => {
      const revenue = number(row.revenue);
      const orders = number(row.orders);
      return { outletName: String(row.outletName), revenue, orders, aov: orders ? revenue / orders : 0 };
    }),
    categories: categoryRows.map((row) => ({
      menuGroup: String(row.menuGroup), revenue: number(row.revenue), quantity: number(row.quantity),
    })),
    topItems: itemRows.map((row) => ({
      item: String(row.item), menuGroup: String(row.menuGroup), revenue: number(row.revenue),
      quantity: number(row.quantity), unitPrice: number(row.unitPrice),
    })),
    orderTypes: shareRows(orderTypeRows),
    settlements: shareRows(settlementRows),
    hourly: hourlyRows.map((row) => ({ hour: number(row.hour), revenue: number(row.revenue), orders: number(row.orders) })),
    executionMs: Math.round((performance.now() - start) * 100) / 100,
    queryMode: "sql",
  };
}

function cacheKey(search: URLSearchParams) {
  return [...search.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => `${key}=${value}`).join("&");
}

export async function GET(request: Request) {
  try {
    const search = new URL(request.url).searchParams;
    const key = cacheKey(search);
    const cached = cache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      cache.delete(key);
      cache.set(key, cached);
      return Response.json(cached.value, {
        headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300", "X-Analytics-Cache": "HIT" },
      });
    }

    const defaultPayload = getDefaultPayloads().day;
    const hasDimensionFilters = ["outlet", "group", "orderType", "settlement"]
      .some((keyName) => parseList(search.get(keyName)).length > 0);
    const matchesFullRange =
      (!search.get("startDate") || search.get("startDate") === defaultPayload.options.dateBounds.min) &&
      (!search.get("endDate") || search.get("endDate") === defaultPayload.options.dateBounds.max);
    const payload = !hasDimensionFilters && matchesFullRange
      ? getDefaultPayloads()[search.get("granularity") === "month" ? "month" : "day"]
      : createPayload(getDatabase(), search);
    cache.set(key, { value: payload, expiresAt: Date.now() + CACHE_TTL_MS });
    while (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value as string);

    return Response.json(payload, {
      headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300", "X-Analytics-Cache": "MISS" },
    });
  } catch (error) {
    console.error("Analytics request failed", error);
    return Response.json({ error: "Analytics data is unavailable. Confirm the SQLite database has been generated." }, { status: 500 });
  }
}