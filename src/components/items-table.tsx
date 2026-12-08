"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";
import { useMemo, useState } from "react";
import type { AnalyticsPayload } from "@/lib/analytics-types";
import { Panel } from "@/components/analytics-charts";

type Item = AnalyticsPayload["topItems"][number];
type SortKey = "item" | "menuGroup" | "revenue" | "quantity" | "unitPrice";
const money = (value: number) => `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value)}`;

export function ItemsTable({ items, totalRevenue }: { items: Item[]; totalRevenue: number }) {
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("revenue");
  const [descending, setDescending] = useState(true);
  const visible = useMemo(() => items
    .filter((item) => `${item.item} ${item.menuGroup}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => {
      const left = a[sortKey];
      const right = b[sortKey];
      const result = typeof left === "string" && typeof right === "string" ? left.localeCompare(right) : Number(left) - Number(right);
      return descending ? -result : result;
    }), [items, query, sortKey, descending]);

  function sortBy(key: SortKey) {
    if (sortKey === key) setDescending(!descending);
    else { setSortKey(key); setDescending(key !== "item" && key !== "menuGroup"); }
  }

  const heading = (label: string, key: SortKey, align = "left") => (
    <th className={`px-3 py-3 ${align === "right" ? "text-right" : "text-left"} text-[10px] font-bold uppercase tracking-[.08em] text-[#66736e]`}>
      <button className="sort-button" type="button" onClick={() => sortBy(key)}>{label}{sortKey === key ? descending ? <ArrowDown size={11} /> : <ArrowUp size={11} /> : <ArrowUpDown size={11} className="opacity-40" />}</button>
    </th>
  );

  return (
    <Panel title="Top menu items" note="Ranked by revenue · complimentary dips remain in unit counts" className="!p-0">
      <div className="flex flex-col gap-3 px-4 pb-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <span className="text-[11px] text-[#66736e]">Showing up to 15 items</span>
        <label className="relative block w-full sm:w-56">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#66736e]" aria-hidden="true" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search items" aria-label="Search menu items" className="h-9 w-full rounded border border-[#e4e9e2] pl-9 pr-3 text-xs outline-none focus:border-[#176b55]" />
        </label>
      </div>
      <div className="overflow-x-auto border-t border-[#edf0eb]">
        <table className="w-full min-w-[700px] border-collapse text-sm">
          <thead className="bg-[#fafbf8]"><tr>
            {heading("Menu item", "item")}{heading("Category", "menuGroup")}{heading("Units sold", "quantity", "right")}{heading("Unit price", "unitPrice", "right")}{heading("Revenue", "revenue", "right")}
            <th className="px-5 py-3 text-right text-[10px] font-bold uppercase tracking-[.08em] text-[#66736e]">Revenue share</th>
          </tr></thead>
          <tbody>
            {visible.map((item, index) => <tr key={`${item.item}-${item.menuGroup}`} className="border-t border-[#edf0eb] hover:bg-[#fafbf8]">
              <td className="px-3 py-3 font-semibold text-[#1c2927]"><span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#f0f3ed] text-[9px] text-[#66736e]">{index + 1}</span>{item.item}</td>
              <td className="px-3 py-3 text-xs text-[#66736e]">{item.menuGroup}</td>
              <td className="px-3 py-3 text-right font-mono text-xs">{item.quantity.toLocaleString("en-IN")}</td>
              <td className="px-3 py-3 text-right font-mono text-xs">{item.unitPrice === 0 ? "Complimentary" : money(item.unitPrice)}</td>
              <td className="px-3 py-3 text-right font-mono text-xs font-semibold">{money(item.revenue)}</td>
              <td className="px-5 py-3 text-right"><span className="inline-flex min-w-14 items-center justify-center rounded-sm bg-[#eef4e2] px-2 py-1 font-mono text-[10px] font-semibold text-[#45602b]">{totalRevenue ? `${(item.revenue / totalRevenue * 100).toFixed(1)}%` : "0.0%"}</span></td>
            </tr>)}
            {!visible.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-xs text-[#66736e]">No menu items match this search.</td></tr>}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}