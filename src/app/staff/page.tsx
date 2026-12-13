import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Banknote,
  BarChart3,
  CalendarClock,
  ChefHat,
  Lock,
  Monitor,
  PackageCheck,
  QrCode,
} from "lucide-react";

const PORTALS = [
  {
    href: "/qr-display",
    title: "QR Display",
    role: "Staff / Owner",
    desc: "60-second rotating QR screen and 6-digit backup code for the café counter tablet.",
    icon: QrCode,
  },
  {
    href: "/kitchen",
    title: "Kitchen Screen",
    role: "Cook / Owner",
    desc: "Paid orders oldest first, item batch totals, express lane, and offline queue sync.",
    icon: ChefHat,
  },
  {
    href: "/prep-forecast",
    title: "Prep Forecast",
    role: "Cook / Staff / Owner",
    desc: "4-week average prep quantities per rush slot, top 5 next-rush items, and weekly chart.",
    icon: CalendarClock,
  },
  {
    href: "/counter",
    title: "Counter POS",
    role: "Counter / Owner",
    desc: "Take cash orders, issue slips, share the live 6-digit code, and verify pickups.",
    icon: Banknote,
  },
  {
    href: "/service",
    title: "Service Desk",
    role: "Service / Owner",
    desc: "Ready orders list and mandatory 4-digit pickup code verification.",
    icon: PackageCheck,
  },
  {
    href: "/board",
    title: "TV Token Board",
    role: "Any Staff",
    desc: "Big Preparing & Ready token numbers with voice call-out for the dining hall TV.",
    icon: Monitor,
  },
  {
    href: "/owner",
    title: "Owner & AI Insights",
    role: "Owner Only",
    desc: "Menu, stock, café hours, staff PINs, cash reconciliation, AI forecasts, and audit log.",
    icon: BarChart3,
  },
];

export default function StaffHubPage() {
  return (
    <div className="min-h-screen bg-[#FBF7F0] text-[#1F2A44]">
      <header className="border-b border-[#EADFCF] bg-[#FBF7F0]">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <Link href="/" className="flex items-center gap-3">
            <img
              src="/brand/QueueLess-Logo-Light.png"
              alt="QueueLess AI"
              className="h-9 w-auto"
            />
          </Link>
          <Link
            href="/"
            className="inline-flex h-10 items-center gap-1.5 rounded-[8px] border border-[#EADFCF] bg-white px-3.5 text-xs font-bold text-[#1F2A44] hover:bg-[#FBF7F0]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Customer Menu
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[#EADFCF] pb-6">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5B6475]">
              <Lock className="h-3.5 w-3.5" /> PIN-Protected Staff Portals
            </p>
            <h1 className="mt-1 font-heading text-3xl text-[#1F2A44]">
              Rathinam Café Staff Console
            </h1>
            <p className="mt-1 text-sm text-[#5B6475]">
              Choose your station. Every screen requires a personal 4-digit staff PIN and logs actions to the audit log.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PORTALS.map((portal) => {
            const Icon = portal.icon;
            return (
              <Link
                key={portal.href}
                href={portal.href}
                className="group flex flex-col justify-between rounded-[12px] border border-[#EADFCF] bg-white p-5 transition hover:border-[#1F2A44]"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#1F2A44] text-[#FBF7F0]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="text-[11px] font-bold uppercase tracking-wide text-[#5B6475]">
                      {portal.role}
                    </span>
                  </div>
                  <h2 className="mt-4 font-heading text-xl text-[#1F2A44]">
                    {portal.title}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#5B6475]">
                    {portal.desc}
                  </p>
                </div>
                <div className="mt-5 border-t border-[#EADFCF] pt-3 text-xs font-bold text-[#1F2A44] group-hover:text-[#F28C28]">
                  Open {portal.title} →
                </div>
              </Link>
            );
          })}
        </div>
      </main>
    </div>
  );
}
