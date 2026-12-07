import { Routes, Route } from "react-router-dom"
import Dashboard from "@/features/dashboard/pages/Dashboard"
import Accounts from "@/features/accounts/pages/Accounts"
import AccountDetail from "@/features/accounts/pages/AccountDetail"
import Transactions from "@/features/transactions/pages/Transactions"
import Budget from "@/features/budget/pages/Budget"
import Cards from "@/features/cards/pages/Cards"
import Settings from "@/features/settings/pages/Settings"
import NotFound from "@/app/NotFound"
import Login from "@/features/auth/pages/Login"
import { RequireAuth } from "@/features/auth/auth"

export function AppRouter() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<RequireAuth><Dashboard /></RequireAuth>} />
      <Route path="/accounts" element={<RequireAuth><Accounts /></RequireAuth>} />
      <Route path="/accounts/:id" element={<RequireAuth><AccountDetail /></RequireAuth>} />
      <Route path="/transactions" element={<RequireAuth><Transactions /></RequireAuth>} />
      <Route path="/budget" element={<RequireAuth><Budget /></RequireAuth>} />
      <Route path="/cards" element={<RequireAuth><Cards /></RequireAuth>} />
      <Route path="/settings" element={<RequireAuth><Settings /></RequireAuth>} />
      <Route path="*" element={<RequireAuth><NotFound /></RequireAuth>} />
    </Routes>
  )
}
