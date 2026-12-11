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
      subtitle="Staff login required. Shows big Preparing & Ready token numbers with voice call-out."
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

        // Announce newly ready tokens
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
          localStorage.setItem(BOARD_CACHE_KEY, JSON.stringify({ preparing: nextPrep, ready: nextReady }));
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

  // Smooth auto-scroll when columns overflow TV viewport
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
    <div className="flex min-h-screen flex-col bg-stone-950 text-white">
      {pausedBanner && (
        <div className="bg-red-600 py-2 text-center text-base font-extrabold">
          Online ordering paused – please use the counter
        </div>
      )}

      <header className="flex items-center justify-between border-b border-stone-800 px-6 py-4">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-1 rounded-full bg-stone-800 px-3 py-1.5 text-xs font-semibold text-stone-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> App
          </Link>
          <div>
            <h1 className="text-2xl font-black tracking-tight">
              QueueLess AI · Rathinam Café Token Board
            </h1>
            <p className="text-xs text-stone-400">
              தயாராகும் &amp; தயார் நிலை டோக்கன் எண்கள்
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              const next = !voiceOn;
              setVoiceOn(next);
              if (next && ready[0]) speakReady(ready[0].token_number);
            }}
            className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold ${
              voiceOn ? "bg-emerald-600 text-white" : "bg-stone-800 text-stone-400"
            }`}
          >
            {voiceOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            Voice Call-Out {voiceOn ? "ON" : "OFF"}
          </button>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${
              isOnline ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/20 text-amber-300"
            }`}
          >
            {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {isOnline ? "Live" : "Offline Cache"}
          </span>
        </div>
      </header>

      <main className="grid flex-1 grid-cols-1 gap-6 p-6 md:grid-cols-2">
        {/* PREPARING COLUMN */}
        <section className="flex flex-col rounded-3xl border border-amber-500/30 bg-stone-900 p-6">
          <div className="flex items-center justify-between border-b border-stone-800 pb-4">
            <div>
              <h2 className="text-3xl font-black text-amber-400">PREPARING</h2>
              <p className="text-sm text-stone-400">தயாராகிறது</p>
            </div>
            <span className="rounded-2xl bg-amber-500/20 px-4 py-1 text-2xl font-black text-amber-300">
              {preparing.length}
            </span>
          </div>
          <div
            ref={prepScrollRef}
            className="mt-6 grid max-h-[65vh] grid-cols-2 gap-4 overflow-y-auto pr-1"
          >
            {preparing.length === 0 ? (
              <div className="col-span-2 py-16 text-center text-xl text-stone-600">
                No orders preparing
              </div>
            ) : (
              preparing.map((tok) => (
                <div
                  key={tok.id}
                  className="rounded-2xl border border-stone-700 bg-stone-950 p-5 text-center"
                >
                  <div className="font-mono text-4xl font-black text-amber-300">
                    #{tok.token_number}
                  </div>
                  <div className="mt-1 text-xs font-semibold text-stone-400">
                    {tok.token_display} · ~{tok.estimated_wait_min}m
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* READY COLUMN */}
        <section className="flex flex-col rounded-3xl border-2 border-emerald-500/60 bg-emerald-950/30 p-6">
          <div className="flex items-center justify-between border-b border-emerald-500/30 pb-4">
            <div>
              <h2 className="text-3xl font-black text-emerald-400">READY FOR PICKUP</h2>
              <p className="text-sm text-emerald-200/70">பெற்றுக்கொள்ள தயார்</p>
            </div>
            <span className="rounded-2xl bg-emerald-500/20 px-4 py-1 text-2xl font-black text-emerald-300">
              {ready.length}
            </span>
          </div>
          <div
            ref={readyScrollRef}
            className="mt-6 grid max-h-[65vh] grid-cols-2 gap-4 overflow-y-auto pr-1"
          >
            {ready.length === 0 ? (
              <div className="col-span-2 py-16 text-center text-xl text-stone-500">
                Waiting for next ready token...
              </div>
            ) : (
              ready.map((tok) => (
                <button
                  key={tok.id}
                  type="button"
                  onClick={() => speakReady(tok.token_number)}
                  className="rounded-2xl bg-emerald-600 p-6 text-center shadow-lg transition hover:bg-emerald-500"
                >
                  <div className="font-mono text-5xl font-black text-white">
                    #{tok.token_number}
                  </div>
                  <div className="mt-1 text-xs font-bold text-emerald-100">
                    {tok.token_display} · Tap to call out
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
