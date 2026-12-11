import crypto from "node:crypto";
import type { UserRole } from "@/types";

// Server-only secrets (never exposed to browser)
function getQrSecret(): string {
  return (
    process.env.QR_HMAC_SECRET ||
    "rtc-queueless-ai-dev-qr-hmac-secret-32chars-minimum-key"
  );
}

function getSessionSecret(): string {
  return (
    process.env.SESSION_SIGNING_SECRET ||
    "rtc-queueless-ai-dev-session-signing-secret-32chars-key"
  );
}

// =============================================================================
// 1. Rotating QR Code & 6-Digit Backup Code (60s window + 60s grace)
// =============================================================================
export const QR_ROTATION_SECONDS = 60;

export function getTimeWindow(nowMs = Date.now()): number {
  return Math.floor(nowMs / (QR_ROTATION_SECONDS * 1000));
}

export function generateQrCodeForWindow(windowIndex: number): string {
  const hmac = crypto
    .createHmac("sha256", getQrSecret())
    .update(`RTC_CAFE_QR_V1:${windowIndex}`)
    .digest("hex"); // 64 hex chars (>= 32 chars)
  return `QLAI-${windowIndex}-${hmac.slice(0, 40)}`;
}

export function generateBackupCodeForWindow(windowIndex: number): string {
  const digest = crypto
    .createHmac("sha256", getQrSecret())
    .update(`RTC_CAFE_BACKUP_V1:${windowIndex}`)
    .digest();
  // Dynamic truncation into 6 digits
  const num = digest.readUInt32BE(0) % 1000000;
  return String(num).padStart(6, "0");
}

export function getCurrentQrBundle(nowMs = Date.now()) {
  const win = getTimeWindow(nowMs);
  const windowEndMs = (win + 1) * QR_ROTATION_SECONDS * 1000;
  const secondsRemaining = Math.max(0, Math.ceil((windowEndMs - nowMs) / 1000));
  return {
    windowIndex: win,
    qrCode: generateQrCodeForWindow(win),
    backupCode: generateBackupCodeForWindow(win),
    secondsRemaining,
    rotatesAt: new Date(windowEndMs).toISOString(),
  };
}

/**
 * Verifies a scanned QR code or 6-digit backup code.
 * Accepts CURRENT window and PREVIOUS window (60s grace period).
 */
export function verifyQrOrBackupCode(
  input: string,
  nowMs = Date.now()
): { valid: boolean; method: "qr" | "backup_code" | null; reason?: string } {
  const trimmed = input.trim();
  if (!trimmed) return { valid: false, method: null, reason: "Empty code" };

  const currentWin = getTimeWindow(nowMs);
  const validWindows = [currentWin, currentWin - 1];

  // Check 6-digit backup code
  if (/^\d{6}$/.test(trimmed)) {
    for (const w of validWindows) {
      const expected = generateBackupCodeForWindow(w);
      if (timingSafeEqualStr(trimmed, expected)) {
        return { valid: true, method: "backup_code" };
      }
    }
    return { valid: false, method: "backup_code", reason: "Expired or invalid 6-digit code" };
  }

  // Extract QR payload if URL or raw code
  let payload = trimmed;
  try {
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      const u = new URL(trimmed);
      payload = u.searchParams.get("qr") || trimmed;
    }
  } catch {
    // keep raw trimmed
  }

  for (const w of validWindows) {
    const expected = generateQrCodeForWindow(w);
    if (timingSafeEqualStr(payload, expected)) {
      return { valid: true, method: "qr" };
    }
  }

  return {
    valid: false,
    method: "qr",
    reason: "QR code expired or invalid (rotates every 60s). Please scan the live café screen.",
  };
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// =============================================================================
// 2. Geolocation Distance (Haversine, meters)
// =============================================================================
export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// =============================================================================
// 3. Roll Number Validation (e.g. RTC2026BCY077)
// =============================================================================
export const ROLL_NUMBER_REGEX = /^RTC\d{4}[A-Z]{2,5}\d{2,4}$/i;

export function normalizeRollNumber(roll: string): string {
  return roll.trim().toUpperCase();
}

export function isValidRollNumber(roll: string): boolean {
  return ROLL_NUMBER_REGEX.test(roll.trim());
}

// =============================================================================
// 4. Signed Auth Session Cookie (Supports 30-min Staff Idle Auto-Logout)
// =============================================================================
export const SESSION_COOKIE_NAME = "qlai_session";
export const STAFF_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes

export interface AuthTokenPayload {
  userId: string;
  role: UserRole;
  fullName: string;
  rollNumber: string | null;
  tokenVersion: number;
  issuedAt: number;
  lastActiveAt: number;
}

export function signAuthToken(payload: AuthTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyAuthToken(token: string | undefined | null): AuthTokenPayload | null {
  if (!token || !token.includes(".")) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;
  const expected = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  if (!timingSafeEqualStr(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf-8")) as AuthTokenPayload;
    // Enforce 30-minute idle timeout for staff roles
    if (parsed.role !== "customer") {
      if (Date.now() - parsed.lastActiveAt > STAFF_IDLE_TIMEOUT_MS) {
        return null;
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

// =============================================================================
// 5. Razorpay Signature Verification (Server-Only)
// =============================================================================
export function verifyRazorpayPaymentSignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  signature: string
): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret || secret.includes("your_razorpay")) {
    // Demo/test fallback signature format
    const demoExpected = crypto
      .createHmac("sha256", "demo_razorpay_test_secret")
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest("hex");
    return timingSafeEqualStr(signature, demoExpected);
  }
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");
  return timingSafeEqualStr(signature, expected);
}

export function signDemoRazorpayPayment(razorpayOrderId: string, razorpayPaymentId: string): string {
  const secret =
    process.env.RAZORPAY_KEY_SECRET && !process.env.RAZORPAY_KEY_SECRET.includes("your_razorpay")
      ? process.env.RAZORPAY_KEY_SECRET
      : "demo_razorpay_test_secret";
  return crypto
    .createHmac("sha256", secret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");
}

export function verifyRazorpayWebhookSignature(rawBody: string, signature: string): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || "demo_razorpay_webhook_secret";
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  return timingSafeEqualStr(signature, expected);
}

export function generatePickupCode(): string {
  return String(crypto.randomInt(1000, 10000));
}
