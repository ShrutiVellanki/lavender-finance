// Demo data: one believable year in the life of a Toronto renter.
//
// Persona: a salaried tech worker who rents downtown, takes the TTC, pays off a
// student loan, and is saving for a first home (FHSA + TFSA, with a group RRSP
// through work). Money moves the way it does in real life:
//
//   • paid every second Friday; group RRSP comes off each paycheque
//   • rent on the 1st, Hydro mid-month (higher in winter), phone, internet,
//     streaming and gym on fixed days, most spending on a credit card
//   • the card is paid in full each month from chequing
//   • savings move on fixed days; investments follow one shared, seeded market
//   • a March bonus, an April tax refund, a July trip, December gifts
//
// Everything is computed in integer cents and every balance is the running
// sum of its transactions (plus interest or market moves where noted), so the
// numbers on every page agree with each other.

import type {
  AccountData,
  BudgetCategory,
  ChartData,
  SpendingSummary,
  Transaction,
  TransactionCategory,
  TransactionStatus,
  UserSettings,
} from "../../types"
import { centsBetween, chance, normal, pickWeighted, rngFor, type Rng } from "./rng"

// ─── Calendar helpers (local dates, no time-zone drift) ───

const pad = (n: number) => String(n).padStart(2, "0")
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const dayNumber = (d: Date) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000)
const lastDayOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6

// ─── Persona ───

const ACCOUNTS = {
  chequing: { id: "acct-chequing", name: "Everyday Chequing", type: "depository", subtype: "checking" },
  savings: { id: "acct-savings", name: "High-Interest Savings", type: "depository", subtype: "savings" },
  visa: { id: "acct-visa", name: "Cash Back Visa", type: "credit", subtype: "credit_card" },
  tfsa: { id: "acct-tfsa", name: "TFSA", type: "brokerage", subtype: "tfsa" },
  rrsp: { id: "acct-rrsp", name: "Group RRSP", type: "brokerage", subtype: "rrsp" },
  fhsa: { id: "acct-fhsa", name: "FHSA", type: "brokerage", subtype: "fhsa" },
  osap: { id: "acct-osap", name: "OSAP Student Loan", type: "loan", subtype: "student_loan" },
} as const
type AccountKey = keyof typeof ACCOUNTS

/** Balances on the first simulated day, in dollars. */
const OPENING: Record<AccountKey, number> = {
  chequing: 6_500,
  savings: 14_000,
  visa: -1_350,
  tfsa: 31_000,
  rrsp: 22_500,
  fhsa: 9_000,
  osap: -16_800,
}

const EMPLOYER = "Northwind Labs"
/** A known payday; every 14 days before or after it is also a payday. */
const PAY_ANCHOR = new Date(2026, 0, 9)
const NET_PAY = 2_864.37
/** CPP and EI max out in the fall, so take-home pay rises in Nov–Dec. */
const NET_PAY_AFTER_CPP_EI_MAX = 3_050.77
const GROUP_RRSP_PER_PAY = 442.3 // 5% employee + 5% employer match

const RENT = 2_450
const SAVINGS_INTEREST_RATE = 0.0275
const OSAP_RATE = 0.0545
const OSAP_PAYMENT = 312

/** One shared market: daily drift and volatility of a broad equity index. */
const MARKET_DRIFT = 0.07 / 252
const MARKET_VOL = 0.12 / Math.sqrt(252)
const BETA: Partial<Record<AccountKey, number>> = { tfsa: 1, rrsp: 0.85, fhsa: 0.6 }

/** Days simulated, and days shown in the balance charts. */
const SIM_DAYS = 400
const CHART_DAYS = 365

// Merchants: [name, weight]. Amounts are drawn per merchant below.
const GROCERS = [["No Frills", 40], ["Loblaws", 20], ["Farm Boy", 15], ["T&T Supermarket", 15], ["Costco", 10]] as const
const GROCER_RANGE: Record<string, [number, number]> = {
  "No Frills": [42, 115], "Loblaws": [28, 92], "Farm Boy": [24, 72], "T&T Supermarket": [31, 88], "Costco": [118, 264],
}
const COFFEE = [["Balzac's Coffee", 3], ["Pilot Coffee Roasters", 2], ["Tim Hortons", 4]] as const
const RESTAURANTS = [["Pai Northern Thai", 2], ["Banh Mi Boys", 3], ["Pizzeria Libretto", 2], ["Kinton Ramen", 3], ["Mother's Dumplings", 2], ["Bar Raval", 1]] as const
const DELIVERY = [["Uber Eats", 3], ["DoorDash", 2]] as const
const SHOPS = [["Uniqlo", 3], ["Indigo", 3], ["MEC", 2], ["Simons", 1], ["Canadian Tire", 2]] as const

export interface DemoData {
  accounts: AccountData
  chart: ChartData
  transactions: Transaction[]
  budgetsByMonth: Record<string, BudgetCategory[]>
  spendingSummary: SpendingSummary[]
  settings: UserSettings
}

export const BUDGET_LIMITS: { category: TransactionCategory; limit: number }[] = [
  { category: "Housing", limit: 2_500 },
  { category: "Groceries", limit: 650 },
  { category: "Dining", limit: 380 },
  { category: "Transport", limit: 220 },
  { category: "Utilities", limit: 260 },
  { category: "Shopping", limit: 300 },
  { category: "Health", limit: 110 },
  { category: "Entertainment", limit: 90 },
  { category: "Travel", limit: 250 },
]

export function generateDemoData(today: Date = new Date()): DemoData {
  const bal = Object.fromEntries(
    Object.entries(OPENING).map(([k, v]) => [k, Math.round(v * 100)]),
  ) as Record<AccountKey, number>

  const transactions: Transaction[] = []
  const chart: ChartData = Object.fromEntries(Object.values(ACCOUNTS).map((a) => [a.id, []]))
  let visaStatementOwed = -bal.visa // paid on the 22nd, set when the statement closes on the 28th

  for (let back = SIM_DAYS - 1; back >= 0; back--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back)
    const date = ymd(d)
    const dom = d.getDate()
    const month = d.getMonth() // 0 = January
    let seq = 0

    /** Record a transaction and apply it to the balance (failed ones are shown but not applied). */
    const post = (
      key: AccountKey,
      cents: number,
      merchant: string,
      description: string,
      category: TransactionCategory,
      opts: { card?: boolean } = {},
    ) => {
      let status: TransactionStatus = "completed"
      if (opts.card) {
        if (chance(rngFor(date, `fail:${seq}`), 0.004)) status = "failed"
        else if (back <= 1) status = "pending" // the last two days haven't settled yet
      }
      seq += 1
      transactions.push({
        id: `tx-${date}-${pad(seq)}`,
        accountId: ACCOUNTS[key].id,
        description,
        amount: cents / 100,
        date,
        category,
        status,
        merchant,
      })
      if (status !== "failed") bal[key] += cents
    }
    /** A purchase on the Visa. */
    const card = (rng: Rng, merchant: string, lo: number, hi: number, category: TransactionCategory, description = merchant) =>
      post("visa", -centsBetween(rng, lo, hi), merchant, description, category, { card: true })
    const cardFixed = (merchant: string, dollars: number, category: TransactionCategory, description = merchant) =>
      post("visa", -Math.round(dollars * 100), merchant, description, category, { card: true })
    /** Money moving between the persona's own accounts. */
    const transfer = (from: AccountKey, to: AccountKey, dollars: number, description: string) => {
      const cents = Math.round(dollars * 100)
      post(from, -cents, ACCOUNTS[to].name, description, "Transfer")
      post(to, cents, ACCOUNTS[from].name, description, "Transfer")
    }

    // ── Income ──
    const payday = (((dayNumber(d) - dayNumber(PAY_ANCHOR)) % 14) + 14) % 14 === 0
    if (payday) {
      const net = month >= 10 ? NET_PAY_AFTER_CPP_EI_MAX : NET_PAY
      post("chequing", Math.round(net * 100), EMPLOYER, "Payroll deposit", "Income")
      post("rrsp", Math.round(GROUP_RRSP_PER_PAY * 100), EMPLOYER, "Group RRSP contribution (incl. employer match)", "Transfer")
      transfer("chequing", "savings", 200, "Auto-save")
    }
    if (month === 2 && dom === 13) post("chequing", 518_055, EMPLOYER, "Annual bonus", "Income")
    if (month === 2 && dom === 17) transfer("chequing", "tfsa", 3_000, "TFSA contribution (bonus)")
    if (month === 3 && dom === 24) post("chequing", 143_682, "Canada Revenue Agency", "Income tax refund", "Income")

    // ── Housing & bills ──
    if (dom === 1) post("chequing", -RENT * 100, "Landlord", "Rent (Interac e-Transfer)", "Housing")
    if (dom === 3) cardFixed("Sonnet Insurance", 24.5, "Housing", "Tenant insurance")
    if (dom === 1) cardFixed("PRESTO", 156, "Transport", "TTC monthly pass")
    if (dom === 5) cardFixed("GoodLife Fitness", 62.14, "Health", "Gym membership")
    if (dom === 8) cardFixed("Spotify", 13.55, "Entertainment", "Spotify Premium")
    if (dom === 15) cardFixed("Netflix", 18.63, "Entertainment", "Netflix Standard")
    if (dom === 18) cardFixed("Rogers", 84.75, "Utilities", "Home internet")
    if (dom === 20) cardFixed("Freedom Mobile", 45.2, "Utilities", "Phone plan")
    if (dom === 12) {
      // Electric heat: winter bills run higher, with a smaller bump for summer A/C.
      const seasonal = [52, 48, 30, 12, 0, 6, 22, 24, 4, 2, 18, 40][month]
      post("chequing", -centsBetween(rngFor(date, "hydro"), 52 + seasonal, 64 + seasonal), "Toronto Hydro", "Electricity (pre-authorized)", "Utilities")
    }

    // ── Saving & debt ──
    if (dom === 3) {
      transfer("chequing", "tfsa", 300, "TFSA contribution")
      transfer("chequing", "fhsa", 666.67, "FHSA contribution")
    }
    if (dom === 25) {
      bal.osap -= Math.round((-bal.osap * OSAP_RATE) / 12) // interest accrues on the loan
      transfer("chequing", "osap", OSAP_PAYMENT, "OSAP loan payment")
    }
    if (dom === 22 && visaStatementOwed > 0) {
      transfer("chequing", "visa", visaStatementOwed / 100, "Visa statement payment")
      visaStatementOwed = 0
    }

    // ── Everyday spending (on the Visa) ──
    const weekend = isWeekend(d)
    const winter = month === 11 || month <= 2
    const december = month === 11
    const onTrip = month === 6 && dom >= 11 && dom <= 17

    const g = rngFor(date, "groceries")
    if (chance(g, weekend ? 0.45 : 0.22)) {
      const store = pickWeighted(g, GROCERS)
      const [lo, hi] = GROCER_RANGE[store]
      card(g, store, lo, hi, "Groceries")
    }

    const c = rngFor(date, "coffee")
    if (!weekend && !onTrip && chance(c, 0.4)) card(c, pickWeighted(c, COFFEE), 3.45, 7.35, "Dining")

    const r = rngFor(date, "restaurants")
    if (chance(r, onTrip ? 0.9 : weekend ? 0.35 : 0.14)) {
      const place = onTrip ? pickWeighted(r, [["The Bicycle Thief", 1], ["Lobster Shack", 1], ["Edna", 1]] as const) : pickWeighted(r, RESTAURANTS)
      card(r, place, 19, onTrip ? 96 : 74, "Dining")
    }

    const del = rngFor(date, "delivery")
    if (chance(del, winter ? 0.11 : 0.06)) card(del, pickWeighted(del, DELIVERY), 24, 56, "Dining")

    const u = rngFor(date, "rides")
    if (chance(u, winter ? 0.09 : 0.05)) card(u, "Uber", 13.8, 38.4, "Transport", "Uber trip")

    const s = rngFor(date, "shopping")
    const shopBoost = december ? 2 : 1
    if (chance(s, 0.06 * shopBoost)) card(s, "Amazon.ca", 14.99, 89.99 * (december ? 1.6 : 1), "Shopping", "Amazon.ca order")
    if (chance(s, 0.035 * shopBoost)) {
      const shop = pickWeighted(s, SHOPS)
      card(s, shop, 24, 148 * (december ? 1.5 : 1), "Shopping")
    }

    const h = rngFor(date, "health")
    if (chance(h, 0.045)) card(h, "Shoppers Drug Mart", 8.97, 46.5, "Health", "Pharmacy")

    const e = rngFor(date, "entertainment")
    if (weekend && chance(e, 0.06)) card(e, "Cineplex", 17.5, 34, "Entertainment", "Movie tickets")

    // ── Once-a-year moments ──
    if (month === 4 && dom === 6) cardFixed("Bike Share Toronto", 120, "Transport", "Annual membership")
    if (month === 4 && dom === 14) cardFixed("Porter Airlines", 389.4, "Travel", "Flight YTZ–YHZ")
    if (month === 4 && dom === 16) cardFixed("Airbnb", 742.18, "Travel", "Halifax stay, Jul 11–17")
    if (month === 6 && dom === 11) cardFixed("UP Express", 12.35, "Transport", "Union to Pearson")
    if (month === 9 && dom === 9) cardFixed("Air Canada", 312.66, "Travel", "Flight home for the holidays")
    if ((month === 1 && dom === 20) || (month === 8 && dom === 12)) cardFixed("Ticketmaster", 142.8, "Entertainment", "Concert tickets")
    if (month === 11 && dom === 26) cardFixed("Best Buy", 329.99, "Shopping", "Boxing Day")

    // ── End of day ──
    if (dom === 28) visaStatementOwed = Math.max(0, -bal.visa)
    if (dom === lastDayOfMonth(d)) {
      post("savings", Math.round((bal.savings * SAVINGS_INTEREST_RATE) / 12), "High-Interest Savings", "Interest paid", "Income")
    }
    if (!isWeekend(d)) {
      const move = MARKET_DRIFT + MARKET_VOL * normal(rngFor(date, "market"))
      for (const [key, beta] of Object.entries(BETA) as [AccountKey, number][]) {
        bal[key] = Math.round(bal[key] * (1 + beta * move))
      }
    }
    if (back < CHART_DAYS) {
      for (const key of Object.keys(ACCOUNTS) as AccountKey[]) {
        chart[ACCOUNTS[key].id].push({ date, balance: bal[key] / 100 })
      }
    }
  }

  transactions.sort((a, b) => (a.date === b.date ? b.id.localeCompare(a.id) : b.date.localeCompare(a.date)))

  const accounts: AccountData = Object.fromEntries(
    (Object.keys(ACCOUNTS) as AccountKey[]).map((key) => [
      ACCOUNTS[key].id,
      { ...ACCOUNTS[key], current_balance: bal[key] / 100 },
    ]),
  )

  return {
    accounts,
    chart,
    transactions,
    budgetsByMonth: buildBudgets(transactions, today),
    spendingSummary: buildSpendingSummary(transactions, today),
    settings: {
      name: "Shruti Vellanki",
      email: "shruti@example.com",
      phone: "+1 (416) 555-0147",
      currency: "CAD",
    },
  }
}

/** Spending counts purchases only: money leaving an account, excluding transfers and failed payments. */
const isSpending = (tx: Transaction) => tx.amount < 0 && tx.category !== "Transfer" && tx.status !== "failed"
const toDollars = (cents: number) => Math.round(cents) / 100

function buildBudgets(transactions: Transaction[], today: Date): Record<string, BudgetCategory[]> {
  const spentCents: Record<string, Record<string, number>> = {}
  for (const tx of transactions) {
    if (!isSpending(tx)) continue
    const [y, m] = tx.date.split("-").map(Number)
    const key = `${y}-${m - 1}`
    spentCents[key] ??= {}
    spentCents[key][tx.category] = (spentCents[key][tx.category] ?? 0) + Math.round(-tx.amount * 100)
  }

  // The past 12 months plus the rest of this year (future months start at zero).
  const result: Record<string, BudgetCategory[]> = {}
  for (let i = -12; i <= 11 - today.getMonth(); i++) {
    const d = new Date(today.getFullYear(), today.getMonth() + i, 1)
    const key = `${d.getFullYear()}-${d.getMonth()}`
    result[key] = BUDGET_LIMITS.map(({ category, limit }) => ({
      category,
      limit,
      spent: toDollars(spentCents[key]?.[category] ?? 0),
    }))
  }
  return result
}

function buildSpendingSummary(transactions: Transaction[], today: Date): SpendingSummary[] {
  const cutoff = ymd(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 30))
  const totals: Record<string, number> = {}
  for (const tx of transactions) {
    if (tx.date >= cutoff && isSpending(tx)) {
      totals[tx.category] = (totals[tx.category] ?? 0) + Math.round(-tx.amount * 100)
    }
  }
  return BUDGET_LIMITS.map(({ category }) => ({ category, amount: toDollars(totals[category] ?? 0) }))
}
