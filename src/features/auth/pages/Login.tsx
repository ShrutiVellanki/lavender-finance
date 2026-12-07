import { useEffect, useRef, useState, type FormEvent } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { Eye, EyeOff, Info, ArrowLeft } from "lucide-react"
import { Button } from "@/shared/components/Button"
import PinInput from "@/shared/components/PinCode/PinCode"
import { useDocumentTitle } from "@/shared/hooks/useDocumentTitle"
import { useAuth } from "../auth"
import {
  OTP_LENGTH,
  OTP_RESEND_COOLDOWN_MS,
  MIN_PASSWORD_LENGTH,
  canResend,
  isValidEmail,
  issueChallenge,
  maskEmail,
  verifyCode,
  type OtpChallenge,
  type OtpResult,
} from "../otp"

const inputCls =
  "w-full h-11 rounded-lg border border-input bg-background px-3 text-[15px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1 ring-offset-background aria-[invalid=true]:border-destructive"

function BrandMark() {
  return (
    <svg width="36" height="36" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <circle cx="16" cy="16" r="14.5" fill="#fff0a3" stroke="#0a0a0a" strokeWidth="3" />
      <path d="M8.5 20.5l5-5 3.5 3.5 6.5-7" stroke="#0a0a0a" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M19 11.5h4.5V16" stroke="#0a0a0a" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function DemoNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-2.5 rounded-lg bg-brand-yellow-soft text-brand-ink px-3.5 py-3 text-[13px] leading-snug">
      <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
      <div>{children}</div>
    </div>
  )
}

export default function Login() {
  const { t } = useTranslation()
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? "/"

  const [step, setStep] = useState<"credentials" | "verify">("credentials")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})
  const [challenge, setChallenge] = useState<OtpChallenge | null>(null)
  const [code, setCode] = useState("")
  const [pinKey, setPinKey] = useState(0) // remount the code input to clear it
  const [otpError, setOtpError] = useState<Exclude<OtpResult, { ok: true }> | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const headingRef = useRef<HTMLHeadingElement>(null)

  useDocumentTitle(step === "verify" ? t("auth.verifyTitle") : t("auth.signInTitle"))

  // Move focus to the new heading when the step changes, for screen-reader and keyboard users.
  // Skipped on first load, where the email field gets focus instead.
  const firstRender = useRef(true)
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return }
    headingRef.current?.focus()
  }, [step])

  // Tick once a second on the code step, for the resend countdown.
  useEffect(() => {
    if (step !== "verify") return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [step])

  const finish = (session: Parameters<typeof signIn>[0]) => {
    signIn(session)
    navigate(from, { replace: true })
  }

  const submitCredentials = (e: FormEvent) => {
    e.preventDefault()
    const next: typeof errors = {}
    if (!isValidEmail(email)) next.email = t("auth.errorEmail")
    if (password.length < MIN_PASSWORD_LENGTH) next.password = t("auth.errorPassword", { min: MIN_PASSWORD_LENGTH })
    setErrors(next)
    if (Object.keys(next).length) return
    // Nothing is sent anywhere in the demo; drop the password as soon as it's checked.
    setPassword("")
    setChallenge(issueChallenge(Date.now()))
    setCode("")
    setOtpError(null)
    setStep("verify")
  }

  // Verify as soon as all six digits are in.
  useEffect(() => {
    if (!challenge || code.length !== OTP_LENGTH) return
    const [result, updated] = verifyCode(challenge, code, Date.now())
    setChallenge(updated)
    if (result.ok) {
      finish({ mode: "signed-in", email: email.trim() })
      return
    }
    setOtpError(result)
    setCode("")
    setPinKey((k) => k + 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run only when a full code is entered
  }, [code])

  const resend = () => {
    setChallenge(issueChallenge(Date.now()))
    setOtpError(null)
    setCode("")
    setPinKey((k) => k + 1)
  }

  const backToCredentials = () => {
    setStep("credentials")
    setChallenge(null)
    setOtpError(null)
  }

  const locked = otpError?.reason === "locked"
  const otpMessage = !otpError ? null
    : otpError.reason === "incorrect" ? t("auth.errorCode", { count: otpError.attemptsLeft })
      : otpError.reason === "expired" ? t("auth.errorExpired")
        : t("auth.errorLocked")
  const resendIn = challenge ? Math.max(0, Math.ceil((OTP_RESEND_COOLDOWN_MS - (now - challenge.issuedAt)) / 1000)) : 0

  return (
    <div className="min-h-screen bg-lavenderDawn-base dark:bg-lavenderMoon-base flex items-center justify-center px-4 py-10">
      <main className="w-full max-w-[400px]">
        <div className="flex items-center gap-2.5 mb-8">
          <BrandMark />
          <span className="text-[18px] font-extrabold tracking-[-0.02em] text-foreground">Brightside Finance</span>
        </div>

        <div className="rounded-xl border border-lavenderDawn-highlightMed dark:border-lavenderMoon-highlightMed bg-card p-6 sm:p-8 shadow-sm">
          {step === "credentials" ? (
            <>
              <h1 ref={headingRef} tabIndex={-1} className="text-[26px] font-extrabold tracking-[-0.03em] text-foreground outline-none">
                {t("auth.signInTitle")}
              </h1>
              <p className="mt-1 text-[14px] text-muted-foreground">{t("auth.signInSubtitle")}</p>

              <div className="mt-5">
                <DemoNote>{t("auth.demoNote", { min: MIN_PASSWORD_LENGTH })}</DemoNote>
              </div>

              <form onSubmit={submitCredentials} noValidate className="mt-6 space-y-4">
                <div>
                  <label htmlFor="email" className="block mb-1.5 text-[13px] font-semibold text-foreground">{t("auth.email")}</label>
                  <input
                    id="email" type="email" autoComplete="username" inputMode="email" value={email} autoFocus={!challenge}
                    onChange={(e) => setEmail(e.target.value)}
                    aria-invalid={!!errors.email} aria-describedby={errors.email ? "email-error" : undefined}
                    className={inputCls} placeholder="you@example.com"
                  />
                  {errors.email && <p id="email-error" className="mt-1.5 text-[13px] text-destructive">{errors.email}</p>}
                </div>
                <div>
                  <label htmlFor="password" className="block mb-1.5 text-[13px] font-semibold text-foreground">{t("auth.password")}</label>
                  <div className="relative">
                    <input
                      id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      aria-invalid={!!errors.password} aria-describedby={errors.password ? "password-error" : undefined}
                      className={`${inputCls} pr-11`}
                    />
                    <button
                      type="button" onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? t("auth.hidePassword") : t("auth.showPassword")} aria-pressed={showPassword}
                      className="absolute inset-y-0 right-0 w-11 flex items-center justify-center text-muted-foreground hover:text-foreground"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {errors.password && <p id="password-error" className="mt-1.5 text-[13px] text-destructive">{errors.password}</p>}
                </div>
                <Button type="submit" size="lg" className="w-full h-11 text-[14px] font-semibold">{t("auth.continue")}</Button>
              </form>

              <div className="my-5 flex items-center gap-3 text-[12px] font-medium uppercase tracking-wider text-muted-foreground">
                <span className="h-px flex-1 bg-lavenderDawn-highlightMed dark:bg-lavenderMoon-highlightMed" />
                {t("auth.or")}
                <span className="h-px flex-1 bg-lavenderDawn-highlightMed dark:bg-lavenderMoon-highlightMed" />
              </div>

              <Button
                type="button" variant="outline" size="lg"
                onClick={() => finish({ mode: "demo" })}
                className="w-full h-11 text-[14px] font-semibold"
              >
                {t("auth.viewDemo")}
              </Button>
              <p className="mt-2 text-center text-[12px] text-muted-foreground">{t("auth.viewDemoHint")}</p>
            </>
          ) : (
            <>
              <button
                type="button" onClick={backToCredentials}
                className="-ml-1 mb-3 inline-flex items-center gap-1 rounded px-1 text-[13px] font-medium text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" /> {t("auth.differentEmail")}
              </button>
              <h1 ref={headingRef} tabIndex={-1} className="text-[26px] font-extrabold tracking-[-0.03em] text-foreground outline-none">
                {t("auth.verifyTitle")}
              </h1>
              <p className="mt-1 text-[14px] text-muted-foreground">
                {t("auth.verifySubtitle", { length: OTP_LENGTH, email: maskEmail(email.trim()) })}
              </p>

              {challenge && !locked && (
                <div className="mt-5">
                  <DemoNote>
                    {t("auth.demoCode")}{" "}
                    <strong className="font-mono text-[15px] tracking-[0.15em]">{challenge.code}</strong>
                  </DemoNote>
                </div>
              )}

              <div className="mt-6">
                <PinInput
                  key={pinKey}
                  length={OTP_LENGTH}
                  onChange={setCode}
                  disabled={locked}
                  label={t("auth.codeLabel")}
                />
              </div>

              <div aria-live="assertive" className="min-h-[1.5rem] mt-3">
                {otpMessage && <p role="alert" className="text-[13px] text-destructive">{otpMessage}</p>}
              </div>

              <div className="mt-2 text-[13px] text-muted-foreground">
                {locked ? (
                  <Button type="button" variant="outline" onClick={backToCredentials} className="w-full h-11">{t("auth.startOver")}</Button>
                ) : challenge && canResend(challenge, now) ? (
                  <button type="button" onClick={resend} className="font-semibold text-foreground underline underline-offset-4">
                    {t("auth.resend")}
                  </button>
                ) : (
                  <span>{t("auth.resendIn", { seconds: resendIn })}</span>
                )}
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
