import { NextResponse } from "next/server";
import { getAuthenticatedUser, attachSessionCookie } from "@/lib/auth-server";
import { getActiveCustomerSession, getStore } from "@/lib/store";
import { isSupabaseConfigured } from "@/lib/supabase";

export async function GET() {
  const auth = await getAuthenticatedUser();
  const demoMode = !isSupabaseConfigured();

  if (!auth) {
    return NextResponse.json({ user: null, orderSession: null, demoMode });
  }

  const store = getStore();
  const orderSession =
    auth.user.role === "customer"
      ? getActiveCustomerSession(store, auth.user.id)
      : null;

  const res = NextResponse.json({
    user: auth.user,
    orderSession,
    demoMode,
  });

  // Slide staff 30-min idle timer on active API ping
  if (auth.user.role !== "customer") {
    attachSessionCookie(res, auth.user);
  }
  return res;
}
