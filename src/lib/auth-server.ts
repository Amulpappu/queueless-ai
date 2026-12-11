import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  signAuthToken,
  verifyAuthToken,
  type AuthTokenPayload,
} from "@/lib/security";
import { getStore } from "@/lib/store";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import type { Profile, UserRole } from "@/types";

export async function getAuthenticatedUser(): Promise<{
  user: Profile;
  payload: AuthTokenPayload;
} | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const payload = verifyAuthToken(raw);
  if (!payload) return null;

  // When real Supabase is configured, verify staff/customer profile against Supabase DB
  if (isSupabaseConfigured()) {
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data: row } = await admin
        .from("profiles")
        .select(
          "id, role, full_name, roll_number, email, is_active, must_change_pin, monthly_budget, token_version, last_active_at, created_at"
        )
        .eq("id", payload.userId)
        .single();

      if (row) {
        if (!row.is_active || row.token_version !== payload.tokenVersion) return null;
        return {
          user: {
            id: row.id,
            role: row.role,
            full_name: row.full_name,
            roll_number: row.roll_number,
            email: row.email,
            is_active: row.is_active,
            must_change_pin: Boolean(row.must_change_pin),
            monthly_budget: row.monthly_budget,
            token_version: row.token_version,
            last_active_at: row.last_active_at,
            created_at: row.created_at,
          },
          payload,
        };
      }
    }
  }

  const store = getStore();
  const profile = store.profiles.find((p) => p.id === payload.userId);
  if (!profile) return null;
  if (!profile.is_active) return null;
  if (profile.token_version !== payload.tokenVersion) return null;

  // Strip pin/pin_hash before returning
  const safeProfile: Profile = {
    id: profile.id,
    role: profile.role,
    full_name: profile.full_name,
    roll_number: profile.roll_number,
    email: profile.email,
    is_active: profile.is_active,
    must_change_pin: Boolean(profile.must_change_pin),
    monthly_budget: profile.monthly_budget,
    token_version: profile.token_version,
    last_active_at: profile.last_active_at,
    created_at: profile.created_at,
  };

  return { user: safeProfile, payload };
}

export function attachSessionCookie(res: NextResponse, profile: Profile): NextResponse {
  const now = Date.now();
  const token = signAuthToken({
    userId: profile.id,
    role: profile.role,
    fullName: profile.full_name,
    rollNumber: profile.roll_number,
    tokenVersion: profile.token_version,
    issuedAt: now,
    lastActiveAt: now,
  });

  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: profile.role === "customer" ? 60 * 60 * 24 * 7 : 60 * 30,
  });
  return res;
}

export async function requireRoles(allowedRoles: UserRole[]): Promise<
  | { ok: true; user: Profile }
  | { ok: false; response: NextResponse }
> {
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentication required or session expired (30 min idle timeout for staff)." },
        { status: 401 }
      ),
    };
  }

  if (!allowedRoles.includes(auth.user.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: `Access denied. Required role: ${allowedRoles.join(" or ")}.` },
        { status: 403 }
      ),
    };
  }

  return { ok: true, user: auth.user };
}
