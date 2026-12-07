"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { describeTouch, REASON } from "@/components/live/describe";
import type { MatchState, Rally } from "@/lib/engine/engine";
import { buildReplay, roleMap } from "@/lib/engine/replay";
import type { Side } from "@/lib/engine/types";
import { useCloseOnBack } from "@/components/nav";
import { lift } from "@/lib/chart-colors";
import type { Controls, View } from "./ReplayScene";

// three.js loads only when someone opens a replay, never with the live court.
const ReplayScene = dynamic(() => import("./ReplayScene"), {
  loading: () => <p className="grid h-full place-items-center text-[#cfdcff]">Loading 3D…</p>,
});

const VIEWS: [View, string][] = [
  ["broadcast", "Broadcast"],
  ["behind", "Behind hitter"],
  ["top", "Top"],
];

export function ReplayDialog({ state, rally, names, colors, onClose }: { state: MatchState; rally: Rally; names: Record<Side, string>; colors: Record<Side, string>; onClose: () => void }) {
  const replay = useMemo(() => buildReplay(rally, state.setup), [rally, state.setup]);
  const roles = useMemo(() => roleMap(state.setup, replay), [state.setup, replay]);
  const controls = useRef<Controls | null>(null);
  const slider = useRef<HTMLInputElement>(null);
  const clockText = useRef<HTMLSpanElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const [playing, setPlaying] = useState(false);
  const [slow, setSlow] = useState(false);
  const [view, setView] = useState<View>("broadcast");
  const [beat, setBeat] = useState(-1);
  useCloseOnBack(onClose);

  const lastAttack = rally.touches.findLast((t) => t.skill === "attack");
  const behind: Side = lastAttack?.side ?? rally.serving;
  const after = rally.winner ? { ...rally.scoreBefore, [rally.winner]: rally.scoreBefore[rally.winner] + 1 } : rally.scoreBefore;
  const touch = beat >= 0 ? rally.touches[beat] : null;

  const onReady = useCallback((c: Controls) => {
    controls.current = c;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      c.play();
      setPlaying(true);
    }
  }, []);
  const onTick = useCallback((t: number) => {
    if (slider.current) slider.current.value = String(t);
    if (clockText.current) clockText.current.textContent = `${t.toFixed(1)} s`;
  }, []);
  const onEnd = useCallback(() => setPlaying(false), []);

  useEffect(() => {
    closeBtn.current?.focus();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  const toggle = () => {
    const c = controls.current;
    if (!c) return;
    if (c.isPlaying()) c.pause();
    else c.play();
    setPlaying(c.isPlaying());
  };
  /** jump to the previous or next touch and hold there */
  const step = (dir: -1 | 1) => {
    const c = controls.current;
    if (!c) return;
    const now = Number(slider.current?.value ?? 0);
    const times = replay.beats.map((b) => b.t);
    const target = dir > 0 ? times.find((t) => t > now + 0.05) : times.findLast((t) => t < now - 0.05);
    c.pause();
    setPlaying(false);
    c.seek(target ?? (dir > 0 ? replay.duration : 0));
  };
  const btn = "grid min-h-12 min-w-12 place-items-center rounded-xl bg-white/10 px-3 font-bold active:bg-white/20 disabled:opacity-40";

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-navy text-white" role="dialog" aria-modal="true" aria-label="3D rally replay">
      <header className="flex items-center justify-between gap-3 px-3 pb-2 pt-[max(8px,env(safe-area-inset-top))]">
        <div className="min-w-0">
          <p className="font-display text-xl font-bold leading-tight">
            Set {rally.set} · {after.home}–{after.away}
          </p>
          <p className="truncate text-sm text-[#cfdcff]">
            {rally.winner ? `${names[rally.winner]} · ${REASON[rally.reason ?? "other"]}` : "Rally in progress"}
          </p>
        </div>
        <button ref={closeBtn} onClick={onClose} className={btn} aria-label="Close replay">
          ✕
        </button>
      </header>

      <div className="relative min-h-0 flex-1">
        <ReplayScene replay={replay} colors={colors} roles={roles} view={view} behind={behind} onReady={onReady} onBeat={setBeat} onTick={onTick} onEnd={onEnd} />
        <p className="pointer-events-none absolute inset-x-3 top-3 truncate rounded-lg bg-navy/80 px-3 py-2 text-sm font-semibold" aria-live="polite">
          {touch ? (
            <>
              <span style={{ color: lift(colors[touch.side]) }}>{names[touch.side]}</span> {describeTouch(touch)}
            </>
          ) : (
            "Ready to serve"
          )}
        </p>
      </div>

      <div className="space-y-3 px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
        <div className="flex items-center gap-3">
          <input
            ref={slider}
            type="range"
            min={0}
            max={replay.duration}
            step={0.01}
            defaultValue={0}
            aria-label="Replay time"
            className="h-11 min-w-0 flex-1 accent-ball"
            onInput={(e) => {
              controls.current?.pause();
              setPlaying(false);
              controls.current?.seek(Number(e.currentTarget.value));
            }}
          />
          <span ref={clockText} className="w-12 text-right text-xs tabular-nums text-[#cfdcff]">
            0.0 s
          </span>
        </div>
        <div className="flex items-center justify-center gap-2">
          <button className={btn} onClick={() => step(-1)} aria-label="Previous touch">⏮</button>
          <button className={`${btn} min-w-20 bg-ball text-navy active:bg-ball`} onClick={toggle} aria-label={playing ? "Pause" : "Play"}>
            {playing ? "❚❚" : "▶"}
          </button>
          <button className={btn} onClick={() => step(1)} aria-label="Next touch">⏭</button>
          <button
            className={`${btn} text-sm`}
            aria-pressed={slow}
            onClick={() => {
              setSlow(!slow);
              controls.current?.setSpeed(slow ? 1 : 0.35);
            }}
          >
            {slow ? "Slow ✓" : "Slow"}
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Camera">
          {VIEWS.map(([v, label]) => (
            <button key={v} aria-pressed={view === v} onClick={() => setView(v)} className={`min-h-11 rounded-lg text-sm font-semibold ${view === v ? "bg-white text-navy" : "bg-white/10"}`}>
              {label}
            </button>
          ))}
        </div>
        <p className="text-center text-xs text-[#9fb0cc]">Drag the court to look around. Players and ball paths are rebuilt from what was recorded.</p>
      </div>
    </div>
  );
}
