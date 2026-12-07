// Demo data for the app, generated from a seeded simulation of one year of
// real-life money movement. See ./demo-data/generate.ts for the persona.
import { generateDemoData } from "./demo-data/generate";

const demo = generateDemoData();

export const accountData = demo.accounts;
export const chartData = demo.chart;
export const transactionData = demo.transactions;
export const budgetsByMonth = demo.budgetsByMonth;
export const budgetData = budgetsByMonth[`${new Date().getFullYear()}-${new Date().getMonth()}`] ?? [];
export const spendingSummary = demo.spendingSummary;
export const userSettings = demo.settings;
