export type Filters = {
  startDate: string;
  endDate: string;
  outlets: string[];
  groups: string[];
  orderTypes: string[];
  settlements: string[];
};

export type AnalyticsPayload = {
  options: {
    dateBounds: { min: string; max: string };
    outlets: string[];
    groups: string[];
    orderTypes: string[];
    settlements: string[];
  };
  appliedFilters: Filters;
  kpis: {
    totalRecords: number;
    totalRevenue: number;
    totalOrders: number;
    totalItemsSold: number;
    aov: number;
  };
  baseline: { revenue: number; orders: number; aov: number };
  trend: { period: string; revenue: number; orders: number }[];
  outlets: { outletName: string; revenue: number; orders: number; aov: number }[];
  categories: { menuGroup: string; revenue: number; quantity: number }[];
  topItems: { item: string; menuGroup: string; revenue: number; quantity: number; unitPrice: number }[];
  orderTypes: { name: string; revenue: number; orders: number; orderShare: number }[];
  settlements: { name: string; revenue: number; orders: number; orderShare: number }[];
  hourly: { hour: number; revenue: number; orders: number }[];
  executionMs: number;
  queryMode: "snapshot" | "sql";
};