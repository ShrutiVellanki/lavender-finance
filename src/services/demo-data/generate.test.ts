import { describe, expect, it } from "vitest"
import { generateDemoData, ymd } from "./generate"

const TODAY = new Date(2026, 11, 7)
const cents = (n: number) => Math.round(n * 100)

describe("generateDemoData", () => {
  it("is deterministic: the same day always produces the same data", () => {
    expect(generateDemoData(TODAY)).toEqual(generateDemoData(TODAY))
  })

  it("keeps history stable from one day to the next", () => {
    // Opening the app tomorrow should show the same past, plus one new day.
    // Compare a window well clear of both simulations' start-up period;
    // only "pending" may change, as purchases settle.
    const a = generateDemoData(TODAY)
    const b = generateDemoData(new Date(2026, 11, 8))
    const from = "2026-02-01"
    const to = "2026-11-30"
    const strip = (txs: typeof a.transactions) =>
      txs.filter((t) => t.date >= from && t.date <= to).map(({ status: _status, ...rest }) => rest)
    expect(strip(b.transactions)).toEqual(strip(a.transactions))
  })

  it("ends every series today, with the current balance as its last point", () => {
    const data = generateDemoData(TODAY)
    for (const account of Object.values(data.accounts)) {
      const series = data.chart[account.id]
      expect(series).toHaveLength(365)
      expect(series[series.length - 1]).toEqual({ date: ymd(TODAY), balance: account.current_balance })
    }
  })

  it("reconciles: cash balances move only by their transactions", () => {
    // Chequing, savings and the card have no market moves or accrued interest,
    // so over the charted year the change in balance must equal the sum of
    // that year's non-failed transactions, to the cent.
    const data = generateDemoData(TODAY)
    for (const id of ["acct-chequing", "acct-savings", "acct-visa"]) {
      const series = data.chart[id]
      const start = series[0]
      const posted = data.transactions
        .filter((t) => t.accountId === id && t.status !== "failed" && t.date > start.date)
        .reduce((sum, t) => sum + cents(t.amount), 0)
      expect(cents(data.accounts[id].current_balance) - cents(start.balance)).toBe(posted)
    }
  })

  it("never overdraws chequing", () => {
    for (let week = 0; week < 104; week++) {
      const data = generateDemoData(new Date(2026, 0, 1 + week * 7))
      const lowest = Math.min(...data.chart["acct-chequing"].map((p) => p.balance))
      expect(lowest).toBeGreaterThan(0)
    }
  })

  it("pays the card in full each month", () => {
    const data = generateDemoData(TODAY)
    const payments = data.transactions.filter(
      (t) => t.accountId === "acct-visa" && t.description === "Visa statement payment",
    )
    expect(payments.length).toBeGreaterThanOrEqual(12)
    expect(payments.every((p) => p.date.endsWith("-22"))).toBe(true)
  })

  it("counts only real spending in budgets: no transfers or failed payments", () => {
    const data = generateDemoData(TODAY)
    const key = "2026-10" // November 2026
    const fromTransactions = data.transactions
      .filter((t) => t.date.startsWith("2026-11") && t.amount < 0 && t.category === "Groceries" && t.status !== "failed")
      .reduce((sum, t) => sum - cents(t.amount), 0)
    const budget = data.budgetsByMonth[key].find((b) => b.category === "Groceries")!
    expect(cents(budget.spent)).toBe(fromTransactions)
    expect(data.budgetsByMonth[key].some((b) => b.category === "Transfer")).toBe(false)
  })

  it("only marks the last two days as pending", () => {
    const data = generateDemoData(TODAY)
    const pending = data.transactions.filter((t) => t.status === "pending")
    expect(pending.length).toBeGreaterThan(0)
    expect(pending.every((t) => t.date >= "2026-12-06")).toBe(true)
  })
})
