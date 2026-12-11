import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { attachSessionCookie } from "@/lib/auth-server";
import { isValidRollNumber, normalizeRollNumber } from "@/lib/security";
import { getStore } from "@/lib/store";
import { getSupabasePublic, isSupabaseConfigured } from "@/lib/supabase";

const sendOtpSchema = z.object({
  action: z.literal("send"),
  rollNumber: z.string().min(6),
  email: z.string().email(),
  fullName: z.string().min(2).max(80).optional(),
});

const verifyOtpSchema = z.object({
  action: z.literal("verify"),
  rollNumber: z.string().min(6),
  email: z.string().email(),
  otp: z.string().length(6),
  fullName: z.string().min(2).max(80).optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const store = getStore();

    if (body?.action === "send") {
      const parsed = sendOtpSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Please enter a valid roll number (e.g. RTC2026BCY077) and email address." },
          { status: 400 }
        );
      }

      const roll = normalizeRollNumber(parsed.data.rollNumber);
      if (!isValidRollNumber(roll)) {
        return NextResponse.json(
          { error: "Invalid roll number format. Expected format like RTC2026BCY077." },
          { status: 400 }
        );
      }

      const email = parsed.data.email.trim().toLowerCase();

      // One account per roll number check: if roll exists with a different email, inform user
      const existing = store.profiles.find((p) => p.roll_number === roll);
      if (existing && !existing.is_active) {
        return NextResponse.json(
          { error: "This account has been blocked by the café owner. Contact the counter." },
          { status: 403 }
        );
      }
      if (existing && existing.email && existing.email.toLowerCase() !== email) {
        return NextResponse.json(
          {
            error: `Roll number ${roll} is already registered to ${maskEmail(existing.email)}. One account per roll number.`,
          },
          { status: 409 }
        );
      }

      // If Supabase is configured, send real Email OTP via Supabase Auth
      if (isSupabaseConfigured()) {
        const supabase = getSupabasePublic();
        if (supabase) {
          const { error } = await supabase.auth.signInWithOtp({
            email,
            options: {
              shouldCreateUser: true,
              data: { roll_number: roll, full_name: parsed.data.fullName || roll },
            },
          });
          if (error) {
            return NextResponse.json(
              { error: `Email OTP error: ${error.message}` },
              { status: 400 }
            );
          }
          return NextResponse.json({
            ok: true,
            mode: "supabase",
            message: `6-digit OTP sent to ${email}.`,
          });
        }
      }

      // Demo Mode: generate a 6-digit OTP and return a hint for testing
      const code = String(crypto.randomInt(100000, 999999));
      store.pendingOtps.set(roll, {
        roll_number: roll,
        email,
        full_name: parsed.data.fullName?.trim() || existing?.full_name || `Student ${roll}`,
        code,
        expires_at: Date.now() + 10 * 60 * 1000,
      });

      return NextResponse.json({
        ok: true,
        mode: "demo",
        demoOtp: code,
        message: `Demo Mode OTP generated for ${email}: ${code}`,
      });
    }

    if (body?.action === "verify") {
      const parsed = verifyOtpSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: "Enter the 6-digit OTP code." }, { status: 400 });
      }

      const roll = normalizeRollNumber(parsed.data.rollNumber);
      const email = parsed.data.email.trim().toLowerCase();

      if (isSupabaseConfigured()) {
        const supabase = getSupabasePublic();
        if (supabase) {
          const { error } = await supabase.auth.verifyOtp({
            email,
            token: parsed.data.otp,
            type: "email",
          });
          if (error) {
            return NextResponse.json({ error: "Invalid or expired OTP." }, { status: 401 });
          }
        }
      } else {
        const pending = store.pendingOtps.get(roll);
        if (!pending || pending.email !== email || pending.expires_at < Date.now()) {
          return NextResponse.json({ error: "OTP expired. Please request a new one." }, { status: 401 });
        }
        if (pending.code !== parsed.data.otp) {
          return NextResponse.json({ error: "Incorrect 6-digit OTP." }, { status: 401 });
        }
        store.pendingOtps.delete(roll);
      }

      // Upsert customer profile (one account per roll number)
      let profile = store.profiles.find((p) => p.roll_number === roll);
      if (!profile) {
        profile = {
          id: `user-${crypto.randomUUID().slice(0, 8)}`,
          role: "customer",
          full_name: parsed.data.fullName?.trim() || `Student ${roll}`,
          roll_number: roll,
          email,
          is_active: true,
          monthly_budget: null,
          token_version: 1,
          last_active_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
        };
        store.profiles.push(profile);
      } else {
        if (!profile.is_active) {
          return NextResponse.json({ error: "Account disabled by owner." }, { status: 403 });
        }
        profile.last_active_at = new Date().toISOString();
      }

      const res = NextResponse.json({ ok: true, user: profile });
      return attachSessionCookie(res, profile);
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Failed to process OTP request." }, { status: 500 });
  }
}

function maskEmail(email: string): string {
  const [name, domain] = email.split("@");
  if (!name || !domain) return "***";
  return `${name.slice(0, 2)}***@${domain}`;
}
