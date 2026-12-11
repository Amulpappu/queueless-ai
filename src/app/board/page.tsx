"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Volume2, VolumeX, Wifi, WifiOff } from "lucide-react";
import { StaffLoginGate } from "@/components/StaffLoginGate";

interface BoardToken {
  id: string;
  token_number: number;
  token_display: string;
  estimated_wait_min?: number;
  is_express?: boolean;
}

const BOARD_CACHE_KEY = "qlai_board_cache";

export default function TvBoardPage() {
  return (
    <StaffLoginGate
      allowedRoles={["cook", "counter", "service", "owner"]}
      title="TV Token Board"
      subtitle="Staff login required. Shows Preparing & Ready token numbers with voice call-out."
      defaultDemoRole="service"
    >
      <TvBoardInner />
    </StaffLoginGate>
  );
}

function TvBoardInner() {
  const [preparing, setPreparing] = useState<BoardToken[]>([]);
  const [ready, setReady] = useState<BoardToken[]>([]);
  const [voiceOn, setVoiceOn] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [pausedBanner, setPausedBanner] = useState(false);

  const announcedRef = useRef<Set<string>>(new Set());
  const readyScrollRef = useRef<HTMLDivElement | null>(null);
  const prepScrollRef = useRef<HTMLDivElement | null>(null);

  const speakReady = useCallback(
    (tokenNumber: number) => {
      if (!voiceOn || typeof window === "undefined" || !("speechSynthesis" in window)) return;
      try {
        const u = new SpeechSynthesisUtterance(`Token ${tokenNumber} ready`);
        u.lang = "en-IN";
        u.rate = 0.95;
        window.speechSynthesis.speak(u);
      } catch {
        // ignore speech errors
      }
    },
    [voiceOn]
  );

  const fetchBoard = useCallback(async () => {
    try {
      const res = await fetch("/api/board", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        const nextReady: BoardToken[] = d.ready || [];
        const nextPrep: BoardToken[] = d.preparing || [];

        for (const tok of nextReady) {
          if (!announcedRef.current.has(tok.id)) {
            if (announcedRef.current.size > 0) {
              speakReady(tok.token_number);
            }
            announcedRef.current.add(tok.id);
          }
        }

        setPreparing(nextPrep);
        setReady(nextReady);
        setPausedBanner(d.heartbeat && !d.heartbeat.is_online);
        setIsOnline(true);
        if (typeof window !== "undefined") {
          localStorage.setItem(
            BOARD_CACHE_KEY,
            JSON.stringify({ preparing: nextPrep, ready: nextReady })
          );
        }
      }
    } catch {
      setIsOnline(false);
      if (typeof window !== "undefined") {
        const cached = localStorage.getItem(BOARD_CACHE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached);
          setPreparing(parsed.preparing || []);
          setReady(parsed.ready || []);
        }
      }
    }
  }, [speakReady]);

  useEffect(() => {
    fetchBoard();
    const poll = setInterval(fetchBoard, 4000);
    return () => clearInterval(poll);
  }, [fetchBoard]);

  useEffect(() => {
    const id = setInterval(() => {
      [readyScrollRef.current, prepScrollRef.current].forEach((el) => {
        if (!el || el.scrollHeight <= el.clientHeight) return;
        if (el.scrollTop + el.clientHeight >= el.scrollHeight - 4) {
          el.scrollTo({ top: 0, behavior: "smooth" });
        } else {
          el.scrollBy({ top: 120, behavior: "smooth" });
        }
      });
    }, 4500);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-[#1F2A44] text-[#FBF7F0]">
      {pausedBanner && (
        <div className="bg-[#F28C28] py-2 text-center text-sm font-extrabold text-[#1F2A44]">
          Online ordering paused – please use the counter
        </div>
      )}

      <header className="flex items-center justify-between border-b border-[#EADFCF]/20 px-6 py-4">
        <div className="flex items-center gap-3">
          <Link
            href="/staff"
            className="flex h-9 items-center gap-1 rounded-[8px] border border-[#EADFCF]/25 px-3 text-xs font-bold text-[#FBF7F0]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Staff
          </Link>
          <img
            src="/brand/QueueLess-Logo-Dark.png"
            alt="QueueLess AI"
            className="h-8 w-auto"
          />
          <span className="hidden text-xs text-[#EADFCF]/75 sm:inline">
            · தயாராகும் &amp; தயார் நிலை டோக்கன் எண்கள்
          </span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              const next = !voiceOn;
              setVoiceOn(next);
              if (next && ready[0]) speakReady(ready[0].token_number);
            }}
            className={`flex h-10 items-center gap-2 rounded-[8px] px-4 text-xs font-extrabold ${
              voiceOn
                ? "bg-[#F28C28] text-[#1F2A44]"
                : "border border-[#EADFCF]/25 text-[#EADFCF]"
            }`}
          >
            {voiceOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            Voice {voiceOn ? "ON" : "OFF"}
          </button>

          <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#EADFCF]/25 px-3 py-1.5 text-xs font-bold text-[#EADFCF]">
            {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {isOnline ? "Live" : "Offline"}
          </span>
        </div>
      </header>

      <main className="grid flex-1 grid-cols-1 gap-6 p-6 md:grid-cols-2">
        {/* PREPARING COLUMN */}
        <section className="flex flex-col rounded-[12px] border border-[#EADFCF]/25 p-6">
          <div className="flex items-center justify-between border-b border-[#EADFCF]/20 pb-4">
            <div>
              <h2 className="font-heading text-3xl text-[#FBF7F0]">PREPARING</h2>
              <p className="text-sm text-[#EADFCF]/70">தயாராகிறது</p>
            </div>
            <span className="font-mono-code text-2xl font-extrabold text-[#EADFCF]">
              {preparing.length}
            </span>
          </div>
          <div
            ref={prepScrollRef}
            className="mt-6 grid max-h-[65vh] grid-cols-2 gap-4 overflow-y-auto pr-1"
          >
            {preparing.length === 0 ? (
              <div className="col-span-2 py-16 text-center text-lg text-[#EADFCF]/50">
                No orders preparing
              </div>
            ) : (
              preparing.map((tok) => (
                <div
                  key={tok.id}
                  className="rounded-[12px] border border-[#EADFCF]/30 bg-[#1F2A44] p-5 text-center"
                >
                  <div className="font-mono-code text-4xl font-extrabold text-[#FBF7F0]">
                    #{tok.token_number}
                  </div>
                  <div className="mt-1 font-mono-code text-xs text-[#EADFCF]/70">
                    {tok.token_display} · ~{tok.estimated_wait_min}m
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* READY COLUMN (Cream Paper Tickets!) */}
        <section className="flex flex-col rounded-[12px] border-2 border-[#F28C28] bg-[#FBF7F0] p-6 text-[#1F2A44]">
          <div className="flex items-center justify-between border-b-2 border-dashed border-[#EADFCF] pb-4">
            <div>
              <h2 className="font-heading text-3xl text-[#1F2A44]">READY FOR PICKUP</h2>
              <p className="text-sm text-[#5B6475]">பெற்றுக்கொள்ள தயார்</p>
            </div>
            <span className="font-mono-code text-2xl font-extrabold text-[#F28C28]">
              {ready.length}
            </span>
          </div>
          <div
            ref={readyScrollRef}
            className="mt-6 grid max-h-[65vh] grid-cols-2 gap-4 overflow-y-auto pr-1"
          >
            {ready.length === 0 ? (
              <div className="col-span-2 py-16 text-center text-lg text-[#5B6475]">
                Waiting for next ready token...
              </div>
            ) : (
              ready.map((tok) => (
                <button
                  key={tok.id}
                  type="button"
                  onClick={() => speakReady(tok.token_number)}
                  className="rounded-[12px] border-2 border-[#1F2A44] bg-white p-6 text-center hover:bg-[#FBF7F0]"
                >
                  <div className="font-mono-code text-5xl font-extrabold text-[#1F2A44]">
                    #{tok.token_number}
                  </div>
                  <div className="mt-1 font-mono-code text-xs font-bold text-[#5B6475]">
                    {tok.token_display} · Tap to call
                  </div>
                </button>
              ))
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
