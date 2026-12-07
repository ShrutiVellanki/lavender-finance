import React from "react"
import { BrowserRouter } from "react-router-dom"
import { ThemeProvider } from "@/shared/components/ThemeProvider"
import { CurrencyProvider } from "@/shared/context/currency"
import { AuthProvider } from "@/features/auth/auth"

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <BrowserRouter>
      <ThemeProvider defaultTheme="dark">
        <CurrencyProvider>
          <AuthProvider>
            {children}
          </AuthProvider>
        </CurrencyProvider>
      </ThemeProvider>
    </BrowserRouter>
  )
}
