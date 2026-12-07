// One-time codes for the sign-in demo.
//
// There is no server in this demo, so the "sent" code is shown on screen
// instead of emailed. The rules match what a real verifier should enforce:
// codes are random, expire, allow a limited number of attempts, and can only
// be resent after a cooldown.

export const OTP_LENGTH = 6
export const OTP_TTL_MS = 5 * 60_000
export const OTP_MAX_ATTEMPTS = 5
export const OTP_RESEND_COOLDOWN_MS = 30_000

export interface OtpChallenge {
  code: string
  issuedAt: number
  attempts: number
}

export type OtpResult =
  | { ok: true }
  | { ok: false; reason: "incorrect"; attemptsLeft: number }
  | { ok: false; reason: "expired" | "locked" }

/** A random code from the browser's cryptographic RNG (not Math.random). */
export function generateCode(random: (buf: Uint32Array) => Uint32Array = (b) => crypto.getRandomValues(b)): string {
  const [n] = random(new Uint32Array(1))
  return String(n % 10 ** OTP_LENGTH).padStart(OTP_LENGTH, "0")
}

export function issueChallenge(now: number, code = generateCode()): OtpChallenge {
  return { code, issuedAt: now, attempts: 0 }
}

/** Check a submitted code. Returns the result and the updated challenge. */
export function verifyCode(challenge: OtpChallenge, submitted: string, now: number): [OtpResult, OtpChallenge] {
  if (challenge.attempts >= OTP_MAX_ATTEMPTS) return [{ ok: false, reason: "locked" }, challenge]
  if (now - challenge.issuedAt > OTP_TTL_MS) return [{ ok: false, reason: "expired" }, challenge]

  const next = { ...challenge, attempts: challenge.attempts + 1 }
  if (submitted === challenge.code) return [{ ok: true }, next]
  if (next.attempts >= OTP_MAX_ATTEMPTS) return [{ ok: false, reason: "locked" }, next]
  return [{ ok: false, reason: "incorrect", attemptsLeft: OTP_MAX_ATTEMPTS - next.attempts }, next]
}

export const canResend = (challenge: OtpChallenge, now: number) => now - challenge.issuedAt >= OTP_RESEND_COOLDOWN_MS

/** "shruti@example.com" → "s•••••@example.com", so the screen confirms where the code went without echoing it all. */
export function maskEmail(email: string): string {
  const [user, domain] = email.split("@")
  if (!domain) return email
  return `${user.slice(0, 1)}${"•".repeat(Math.max(user.length - 1, 1))}@${domain}`
}

export const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
export const MIN_PASSWORD_LENGTH = 8
