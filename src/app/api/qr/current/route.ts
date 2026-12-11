import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth-server";
import { getCurrentQrBundle } from "@/lib/security";
import { getStore } from "@/lib/store";

export async function GET(req: Request) {
  // CRITICAL: /qr-display and live backup code REQUIRE staff/owner login
  const guard = await requireRoles(["owner", "counter", "cook", "service"]);
  if (!guard.ok) return guard.response;

  const store = getStore();
  const url = new URL(req.url);
  const deviceToken = url.searchParams.get("deviceToken");

  // If called from /qr-display with a deviceToken, verify it matches registered café device
  if (deviceToken && deviceToken !== store.deviceToken && guard.user.role !== "owner") {
    return NextResponse.json(
      { error: "Unregistered café display device. Only the registered café tablet may show the live QR." },
      { status: 403 }
    );
  }

  const bundle = getCurrentQrBundle();
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "";
  const scanUrl = baseUrl
    ? `${baseUrl}/?qr=${encodeURIComponent(bundle.qrCode)}`
    : bundle.qrCode;

  return NextResponse.json({
    ...bundle,
    scanUrl,
    deviceName: store.deviceName,
    registeredDeviceToken: store.deviceToken,
  });
}
