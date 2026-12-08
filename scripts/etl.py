from __future__ import annotations

import argparse
import json
import sqlite3
from pathlib import Path

import pandas as pd


ROOT = Path(__file__).resolve().parents[1]
EXPECTED_COLUMNS = {
    "billno": "billno",
    "outlet_name": "outlet_name",
    "order_datetime": "order_datetime",
    "group": "menu_group",
    "order_type": "order_type",
    "item": "item",
    "price": "price",
    "quantity": "quantity",
    "settlement": "settlement",
    "brand": "brand",
}


def build_default_snapshot(frame: pd.DataFrame, destination: Path) -> None:
    total_revenue = int(frame["line_revenue"].sum())
    total_orders = int(frame["billno"].nunique())
    total_records = len(frame)
    total_items = int(frame["quantity"].sum())
    minimum_date = str(frame["order_date"].min())
    maximum_date = str(frame["order_date"].max())

    def summary(column: str, alias: str) -> list[dict[str, int | str]]:
        grouped = frame.groupby(column, sort=True).agg(
            revenue=("line_revenue", "sum"),
            orders=("billno", "nunique"),
            quantity=("quantity", "sum"),
        ).reset_index()
        return [
            {alias: str(getattr(row, column)), "revenue": int(row.revenue), "orders": int(row.orders), "quantity": int(row.quantity)}
            for row in grouped.itertuples(index=False)
        ]

    def share_rows(column: str) -> list[dict[str, int | float | str]]:
        return [
            {"name": row["name"], "revenue": row["revenue"], "orders": row["orders"],
             "orderShare": row["orders"] / total_orders if total_orders else 0}
            for row in summary(column, "name")
        ]

    item_group = frame.groupby(["item", "menu_group"], sort=False).agg(
        revenue=("line_revenue", "sum"), quantity=("quantity", "sum"), unit_price=("price", "max")
    ).reset_index().sort_values(["revenue", "quantity"], ascending=[False, False]).head(15)
    top_items = [
        {"item": str(row.item), "menuGroup": str(row.menu_group), "revenue": int(row.revenue),
         "quantity": int(row.quantity), "unitPrice": int(row.unit_price)}
        for row in item_group.itertuples(index=False)
    ]
    outlets = [
        {"outletName": row["outlet_name"], "revenue": row["revenue"], "orders": row["orders"],
         "aov": row["revenue"] / row["orders"] if row["orders"] else 0}
        for row in summary("outlet_name", "outlet_name")
    ]
    outlets.sort(key=lambda row: row["revenue"], reverse=True)
    hourly = [
        {"hour": row["order_hour"], "revenue": row["revenue"], "orders": row["orders"]}
        for row in summary("order_hour", "order_hour")
    ]

    def make_payload(period_column: str, query_mode: str) -> dict:
        trend = [
            {"period": row["period"], "revenue": row["revenue"], "orders": row["orders"]}
            for row in summary(period_column, "period")
        ]
        return {
            "options": {
                "dateBounds": {"min": minimum_date, "max": maximum_date},
                "outlets": sorted(frame["outlet_name"].unique().tolist()),
                "groups": sorted(frame["menu_group"].unique().tolist()),
                "orderTypes": sorted(frame["order_type"].unique().tolist()),
                "settlements": sorted(frame["settlement"].unique().tolist()),
            },
            "appliedFilters": {
                "startDate": minimum_date, "endDate": maximum_date,
                "outlets": [], "groups": [], "orderTypes": [], "settlements": [],
            },
            "kpis": {
                "totalRecords": total_records, "totalRevenue": total_revenue,
                "totalOrders": total_orders, "totalItemsSold": total_items,
                "aov": total_revenue / total_orders if total_orders else 0,
            },
            "baseline": {
                "revenue": total_revenue, "orders": total_orders,
                "aov": total_revenue / total_orders if total_orders else 0,
            },
            "trend": trend,
            "outlets": outlets,
            "categories": [
                {"menuGroup": row["menu_group"], "revenue": row["revenue"], "quantity": row["quantity"]}
                for row in summary("menu_group", "menu_group")
            ],
            "topItems": top_items,
            "orderTypes": share_rows("order_type"),
            "settlements": share_rows("settlement"),
            "hourly": hourly,
            "executionMs": 0,
            "queryMode": query_mode,
        }

    snapshot = {"day": make_payload("order_date", "snapshot"), "month": make_payload("order_month", "snapshot")}
    destination.write_text(json.dumps(snapshot, separators=(",", ":")), encoding="utf-8")


def build_database(source: Path, destination: Path) -> None:
    if not source.is_file():
        raise FileNotFoundError(f"Source workbook not found: {source}")

    frame = pd.read_excel(source, sheet_name="Sheet1", engine="openpyxl")
    frame.columns = (
        frame.columns.astype(str)
        .str.strip()
        .str.lower()
        .str.replace(r"[^a-z0-9]+", "_", regex=True)
        .str.strip("_")
    )
    frame = frame.rename(columns=EXPECTED_COLUMNS)

    required = set(EXPECTED_COLUMNS.values())
    missing = required.difference(frame.columns)
    if missing:
        raise ValueError(f"Workbook is missing required columns: {', '.join(sorted(missing))}")

    parsed = pd.to_datetime(frame["order_datetime"], dayfirst=True, errors="coerce")
    invalid_dates = int(parsed.isna().sum())
    if invalid_dates:
        raise ValueError(f"Found {invalid_dates} invalid Order_Datetime values")

    frame["order_datetime"] = parsed.dt.strftime("%Y-%m-%d %H:%M:%S")
    frame["order_date"] = parsed.dt.strftime("%Y-%m-%d")
    frame["order_month"] = parsed.dt.strftime("%Y-%m")
    frame["order_hour"] = parsed.dt.hour.astype("int64")
    frame["price"] = pd.to_numeric(frame["price"], errors="raise").astype("int64")
    frame["quantity"] = pd.to_numeric(frame["quantity"], errors="raise").astype("int64")
    frame["line_revenue"] = frame["price"] * frame["quantity"]

    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.exists():
        destination.unlink()

    with sqlite3.connect(destination) as connection:
        frame.to_sql("pos_lines", connection, if_exists="replace", index=False, chunksize=25_000)
        connection.executescript(
            """
            CREATE INDEX idx_pos_lines_order_date
                ON pos_lines (order_date);
            CREATE INDEX idx_pos_lines_outlet_date
                ON pos_lines (
                    outlet_name, order_date, billno, line_revenue, quantity, menu_group,
                    item, price, order_type, settlement, order_hour
                );
            CREATE INDEX idx_pos_lines_group_date
                ON pos_lines (menu_group, order_date);
            CREATE INDEX idx_pos_lines_order_type_date
                ON pos_lines (order_type, order_date);
            ANALYZE;
            """
        )

    build_default_snapshot(frame, destination.parent / "default_analytics.json")
    print(
        f"Created {destination} with {len(frame):,} line items "
        f"and {frame['billno'].nunique():,} distinct orders."
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Build Burger Town's embedded POS analytics database.")
    parser.add_argument("--input", type=Path, default=ROOT / "data.xlsx", help="Source Excel workbook")
    parser.add_argument(
        "--output", type=Path, default=ROOT / "data" / "pos_data.db", help="SQLite database output path"
    )
    args = parser.parse_args()
    build_database(args.input.resolve(), args.output.resolve())


if __name__ == "__main__":
    main()