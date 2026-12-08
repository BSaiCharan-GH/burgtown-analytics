"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity, ArrowDownToLine, ArrowUpRight, BadgeIndianRupee, Clock3, ShoppingBag, ShoppingBasket, Utensils } from "lucide-react";
import { FilterBar } from "@/components/filter-bar";
import { CategoryChart, ChannelMix, HourlyChart, OutletChart, Panel, TrendChart } from "@/components/analytics-charts";
import { ItemsTable } from "@/components/items-table";
import type { AnalyticsPayload, Filters } from "@/lib/analytics-types";

const emptyFilters: Filters = { startDate: "", endDate: "", outlets: [], groups: [], orderTypes: [], settlements: [] };
const currency = (value: number) => `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value)}`;
const number = (value: number) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value);

function csvCell(value: string | number) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function downloadReport(data: AnalyticsPayload) {
  const rows: (string | number)[][] = [["section", "name", "revenue_inr", "orders", "quantity", "aov_inr", "share"]];
  rows.push(["summary", "Total", data.kpis.totalRevenue, data.kpis.totalOrders, data.kpis.totalItemsSold, data.kpis.aov, ""]);
  data.trend.forEach((row) => rows.push(["trend", row.period, row.revenue, row.orders, "", "", ""]));
  data.outlets.forEach((row) => rows.push(["outlet", row.outletName, row.revenue, row.orders, "", row.aov, ""]));
  data.categories.forEach((row) => rows.push(["category", row.menuGroup, row.revenue, "", row.quantity, "", ""]));
  data.topItems.forEach((row) => rows.push(["item", row.item, row.revenue, "", row.quantity, row.unitPrice, data.kpis.totalRevenue ? row.revenue / data.kpis.totalRevenue : 0]));
  data.orderTypes.forEach((row) => rows.push(["order_type", row.name, row.revenue, row.orders, "", "", row.orderShare]));
  data.settlements.forEach((row) => rows.push(["settlement", row.name, row.revenue, row.orders, "", "", row.orderShare]));
  data.hourly.forEach((row) => rows.push(["hour", String(row.hour).padStart(2, "0"), row.revenue, row.orders, "", "", ""]));
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `burger-town-report-${data.appliedFilters.startDate}-to-${data.appliedFilters.endDate}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function Insight({ icon, label, value, detail }: { icon: React.ReactNode; label: string; value: string; detail: string }) {
  return <div className="flex min-w-0 items-start gap-3 border-l border-[#d9e3cf] pl-3 first:border-0 first:pl-0">
    <span className="mt-0.5 text-[#176b55]">{icon}</span><div className="min-w-0"><p className="text-[9px] font-bold uppercase tracking-[.1em] text-[#66736e]">{label}</p><p className="mt-1 truncate text-sm font-bold text-[#1c2927]">{value}</p><p className="mt-0.5 truncate text-[10px] text-[#66736e]">{detail}</p></div>
  </div>;
}

export default function DashboardPage() {
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [granularity, setGranularity] = useState<"day" | "month">("day");
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const query = useMemo(() => {
    const params = new URLSearchParams({ granularity });
    if (filters.startDate) params.set("startDate", filters.startDate);
    if (filters.endDate) params.set("endDate", filters.endDate);
    if (filters.outlets.length) params.set("outlet", [...filters.outlets].sort().join(","));
    if (filters.groups.length) params.set("group", [...filters.groups].sort().join(","));
    if (filters.orderTypes.length) params.set("orderType", [...filters.orderTypes].sort().join(","));
    if (filters.settlements.length) params.set("settlement", [...filters.settlements].sort().join(","));
    return params.toString();
  }, [filters, granularity]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/analytics?${query}`, { signal: controller.signal });
        if (!response.ok) throw new Error((await response.json()).error || "Unable to load analytics.");
        setData(await response.json());
      } catch (caught) {
        if (!controller.signal.aborted) setError(caught instanceof Error ? caught.message : "Unable to load analytics.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 140);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query]);

  const insights = useMemo(() => {
    if (!data) return null;
    const topOutlet = data.outlets[0];
    const topCategory = data.categories[0];
    const peak = [...data.hourly].sort((a, b) => b.orders - a.orders)[0];
    const delta = data.baseline.aov ? ((data.kpis.aov / data.baseline.aov) - 1) * 100 : 0;
    return { topOutlet, topCategory, peak, delta };
  }, [data]);

  const cards = data ? [
    { label: "Total revenue", value: currency(data.kpis.totalRevenue), sub: "Net sales in selected period", icon: <BadgeIndianRupee size={17} />, tone: "green" },
    { label: "Total orders", value: number(data.kpis.totalOrders), sub: "Distinct bills, not line rows", icon: <ShoppingBag size={17} />, tone: "lime" },
    { label: "Line records", value: number(data.kpis.totalRecords), sub: "POS line items", icon: <Activity size={17} />, tone: "coral" },
    { label: "Items sold", value: number(data.kpis.totalItemsSold), sub: "Includes complimentary dips", icon: <ShoppingBasket size={17} />, tone: "blue" },
    { label: "Average order value", value: currency(data.kpis.aov), sub: "Revenue divided by orders", icon: <Utensils size={17} />, tone: "green" },
  ] : [];

  return (
    <main className="dashboard-shell pb-12">
      <header className="page-width flex items-center justify-between py-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-[#176b55] text-[#d8ed6a]"><span className="text-[13px] font-black tracking-[-1px]">BT</span></div>
          <div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#176b55]">Burger Town</p><p className="mt-0.5 text-xs text-[#66736e]">Business intelligence</p></div>
        </div>
        <div className="flex items-center gap-2">
          {data && <span className="hidden items-center gap-1.5 rounded-full border border-[#dce7d3] bg-white px-2.5 py-1.5 font-mono text-[10px] text-[#45602b] sm:inline-flex"><Clock3 size={12} /> {data.queryMode === "snapshot" ? "Precomputed" : `${data.executionMs}ms SQL`}</span>}
          <button type="button" disabled={!data} onClick={() => data && downloadReport(data)} className="inline-flex h-9 items-center gap-2 rounded-md bg-[#1c2927] px-3 text-xs font-semibold text-white transition hover:bg-[#176b55] disabled:opacity-40" title="Export current filtered report as CSV" aria-label="Export CSV"><ArrowDownToLine size={14} /> <span className="hidden sm:inline">Export CSV</span></button>
        </div>
      </header>

      {data && <FilterBar
        filters={filters}
        bounds={data.options.dateBounds}
        options={data.options}
        onChange={setFilters}
        onReset={() => { setFilters({ ...emptyFilters, startDate: data.options.dateBounds.min, endDate: data.options.dateBounds.max }); setGranularity("day"); }}
      />}

      <div className="page-width pt-7 sm:pt-9">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.15em] text-[#66736e]"><span>Overview</span><span className="h-px w-6 bg-[#b8c5b9]" /><span>POS performance</span></div>
            <h1 className="text-[26px] font-bold leading-tight tracking-[-.7px] text-[#1c2927] sm:text-[32px]">Sales overview</h1>
            <p className="mt-1.5 text-xs text-[#66736e]">A clear read on revenue, orders, and what guests are choosing.</p>
          </div>
          <div className="flex items-center gap-3">
            {data && <span className="text-[10px] text-[#66736e]">{new Date(`${data.appliedFilters.startDate}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} – {new Date(`${data.appliedFilters.endDate}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>}
            {loading && <span className="h-2 w-2 animate-pulse rounded-full bg-[#e78162]" aria-label="Updating" />}
          </div>
        </div>

        {error && <div role="alert" className="mb-5 rounded-md border border-[#e9b9a9] bg-[#fff5f1] px-4 py-3 text-sm text-[#8b3c29]">{error}</div>}

        <section className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5" aria-label="Key performance indicators">
          {cards.map((card) => <article key={card.label} className="rounded-md border border-[#e4e9e2] bg-white p-4">
            <div className="flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-[.1em] text-[#66736e]">{card.label}</span><span className={`flex h-8 w-8 items-center justify-center rounded-md ${card.tone === "lime" ? "bg-[#f0f5d6] text-[#708627]" : card.tone === "coral" ? "bg-[#fff0e9] text-[#c56142]" : card.tone === "blue" ? "bg-[#eaf2f4] text-[#4c8291]" : "bg-[#eaf3ed] text-[#176b55]"}`}>{card.icon}</span></div>
            <p className="mt-3 truncate text-[25px] font-bold leading-none tracking-[-.5px] text-[#1c2927]">{card.value}</p>
            <p className="mt-2 text-[10px] text-[#66736e]">{card.sub}</p>
          </article>)}
        </section>

        {insights && <section className="mb-5 grid grid-cols-1 gap-4 rounded-md border border-[#d9e3cf] bg-[#f0f5e8] px-4 py-4 sm:grid-cols-2 lg:grid-cols-4 sm:px-5" aria-label="Automated data insights">
          <Insight icon={<ArrowUpRight size={16} />} label="Leading outlet" value={insights.topOutlet?.outletName ?? "No data"} detail={insights.topOutlet ? `${currency(insights.topOutlet.revenue)} revenue` : "No matching sales"} />
          <Insight icon={<ShoppingBasket size={16} />} label="Top category" value={insights.topCategory?.menuGroup ?? "No data"} detail={insights.topCategory ? `${currency(insights.topCategory.revenue)} revenue` : "No matching sales"} />
          <Insight icon={<Clock3 size={16} />} label="Busiest hour" value={insights.peak ? `${String(insights.peak.hour).padStart(2, "0")}:00–${String((insights.peak.hour + 1) % 24).padStart(2, "0")}:00` : "No data"} detail={insights.peak ? `${number(insights.peak.orders)} orders` : "No matching orders"} />
          <Insight icon={<ArrowUpRight size={16} />} label="AOV vs all-time" value={`${insights.delta >= 0 ? "+" : ""}${insights.delta.toFixed(1)}%`} detail={`${currency(data?.kpis.aov ?? 0)} filtered · ${currency(data?.baseline.aov ?? 0)} baseline`} />
        </section>}

        {data && <>
          <section className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-5">
            <Panel title="Revenue & order trend" note="Daily or monthly performance" className="lg:col-span-3">
              <div className="mb-1 flex justify-end"><div className="inline-flex rounded border border-[#e4e9e2] bg-[#f8f9f6] p-0.5" role="group" aria-label="Trend granularity">
                {(["day", "month"] as const).map((value) => <button key={value} type="button" onClick={() => setGranularity(value)} className={`rounded px-3 py-1 text-[10px] font-semibold ${granularity === value ? "bg-white text-[#176b55] shadow-sm" : "text-[#66736e]"}`}>{value === "day" ? "Daily" : "Monthly"}</button>)}
              </div></div>
              <div className="h-[260px]"><TrendChart data={data.trend} granularity={granularity} /></div>
            </Panel>
            <Panel title="Outlet performance" note="Revenue bars · AOV markers" className="lg:col-span-2">
              <div className="h-[298px]"><OutletChart data={data.outlets} /></div>
            </Panel>
          </section>

          <section className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-5">
            <Panel title="Channel & payment mix" note="Share of distinct orders" className="lg:col-span-2"><ChannelMix orderTypes={data.orderTypes} settlements={data.settlements} /></Panel>
            <Panel title="Hourly order distribution" note="Orders by local order hour" className="lg:col-span-3"><div className="h-[248px]"><HourlyChart data={data.hourly} /></div></Panel>
          </section>

          <section className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-5">
            <Panel title="Menu category revenue" note="Revenue and units include complimentary items" className="lg:col-span-2"><div className="h-[270px]"><CategoryChart data={data.categories} /></div></Panel>
            <ItemsTable items={data.topItems} totalRevenue={data.kpis.totalRevenue} />
          </section>
        </>}

        {!data && !error && <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">{Array.from({ length: 5 }, (_, index) => <div key={index} className="h-28 animate-pulse rounded-md border border-[#e4e9e2] bg-white" />)}</div>}
        <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-[#dfe5dc] pt-4 text-[10px] text-[#66736e]">
          <span>Burger Town · POS snapshot · Complimentary dips count toward units, not revenue</span>
          <span className="font-mono">{data ? `${number(data.kpis.totalRecords)} line records` : "Loading snapshot"}</span>
        </footer>
      </div>
    </main>
  );
}