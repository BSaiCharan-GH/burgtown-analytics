"use client";

import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { AnalyticsPayload } from "@/lib/analytics-types";

const colors = ["#176b55", "#e78162", "#d0a83b", "#5c8eaa", "#8c9f39", "#c26d8b", "#71817a"];
const money = (value: number) => `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value)}`;
const count = (value: number) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value);

function TooltipBox({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return <div className="chart-tooltip"><strong>{label}</strong>{payload.map((point) => <p key={point.name} style={{ color: point.color }}>{point.name}: {point.name === "Revenue" || point.name === "AOV" ? money(point.value) : count(point.value)}</p>)}</div>;
}

export function Panel({ title, note, children, className = "" }: { title: string; note?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-md border border-[#e4e9e2] bg-white p-4 sm:p-5 ${className}`}>
      <div className="mb-4 flex min-h-9 items-start justify-between gap-3">
        <div><h2 className="text-[14px] font-bold text-[#1c2927]">{title}</h2>{note && <p className="mt-1 text-[11px] text-[#66736e]">{note}</p>}</div>
      </div>
      {children}
    </section>
  );
}

export function TrendChart({ data, granularity }: { data: AnalyticsPayload["trend"]; granularity: "day" | "month" }) {
  const label = (value: string) => granularity === "month"
    ? new Date(`${value}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "2-digit" })
    : new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 6, left: 4, bottom: 0 }}>
        <defs><linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#176b55" stopOpacity={0.2} /><stop offset="95%" stopColor="#176b55" stopOpacity={0.01} /></linearGradient></defs>
        <CartesianGrid stroke="#edf0eb" vertical={false} />
        <XAxis dataKey="period" tickFormatter={label} tick={{ fontSize: 10, fill: "#66736e" }} axisLine={false} tickLine={false} minTickGap={24} />
        <YAxis yAxisId="revenue" tickFormatter={(value) => `${Math.round(value / 1000)}k`} tick={{ fontSize: 10, fill: "#66736e" }} axisLine={false} tickLine={false} width={34} />
        <YAxis yAxisId="orders" orientation="right" hide />
        <Tooltip content={<TooltipBox />} />
        <Legend verticalAlign="top" height={28} iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11 }} />
        <Area yAxisId="revenue" type="monotone" dataKey="revenue" name="Revenue" stroke="#176b55" strokeWidth={2} fill="url(#revenueFill)" activeDot={{ r: 4 }} />
        <Area yAxisId="orders" type="monotone" dataKey="orders" name="Orders" stroke="#e78162" strokeWidth={1.8} fill="none" activeDot={{ r: 3 }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function OutletChart({ data }: { data: AnalyticsPayload["outlets"] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={data} layout="vertical" margin={{ top: 3, right: 12, left: 3, bottom: 3 }}>
        <CartesianGrid stroke="#edf0eb" horizontal={false} />
        <XAxis xAxisId="revenue" type="number" tickFormatter={(value) => `${Math.round(value / 1000)}k`} tick={{ fontSize: 9, fill: "#66736e" }} axisLine={false} tickLine={false} />
        <XAxis xAxisId="aov" type="number" hide />
        <YAxis type="category" dataKey="outletName" width={92} tick={{ fontSize: 10, fill: "#394743" }} axisLine={false} tickLine={false} />
        <Tooltip content={<TooltipBox />} />
        <Legend verticalAlign="top" height={24} iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 10 }} />
        <Bar xAxisId="revenue" dataKey="revenue" name="Revenue" fill="#176b55" radius={[0, 3, 3, 0]} barSize={12} />
        <Bar xAxisId="aov" dataKey="aov" name="AOV" fill="#d8ed6a" radius={[0, 3, 3, 0]} barSize={5} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

function Donut({ title, data }: { title: string; data: AnalyticsPayload["orderTypes"] }) {
  return (
    <div className="min-w-0">
      <h3 className="mb-2 text-xs font-semibold text-[#394743]">{title}</h3>
      {data.length ? <div className="h-[174px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="orders" nameKey="name" innerRadius="56%" outerRadius="78%" paddingAngle={3} stroke="none">
              {data.map((entry, index) => <Cell key={entry.name} fill={colors[index % colors.length]} />)}
            </Pie>
            <Tooltip formatter={(value, _name, item) => [`${count(Number(value))} orders (${(Number(item.payload.orderShare) * 100).toFixed(1)}%)`, item.payload.name]} />
          </PieChart>
        </ResponsiveContainer>
      </div> : <div className="flex h-[174px] items-center justify-center text-xs text-[#66736e]">No matching orders</div>}
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {data.map((item, index) => <span key={item.name} className="inline-flex items-center gap-1.5 text-[10px] text-[#66736e]"><i className="h-2 w-2 rounded-full" style={{ backgroundColor: colors[index % colors.length] }} />{item.name} {(item.orderShare * 100).toFixed(0)}%</span>)}
      </div>
    </div>
  );
}

export function ChannelMix({ orderTypes, settlements }: { orderTypes: AnalyticsPayload["orderTypes"]; settlements: AnalyticsPayload["settlements"] }) {
  return <div className="grid grid-cols-1 gap-4 sm:grid-cols-2"><Donut title="Order type" data={orderTypes} /><Donut title="Settlement" data={settlements} /></div>;
}

export function HourlyChart({ data }: { data: AnalyticsPayload["hourly"] }) {
  const hours = Array.from({ length: 24 }, (_, hour) => data.find((item) => item.hour === hour) ?? { hour, orders: 0, revenue: 0 });
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={hours} margin={{ top: 5, right: 4, left: -18, bottom: 0 }}>
        <CartesianGrid stroke="#edf0eb" vertical={false} />
        <XAxis dataKey="hour" tickFormatter={(hour) => `${String(hour).padStart(2, "0")}:00`} interval={2} tick={{ fontSize: 9, fill: "#66736e" }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 9, fill: "#66736e" }} axisLine={false} tickLine={false} />
        <Tooltip content={<TooltipBox />} />
        <Bar dataKey="orders" name="Orders" fill="#e78162" radius={[3, 3, 0, 0]} maxBarSize={22} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function CategoryChart({ data }: { data: AnalyticsPayload["categories"] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 2, right: 12, left: 0, bottom: 2 }}>
        <CartesianGrid stroke="#edf0eb" horizontal={false} />
        <XAxis type="number" tickFormatter={(value) => `${Math.round(value / 1000)}k`} tick={{ fontSize: 9, fill: "#66736e" }} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="menuGroup" width={68} tick={{ fontSize: 10, fill: "#394743" }} axisLine={false} tickLine={false} />
        <Tooltip content={<TooltipBox />} />
        <Bar dataKey="revenue" name="Revenue" radius={[0, 3, 3, 0]} maxBarSize={18}>
          {data.map((entry, index) => <Cell key={entry.menuGroup} fill={colors[index % colors.length]} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}