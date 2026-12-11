import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppProvider } from "@/components/AppContext";

export const metadata: Metadata = {
  title: "QueueLess AI · Rathinam Technical Campus Café",
  description:
    "Smart campus café ordering with rotating QR proof-of-presence, live rush meter, AI prep forecasting, and Tamil + English UI.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#ea580c",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-stone-50 text-stone-900 antialiased">
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
