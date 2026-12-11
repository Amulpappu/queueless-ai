import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-server";
import { getDeviceHeartbeatStatus, getStore } from "@/lib/store";

export async function GET() {
  const store = getStore();
  return NextResponse.json(getDeviceHeartbeatStatus(store));
}

export async function POST(req: Request) {
  const store = getStore();
  try {
    const body = await req.json().catch(() => ({}));
    // Owner can simulate offline to test the 2-min missing heartbeat banner
    if (body?.simulateOffline === true) {
      const auth = await getAuthenticatedUser();
      if (!auth || auth.user.role !== "owner") {
        return NextResponse.json({ error: "Owner access required" }, { status: 403 });
      }
      store.deviceHeartbeatAt = Date.now() - 180_000; // 3 minutes ago
      return NextResponse.json(getDeviceHeartbeatStatus(store));
    }

    const token = body?.deviceToken || store.deviceToken;
    if (token !== store.deviceToken) {
      return NextResponse.json({ error: "Unknown café device token" }, { status: 403 });
    }

    store.deviceHeartbeatAt = Date.now();
    return NextResponse.json(getDeviceHeartbeatStatus(store));
  } catch {
    return NextResponse.json({ error: "Heartbeat failed" }, { status: 500 });
  }
}
