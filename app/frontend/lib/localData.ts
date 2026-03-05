import fs from "node:fs";
import path from "node:path";

import { compactCurrency, currency, integer, percent } from "@/lib/format";
import type { KpiMetric } from "@/types/dashboard";

type OrderRow = Record<string, string>;

let cachedRows: OrderRow[] | null = null;

function csvFields(line: string): string[] {
  const fields: string[] = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === "," && !quoted) {
      fields.push(field);
      field = "";
    } else {
      field += character;
    }
  }

  fields.push(field);
  return fields;
}

export function loadLocalOrders(): OrderRow[] {
  if (cachedRows) return cachedRows;

  const candidates = [
    path.resolve(process.cwd(), "demo/orders_clean.csv"),
    path.resolve(process.cwd(), "../../data/cleaned/orders_clean.csv"),
    path.resolve(process.cwd(), "data/cleaned/orders_clean.csv"),
  ];
  const file = candidates.find((candidate) => fs.existsSync(candidate));
  if (!file) throw new Error("Local cleaned orders CSV was not found");

  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/).filter(Boolean);
  const headers = csvFields(lines.shift() ?? "");
  cachedRows = lines.map((line) => {
    const values = csvFields(line);
    return Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]));
  });
  return cachedRows;
}

function number(value: string | undefined): number {
  return Number(value ?? 0);
}

function sum(rows: OrderRow[], field: string): number {
  return rows.reduce((total, row) => total + number(row[field]), 0);
}

function sortedAggregate(
  rows: OrderRow[],
  key: string,
  valueField = "sales",
  limit?: number,
): Array<{ name: string; value: number }> {
  const totals = new Map<string, number>();
  rows.forEach((row) => {
    const name = row[key] || "Unassigned";
    totals.set(name, (totals.get(name) ?? 0) + number(row[valueField]));
  });
  const result = [...totals].map(([name, value]) => ({ name, value }))
    .sort((left, right) => right.value - left.value);
  return limit ? result.slice(0, limit) : result;
}

function financialKpisFromRows(rows: OrderRow[]): KpiMetric[] {
  const sales = sum(rows, "sales");
  const profit = sum(rows, "profit");
  const orders = new Set(rows.map((row) => row.order_id)).size;
  return [
    { label: "Total Sales", value: compactCurrency(sales), detail: "Revenue from local CSV" },
    { label: "Total Profit", value: compactCurrency(profit), detail: "Profit across order lines" },
    { label: "Average Order Value", value: currency(orders ? sales / orders : 0), detail: "Sales divided by orders" },
    { label: "Profit Margin", value: percent(sales ? (profit / sales) * 100 : 0), detail: "Profit as share of sales" },
  ];
}

export function getOverviewPayload() {
  const rows = loadLocalOrders();
  const salesByYear = new Map<string, { sales: number; profit: number }>();
  rows.forEach((row) => {
    const year = row.year;
    const current = salesByYear.get(year) ?? { sales: 0, profit: 0 };
    current.sales += number(row.sales);
    current.profit += number(row.profit);
    salesByYear.set(year, current);
  });
  return {
    kpis: financialKpisFromRows(rows),
    salesTrend: [...salesByYear].sort(([left], [right]) => left.localeCompare(right))
      .map(([period, values]) => ({ period, ...values })),
    regions: sortedAggregate(rows, "region"),
    categories: sortedAggregate(rows, "category"),
  };
}

export function getSalesPayload() {
  const rows = loadLocalOrders();
  const annual = new Map<string, { sales: number; profit: number }>();
  const monthly = new Map<string, { sales: number; profit: number }>();
  rows.forEach((row) => {
    const year = row.year;
    const month = row.order_date.slice(5, 7);
    const annualCurrent = annual.get(year) ?? { sales: 0, profit: 0 };
    annualCurrent.sales += number(row.sales);
    annualCurrent.profit += number(row.profit);
    annual.set(year, annualCurrent);
    const monthlyKey = `${year}-${month}`;
    const monthlyCurrent = monthly.get(monthlyKey) ?? { sales: 0, profit: 0 };
    monthlyCurrent.sales += number(row.sales);
    monthlyCurrent.profit += number(row.profit);
    monthly.set(monthlyKey, monthlyCurrent);
  });
  return {
    kpis: financialKpisFromRows(rows),
    annualTrend: [...annual].sort(([left], [right]) => left.localeCompare(right))
      .map(([period, values]) => ({ period, ...values })),
    monthlyTrend: [...monthly].sort(([left], [right]) => left.localeCompare(right))
      .map(([period, values]) => ({ period, ...values })),
    markets: sortedAggregate(rows, "market"),
    priorities: sortedAggregate(rows, "order_priority"),
  };
}

export function getCustomersPayload() {
  const rows = loadLocalOrders();
  const customerTotals = sortedAggregate(rows, "customer_name", "sales", 15);
  const segments = new Map<string, { sales: number; profit: number }>();
  const segmentYears = new Map<string, number>();
  rows.forEach((row) => {
    const segment = row.segment || "Unassigned";
    const segmentCurrent = segments.get(segment) ?? { sales: 0, profit: 0 };
    segmentCurrent.sales += number(row.sales);
    segmentCurrent.profit += number(row.profit);
    segments.set(segment, segmentCurrent);
    const segmentYearKey = `${row.year}|${segment}`;
    segmentYears.set(segmentYearKey, (segmentYears.get(segmentYearKey) ?? 0) + number(row.sales));
  });
  const totalSales = sum(rows, "sales");
  const consumerSales = rows.filter((row) => row.segment === "Consumer").reduce((total, row) => total + number(row.sales), 0);
  const customers = new Set(rows.map((row) => row.customer_name)).size;
  const topCustomer = customerTotals[0];

  return {
    kpis: [
      { label: "Unique Customers", value: integer(customers), detail: "Distinct customer names" },
      { label: "Top Customer", value: topCustomer?.name ?? "N/A", detail: "Highest revenue customer" },
      { label: "Top Customer Revenue", value: compactCurrency(topCustomer?.value ?? 0), detail: "Single-customer revenue" },
      { label: "Consumer Share", value: percent(totalSales ? (consumerSales / totalSales) * 100 : 0), detail: "Share of customer revenue" },
    ],
    topCustomers: customerTotals,
    segments: [...segments].map(([segment, values]) => ({
      segment,
      sales: values.sales,
      profit: values.profit,
      margin: values.sales ? (values.profit / values.sales) * 100 : 0,
    })),
    regions: sortedAggregate(rows, "region"),
    segmentByYear: [...segmentYears].map(([key, sales]) => {
      const [year, segment] = key.split("|");
      return { year: Number(year), segment, sales };
    }).sort((left, right) => left.year - right.year || left.segment.localeCompare(right.segment)),
  };
}

export function getProductsPayload() {
  const rows = loadLocalOrders();
  const categories = new Map<string, { sales: number; profit: number }>();
  const subCategories = new Map<string, { sales: number; profit: number }>();
  rows.forEach((row) => {
    const category = row.category || "Unassigned";
    const categoryCurrent = categories.get(category) ?? { sales: 0, profit: 0 };
    categoryCurrent.sales += number(row.sales);
    categoryCurrent.profit += number(row.profit);
    categories.set(category, categoryCurrent);
    const subCategory = row.sub_category || "Unassigned";
    const subCurrent = subCategories.get(subCategory) ?? { sales: 0, profit: 0 };
    subCurrent.sales += number(row.sales);
    subCurrent.profit += number(row.profit);
    subCategories.set(subCategory, subCurrent);
  });
  const categoryRows = [...categories].map(([name, values]) => ({ name, value: values.sales, secondary: values.profit }))
    .sort((left, right) => right.value - left.value);
  const subCategoryRows = [...subCategories].map(([name, values]) => ({ name, value: values.sales, secondary: values.profit }))
    .sort((left, right) => right.value - left.value);
  const bestCategory = categoryRows[0];
  const bestSubCategory = subCategoryRows[0];
  const averageDiscount = rows.length ? rows.reduce((total, row) => total + number(row.discount), 0) / rows.length * 100 : 0;

  return {
    kpis: [
      { label: "Unique Products", value: integer(new Set(rows.map((row) => row.product_name)).size), detail: "Distinct product names" },
      { label: "Best Category", value: bestCategory?.name ?? "N/A", detail: "Highest revenue category" },
      { label: "Best Sub-Category", value: bestSubCategory?.name ?? "N/A", detail: "Highest revenue sub-category" },
      { label: "Average Discount", value: percent(averageDiscount), detail: "Average discount applied" },
    ],
    categories: categoryRows,
    categoryMargins: categoryRows.map((row) => ({
      name: row.name,
      value: row.value ? (row.secondary ?? 0) / row.value * 100 : 0,
    })),
    subCategories: subCategoryRows,
    topProducts: sortedAggregate(rows, "product_name", "sales", 10),
  };
}

export function getTimePayload() {
  const rows = loadLocalOrders();
  const annual = new Map<number, number>();
  const monthly = new Map<string, number>();
  rows.forEach((row) => {
    const year = Number(row.year);
    const month = Number(row.order_date.slice(5, 7));
    annual.set(year, (annual.get(year) ?? 0) + number(row.sales));
    const key = `${year}-${month}`;
    monthly.set(key, (monthly.get(key) ?? 0) + number(row.sales));
  });
  const annualRows = [...annual].sort(([left], [right]) => left - right)
    .map(([year, sales]) => ({ period: String(year), sales }));
  const monthlyRows = [...monthly].sort(([left], [right]) => left.localeCompare(right))
    .map(([key, sales]) => {
      const [year, month] = key.split("-").map(Number);
      return { year, month, sales };
    });
  const bestAnnual = [...annualRows].sort((left, right) => right.sales - left.sales)[0];
  const bestMonthly = [...monthlyRows].sort((left, right) => right.sales - left.sales)[0];
  const monthlyTotals = new Map<number, number>();
  monthlyRows.forEach((row) => monthlyTotals.set(row.month, (monthlyTotals.get(row.month) ?? 0) + row.sales));
  const bestMonth = [...monthlyTotals].sort((left, right) => right[1] - left[1])[0]?.[0] ?? 1;
  const quarterlyTotals = new Map<string, number>();
  monthlyRows.forEach((row) => {
    const quarter = Math.ceil(row.month / 3);
    const key = `${row.year}-Q${quarter}`;
    quarterlyTotals.set(key, (quarterlyTotals.get(key) ?? 0) + row.sales);
  });
  const quarterly = [...quarterlyTotals].sort(([left], [right]) => left.localeCompare(right))
    .map(([key, sales]) => {
      const [year, period] = key.split("-");
      return { period, year: Number(year), sales };
    });
  const bestQuarter = [...quarterly].sort((left, right) => right.sales - left.sales)[0]?.period.replace("Q", "") ?? "1";
  const firstYear = annualRows[0]?.sales ?? 0;
  const lastYear = annualRows.at(-1)?.sales ?? 0;
  const monthName = new Date(2020, bestMonth - 1, 1).toLocaleString("en-US", { month: "long" });
  return {
    kpis: [
      { label: "Best Year", value: bestAnnual?.period ?? "N/A", detail: `${compactCurrency(bestAnnual?.sales ?? 0)} revenue` },
      { label: "Best Month", value: monthName, detail: "Highest revenue month" },
      { label: "Best Quarter", value: `Q${bestQuarter}`, detail: "Highest revenue quarter" },
      { label: "Overall Growth", value: percent(firstYear ? ((lastYear - firstYear) / firstYear) * 100 : 0), detail: "First year to last year" },
    ],
    annual: annualRows,
    quarterly,
    monthly: monthlyRows,
    heatmap: monthlyRows.map((row) => ({
      year: row.year,
      month: row.month,
      label: new Date(row.year, row.month - 1, 1).toLocaleString("en-US", { month: "short" }),
      value: row.sales,
    })),
  };
}

export function getCategoriesPayload() {
  const rows = loadLocalOrders();
  const totals = new Map<string, { sales: number; profit: number; quantity: number }>();
  rows.forEach((row) => {
    const category = row.category || "Unassigned";
    const current = totals.get(category) ?? { sales: 0, profit: 0, quantity: 0 };
    current.sales += number(row.sales);
    current.profit += number(row.profit);
    current.quantity += number(row.quantity);
    totals.set(category, current);
  });
  return [...totals].map(([category, values]) => ({ category, total_sales: values.sales, total_profit: values.profit, total_quantity: values.quantity }))
    .sort((left, right) => right.total_sales - left.total_sales);
}

export function getRegionsPayload() {
  const rows = loadLocalOrders();
  const totals = new Map<string, { sales: number; profit: number; orders: Set<string> }>();
  rows.forEach((row) => {
    const region = row.region || "Unassigned";
    const current = totals.get(region) ?? { sales: 0, profit: 0, orders: new Set<string>() };
    current.sales += number(row.sales);
    current.profit += number(row.profit);
    current.orders.add(row.order_id);
    totals.set(region, current);
  });
  return [...totals].map(([region, values]) => ({
    region,
    total_sales: values.sales,
    total_profit: values.profit,
    total_orders: values.orders.size,
  })).sort((left, right) => right.total_sales - left.total_sales);
}
