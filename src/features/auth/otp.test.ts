import { describe, expect, it } from "vitest"
import {
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_TTL_MS,
  canResend,
  generateCode,
  isValidEmail,
  issueChallenge,
  maskEmail,
  verifyCode,
} from "./otp"

const T0 = 1_000_000

describe("one-time codes", () => {
  it("are six digits, zero-padded, from the crypto RNG", () => {
    expect(generateCode(() => new Uint32Array([42]))).toBe("000042")
    expect(generateCode()).toMatch(/^\d{6}$/)
  })

  it("accept the right code", () => {
    const [result] = verifyCode(issueChallenge(T0, "123456"), "123456", T0 + 1000)
    expect(result).toEqual({ ok: true })
  })

  it("count down attempts, then lock", () => {
    let challenge = issueChallenge(T0, "123456")
    for (let i = 1; i < OTP_MAX_ATTEMPTS; i++) {
      const [result, next] = verifyCode(challenge, "000000", T0)
      expect(result).toEqual({ ok: false, reason: "incorrect", attemptsLeft: OTP_MAX_ATTEMPTS - i })
      challenge = next
    }
    const [last, locked] = verifyCode(challenge, "000000", T0)
    expect(last).toEqual({ ok: false, reason: "locked" })
    // Once locked, even the right code is refused.
    expect(verifyCode(locked, "123456", T0)[0]).toEqual({ ok: false, reason: "locked" })
  })

  it("expire", () => {
    const [result] = verifyCode(issueChallenge(T0, "123456"), "123456", T0 + OTP_TTL_MS + 1)
    expect(result).toEqual({ ok: false, reason: "expired" })
  })

  it("can only be resent after the cooldown", () => {
    const challenge = issueChallenge(T0)
    expect(canResend(challenge, T0 + OTP_RESEND_COOLDOWN_MS - 1)).toBe(false)
    expect(canResend(challenge, T0 + OTP_RESEND_COOLDOWN_MS)).toBe(true)
  })
})

describe("form helpers", () => {
  it("mask the email the code was sent to", () => {
    expect(maskEmail("shruti@example.com")).toBe("s•••••@example.com")
    expect(maskEmail("a@b.co")).toBe("a•@b.co")
  })

  it("validate email addresses", () => {
    expect(isValidEmail("you@example.com")).toBe(true)
    expect(isValidEmail(" you@example.com ")).toBe(true)
    expect(isValidEmail("you@example")).toBe(false)
    expect(isValidEmail("not an email")).toBe(false)
  })
})
