"use client";

import { ChevronDown, RotateCcw } from "lucide-react";
import type { Filters } from "@/lib/analytics-types";

type Props = {
  filters: Filters;
  bounds: { min: string; max: string };
  options: { outlets: string[]; groups: string[]; orderTypes: string[]; settlements: string[] };
  onChange: (filters: Filters) => void;
  onReset: () => void;
};

function MultiSelect({
  label, options, selected, onChange,
}: { label: string; options: string[]; selected: string[]; onChange: (value: string[]) => void }) {
  const summary = selected.length === 0 ? `All ${label}` : `${selected.length} ${label}`;
  return (
    <details className="filter-select">
      <summary>{summary}<ChevronDown size={14} aria-hidden="true" /></summary>
      <div className="filter-menu">
        <label className="filter-option">
          <input type="checkbox" checked={selected.length === 0} onChange={() => onChange([])} />
          All {label}
        </label>
        {options.map((option) => (
          <label className="filter-option" key={option}>
            <input
              type="checkbox"
              checked={selected.includes(option)}
              onChange={() => onChange(selected.includes(option)
                ? selected.filter((item) => item !== option)
                : [...selected, option])}
            />
            {option}
          </label>
        ))}
      </div>
    </details>
  );
}

export function FilterBar({ filters, bounds, options, onChange, onReset }: Props) {
  return (
    <section className="sticky top-0 z-30 border-y border-[#e4e9e2] bg-[#f6f7f3]/95 shadow-[0_4px_16px_rgba(28,41,39,0.04)] backdrop-blur-md" aria-label="Dashboard filters">
      <div className="page-width flex flex-wrap items-center gap-2.5 py-3">
        <div className="mr-1 flex w-full items-center gap-2 text-[10px] font-bold uppercase tracking-[.12em] text-[#66736e] sm:w-auto">
          <span className="h-2 w-2 rounded-full bg-[#176b55]" /> Filter view
        </div>
        <input
          className="date-input"
          aria-label="Start date"
          type="date"
          min={bounds.min}
          max={filters.endDate || bounds.max}
          value={filters.startDate || bounds.min}
          onChange={(event) => onChange({ ...filters, startDate: event.target.value })}
        />
        <input
          className="date-input"
          aria-label="End date"
          type="date"
          min={filters.startDate || bounds.min}
          max={bounds.max}
          value={filters.endDate || bounds.max}
          onChange={(event) => onChange({ ...filters, endDate: event.target.value })}
        />
        <MultiSelect label="outlets" options={options.outlets} selected={filters.outlets} onChange={(outlets) => onChange({ ...filters, outlets })} />
        <MultiSelect label="categories" options={options.groups} selected={filters.groups} onChange={(groups) => onChange({ ...filters, groups })} />
        <MultiSelect label="order types" options={options.orderTypes} selected={filters.orderTypes} onChange={(orderTypes) => onChange({ ...filters, orderTypes })} />
        <MultiSelect label="payments" options={options.settlements} selected={filters.settlements} onChange={(settlements) => onChange({ ...filters, settlements })} />
        <button type="button" onClick={onReset} className="inline-flex h-[42px] items-center gap-2 px-2 text-xs font-semibold text-[#176b55] hover:text-[#114c3d]" title="Reset all filters">
          <RotateCcw size={14} aria-hidden="true" /> <span>Reset</span>
        </button>
      </div>
    </section>
  );
}