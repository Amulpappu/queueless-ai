import type { Metadata, Viewport } from "next";
import { Fredoka, JetBrains_Mono, Nunito } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/components/AppContext";

const fredoka = Fredoka({
  subsets: ["latin"],
  weight: ["600"],
  variable: "--font-fredoka",
  display: "swap",
});

const nunito = Nunito({
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
  variable: "--font-nunito",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "700", "800"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "QueueLess AI · Rathinam Technical Campus Café",
  description:
    "Campus café ordering with rotating QR proof-of-presence, queue rush meter, AI prep forecasting, and Tamil + English UI.",
  icons: {
    icon: "/brand/QueueLess-Icon.svg",
    shortcut: "/brand/QueueLess-Icon.svg",
    apple: "/brand/QueueLess-Icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#1F2A44",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${fredoka.variable} ${nunito.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-[#FBF7F0] text-[#1F2A44] antialiased">
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
