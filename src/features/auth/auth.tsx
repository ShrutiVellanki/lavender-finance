import { createContext, useCallback, useContext, useState, type ReactNode } from "react"
import { Navigate, useLocation } from "react-router-dom"

// The session lives in sessionStorage, so closing the tab signs you out, the
// way banking apps behave. It holds no password: only how you got in.

export type Session = { mode: "demo" } | { mode: "signed-in"; email: string }

const STORAGE_KEY = "brightside-session"

function loadSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

interface AuthContextValue {
  session: Session | null
  signIn: (session: Session) => void
  signOut: () => void
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(loadSession)

  const signIn = useCallback((next: Session) => {
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next)) } catch { /* private mode: session lasts until reload */ }
    setSession(next)
  }, [])

  const signOut = useCallback(() => {
    try { sessionStorage.removeItem(STORAGE_KEY) } catch { /* noop */ }
    setSession(null)
  }, [])

  return <AuthContext.Provider value={{ session, signIn, signOut }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider")
  return ctx
}

/** Sends visitors without a session to /login, remembering where they were headed. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const location = useLocation()
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  return <>{children}</>
}
