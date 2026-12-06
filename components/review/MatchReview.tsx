"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/icons";
import { describeTouch, REASON } from "@/components/live/describe";
import type { Controls, View } from "@/components/replay/ReplayScene";
import { replay as replayMatch } from "@/lib/engine/engine";
import { buildReplay, roleMap, type Replay } from "@/lib/engine/replay";
import { allRallies, focusStep, frameAt, matchesQuery, NO_QUERY, queryCount, stepCount, type RallyQuery } from "@/lib/engine/review";
import type { MatchEvent, MatchSetup, Side } from "@/lib/engine/types";
import { describeQuery, FilterSheet } from "./FilterSheet";
import { RallyDiagram } from "./RallyDiagram";

const STEP_MS = 1100;
/** pause on the final point before the next rally starts, when playing on in 3D */
const BETWEEN_RALLIES_MS = 900;

// three.js loads only when 3D is switched on
const ReplayScene = dynamic(() => import("@/components/replay/ReplayScene"), {
  ssr: false,
  loading: () => <p className="grid h-full place-items-center text-[#cfdcff]">Loading 3D…</p>,
});
const VIEWS: [View, string][] = [
  ["broadcast", "Broadcast"],
  ["behind", "Behind"],
  ["top", "Top"],
];

/** When, in a rally's 3D timeline, a step happens: the touch's contact, or the end for the final point. */
const timeOf = (rp: Replay, step: number) => rp.beats.find((b) => b.touch === step)?.t ?? rp.duration;

/** Step through a match: every rally in order, every touch within it. */
export function MatchReview({ matchId, setup, events, colors, start }: { matchId: string; setup: MatchSetup; events: MatchEvent[]; colors: Record<Side, string>; start: { set: number; rally: number } | null }) {
  const state = useMemo(() => replayMatch(setup, events), [setup, events]);
  const everything = useMemo(() => allRallies(state), [state]);
  const names = { home: setup.home.name, away: setup.away.name };
  const [query, setQuery] = useState<RallyQuery>(NO_QUERY);
  const [filtering, setFiltering] = useState(false);
  const list = useMemo(() => everything.filter((r) => matchesQuery(state, r, query)), [everything, state, query]);
  const countFor = useCallback((q: RallyQuery) => everything.filter((r) => matchesQuery(state, r, q)).length, [everything, state]);
  const [pos, setPos] = useState(() => {
    const i = start ? everything.findIndex((r) => r.set === start.set && r.i === start.rally - 1) : -1;
    return { rally: Math.max(0, i), step: 0 };
  });
  const [playing, setPlaying] = useState(false);
  const [mode, setMode] = useState<"2d" | "3d">("2d");
  const [view, setView] = useState<View>("broadcast");
  const [slow, setSlow] = useState(false);
  const cur = list[Math.min(pos.rally, list.length - 1)];

  const rp = useMemo(() => (cur ? buildReplay(cur.rally, setup, state.sets[cur.set - 1].lineups) : null), [cur, setup, state.sets]);
  const roles = useMemo(() => (rp ? roleMap(setup, rp) : {}), [setup, rp]);
  const steps = cur ? stepCount(cur.rally) : 0;
  const frame = useMemo(() => (cur && rp ? frameAt(rp, cur.rally, pos.step) : null), [cur, rp, pos.step]);

  // a rally opens on the filtered player's touch, otherwise at the serve
  const go = useCallback(
    (rally: number, step?: number) => {
      const r = Math.max(0, Math.min(list.length - 1, rally));
      setPos({ rally: r, step: step ?? (list[r] ? focusStep(list[r].rally, query) : 0) });
    },
    [list, query],
  );
  const nextStep = useCallback(() => {
    if (pos.step < steps - 1) setPos((p) => ({ ...p, step: p.step + 1 }));
    else if (pos.rally < list.length - 1) go(pos.rally + 1);
    else setPlaying(false);
  }, [pos, steps, list.length, go]);
  const prevStep = useCallback(() => {
    if (pos.step > 0) setPos((p) => ({ ...p, step: p.step - 1 }));
    else if (pos.rally > 0) go(pos.rally - 1, stepCount(list[pos.rally - 1].rally) - 1);
  }, [pos, list, go]);

  // play in 2D: one touch every second or so, on into the next rally
  useEffect(() => {
    if (!playing || mode === "3d") return;
    const t = setTimeout(nextStep, STEP_MS);
    return () => clearTimeout(t);
  }, [playing, nextStep, mode]);

  // ---------- 3D ----------
  // The scene keeps its own clock. When playing, it tells us which touch it has reached; otherwise every move
  // here (a touch, a rally, the slider) puts the scene on that moment and holds it.
  const ctl = useRef<{ c: Controls; rp: Replay } | null>(null);
  const want = useRef({ step: 0, play: false });
  /** set when the scene itself moved us on, so we don't seek it back */
  const fromScene = useRef(false);
  const playingRef = useRef(playing);
  const slowRef = useRef(slow);
  useEffect(() => {
    playingRef.current = playing;
    slowRef.current = slow;
  });
  const drive = (x: { c: Controls; rp: Replay }) => {
    if (want.current.play) {
      if (!x.c.isPlaying()) x.c.play();
    } else {
      x.c.pause();
      x.c.seek(timeOf(x.rp, want.current.step));
    }
  };
  useEffect(() => {
    if (mode !== "3d") {
      ctl.current = null;
      return;
    }
    want.current = { step: pos.step, play: playing };
    if (fromScene.current) {
      fromScene.current = false;
      if (playing) return;
    }
    // controls for an earlier rally wait for the scene to load this one; onReady drives it then
    const x = ctl.current;
    if (x && x.rp === rp) drive(x);
  }, [mode, pos, playing, rp]);
  const onReady = useCallback(
    (c: Controls, r: Replay) => {
      ctl.current = { c, rp: r };
      c.setSpeed(slowRef.current ? 0.35 : 1);
      drive(ctl.current);
    },
    [],
  );
  const onBeat = useCallback((touch: number) => {
    if (touch < 0 || !playingRef.current) return;
    fromScene.current = true;
    setPos((p) => (p.step === touch ? p : { ...p, step: touch }));
  }, []);
  const advance = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onEnd = useCallback(() => {
    if (!playingRef.current) return;
    fromScene.current = true;
    setPos((p) => ({ ...p, step: stepCount(list[p.rally].rally) - 1 }));
    // hold on the point, then the next rally plays from its serve
    advance.current = setTimeout(() => {
      if (!playingRef.current) return;
      setPos((p) => {
        if (p.rally >= list.length - 1) {
          setPlaying(false);
          return p;
        }
        fromScene.current = true;
        return { rally: p.rally + 1, step: 0 };
      });
    }, BETWEEN_RALLIES_MS);
  }, [list]);
  useEffect(() => () => clearTimeout(advance.current ?? undefined), []);
  const onTick = useCallback(() => {}, []);
  /** any move made by hand stops 3D playback, so the scene holds on what was picked */
  const byHand = <A extends unknown[]>(fn: (...a: A) => void) => (...a: A) => {
    if (mode === "3d") setPlaying(false);
    clearTimeout(advance.current ?? undefined);
    fn(...a);
  };

  // the address names the rally on screen, so it can be shared or reopened
  useEffect(() => {
    if (!cur) return;
    const u = new URL(location.href);
    u.searchParams.set("set", String(cur.set));
    u.searchParams.set("rally", String(cur.i + 1));
    history.replaceState(history.state, "", u);
  }, [cur]);

  // keyboard: ← → touch, ↑ ↓ rally, space plays
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, select, textarea")) return;
      if (e.key === "ArrowRight") byHand(nextStep)();
      else if (e.key === "ArrowLeft") byHand(prevStep)();
      else if (e.key === "ArrowDown") byHand(go)(pos.rally + 1);
      else if (e.key === "ArrowUp") byHand(go)(pos.rally - 1);
      else if (e.key === " ") setPlaying((p) => !p);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  // swipe across the court: left for the next rally, right for the previous
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const swipe = {
    onPointerDown: (e: React.PointerEvent) => void (touchStart.current = { x: e.clientX, y: e.clientY }),
    onPointerUp: (e: React.PointerEvent) => {
      const s = touchStart.current;
      touchStart.current = null;
      if (!s) return;
      const dx = e.clientX - s.x;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(e.clientY - s.y) * 1.5) go(pos.rally + (dx < 0 ? 1 : -1));
    },
  };

  const setScores = state.sets.map((s) => ({ n: s.n, home: s.score.home, away: s.score.away }));
  const inSet = list.filter((r) => r.set === cur?.set);

  return (
    <div className="fixed inset-0 flex flex-col bg-fzd text-white">
      <header className="flex items-center gap-1 bg-navy px-2 pb-2 pt-[max(8px,env(safe-area-inset-top))]">
        <Link href={`/matches/${matchId}`} aria-label="Back to the match" className="flex h-11 w-11 items-center justify-center rounded-lg active:bg-white/15">
          <Icon name="back" size={24} />
        </Link>
        <div className="min-w-0 flex-1 text-center">
          <p className="truncate text-xs font-semibold text-[#9fb0cc]">Step through · {names.home} vs {names.away}</p>
          {cur && <Scoreline rally={cur.rally} names={names} />}
        </div>
        <button
          onClick={() => {
            setPlaying(false);
            setMode((m) => (m === "3d" ? "2d" : "3d"));
          }}
          aria-pressed={mode === "3d"}
          className={`flex h-11 min-w-11 items-center justify-center gap-1 rounded-lg px-2.5 text-sm font-bold transition-colors duration-150 ${mode === "3d" ? "bg-ball text-navy" : "text-ball active:bg-white/15"}`}
          aria-label={mode === "3d" ? "Switch to the flat court" : "Switch to 3D"}
        >
          <Icon name={mode === "3d" ? "court" : "cube"} /> {mode === "3d" ? "2D" : "3D"}
        </button>
      </header>

      <div className="flex items-center gap-2 border-b border-white/10 bg-navy/60 px-3 py-2">
        <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto" role="tablist" aria-label="Sets">
          {setScores.map((s) => {
            const on = cur?.set === s.n;
            const first = list.findIndex((r) => r.set === s.n);
            return (
              <button
                key={s.n}
                role="tab"
                aria-selected={on}
                disabled={first < 0}
                onClick={byHand(() => go(first))}
                className={`min-h-10 shrink-0 whitespace-nowrap rounded-lg px-3 text-sm font-bold tabular-nums transition-colors duration-150 disabled:opacity-30 ${on ? "bg-white text-navy" : "bg-white/10 active:bg-white/20"}`}
              >
                Set {s.n} <span className="font-semibold opacity-70">{s.home}–{s.away}</span>
              </button>
            );
          })}
        </div>
        <button
          onClick={() => {
            setPlaying(false);
            clearTimeout(advance.current ?? undefined);
            setFiltering(true);
          }}
          className={`flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-bold transition-colors duration-150 ${queryCount(query) ? "bg-ball text-navy" : "bg-white/10 active:bg-white/20"}`}
          aria-label={queryCount(query) ? `Filters, ${queryCount(query)} on` : "Filter rallies"}
        >
          <Icon name="filter" size={16} />
          Filter
          {queryCount(query) > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-navy px-1 text-[11px] text-white">{queryCount(query)}</span>}
        </button>
      </div>

      {queryCount(query) > 0 && (
        <div className="flex items-center gap-2 border-b border-white/10 bg-navy/60 px-3 py-1.5 text-sm">
          <p className="min-w-0 flex-1 truncate font-semibold">
            <span className="text-ball">{list.length}</span> <span className="text-[#cfdcff]">·</span> {describeQuery(query, state, names)}
          </p>
          <button
            onClick={() => {
              setPlaying(false);
              setQuery(NO_QUERY);
              setPos({ rally: 0, step: 0 });
            }}
            className="min-h-9 shrink-0 rounded-lg px-2 text-xs font-bold text-[#cfdcff] underline active:bg-white/15"
          >
            Clear
          </button>
        </div>
      )}

      {!cur || !frame ? (
        <div className="grid flex-1 place-items-center p-6 text-center">
          <div>
            <p className="font-display text-2xl font-bold">{everything.length ? "No rallies match this filter" : "No rallies yet"}</p>
            <p className="mt-1 text-[#cfdcff]">{everything.length ? "Change or clear the filters above." : "Rallies appear here once they are scouted."}</p>
          </div>
        </div>
      ) : (
        <>
          <Momentum rallies={inSet.map((r) => ({ key: r.i, winner: r.rally.winner!, on: r === cur }))} colors={colors} onPick={byHand((i: number) => go(list.indexOf(inSet[i])))} />
          {mode === "2d" || !rp ? (
            <div className="relative min-h-0 flex-1 touch-pan-y px-2 py-2" {...swipe}>
              <RallyDiagram frame={frame} colors={colors} roles={roles} label={stepLabel(cur.rally, pos.step, names)} />
              <TeamTag side="away" name={names.away} color={colors.away} className="top-2" />
              <TeamTag side="home" name={names.home} color={colors.home} className="bottom-2" />
            </div>
          ) : (
            <div className="relative min-h-0 flex-1 bg-[#0f2a5e]">
              <ReplayScene
                replay={rp}
                colors={colors}
                roles={roles}
                view={view}
                behind={cur.rally.touches.findLast((t) => t.skill === "attack")?.side ?? cur.rally.serving}
                onReady={onReady}
                onBeat={onBeat}
                onTick={onTick}
                onEnd={onEnd}
              />
              <div className="absolute inset-x-2 top-2 flex items-center gap-1.5">
                <div className="flex gap-1 rounded-xl bg-navy/80 p-1" role="group" aria-label="Camera">
                  {VIEWS.map(([v, label]) => (
                    <button key={v} aria-pressed={view === v} onClick={() => setView(v)} className={`min-h-9 rounded-lg px-2.5 text-xs font-bold transition-colors duration-150 ${view === v ? "bg-white text-navy" : "active:bg-white/15"}`}>
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  aria-pressed={slow}
                  onClick={() => {
                    setSlow(!slow);
                    ctl.current?.c.setSpeed(slow ? 1 : 0.35);
                  }}
                  className={`ml-auto min-h-11 rounded-xl px-3 text-xs font-bold transition-colors duration-150 ${slow ? "bg-ball text-navy" : "bg-navy/80 active:bg-white/15"}`}
                >
                  Slow
                </button>
              </div>
              <p className="pointer-events-none absolute inset-x-2 bottom-2 text-center text-[11px] font-semibold text-[#cfdcff]">Drag to look around · Play runs the whole match</p>
            </div>
          )}

          <section aria-live="polite" className="border-t border-white/10 bg-navy px-3 pt-2">
            <p className="text-xs font-semibold text-[#9fb0cc]">
              Rally {cur.i + 1} of set {cur.set}
              {queryCount(query) > 0 && ` · ${pos.rally + 1} of ${list.length} found`} · step {pos.step + 1} of {steps}
            </p>
            <p className="min-h-12 py-1 font-semibold leading-snug">{stepLabel(cur.rally, pos.step, names)}</p>
            <ol className="flex gap-1.5 overflow-x-auto pb-2" aria-label="Touches in this rally">
              {Array.from({ length: steps }, (_, s) => (
                <li key={s}>
                  <button
                    onClick={() => {
                      setPlaying(false);
                      clearTimeout(advance.current ?? undefined);
                      setPos((p) => ({ ...p, step: s }));
                    }}
                    aria-current={s === pos.step ? "step" : undefined}
                    className={`min-h-9 shrink-0 whitespace-nowrap rounded-full px-3 text-xs font-bold transition-colors duration-150 ${s === pos.step ? "bg-ball text-navy" : s < pos.step ? "bg-white/20" : "bg-white/8 text-[#cfdcff]"}`}
                  >
                    {s < cur.rally.touches.length ? chip(cur.rally.touches[s]) : "Point"}
                  </button>
                </li>
              ))}
            </ol>
          </section>

          <nav aria-label="Step controls" className="grid grid-cols-5 gap-1 bg-navy px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-1">
            <Ctl icon="first" label="Previous rally" onClick={byHand(() => go(pos.rally - 1))} disabled={pos.rally === 0} />
            <Ctl icon="back" label="Previous touch" onClick={byHand(prevStep)} disabled={pos.rally === 0 && pos.step === 0} />
            <button
              onClick={() => {
                clearTimeout(advance.current ?? undefined);
                // in 3D, playing from the final point of a rally starts the next one
                if (!playing && mode === "3d" && pos.step === steps - 1 && pos.rally < list.length - 1) setPos({ rally: pos.rally + 1, step: 0 });
                setPlaying(!playing);
              }}
              aria-label={playing ? "Pause" : "Play from here"}
              aria-pressed={playing}
              className="flex min-h-14 items-center justify-center rounded-xl bg-ball text-navy transition-colors duration-150 active:bg-ball/85"
            >
              <Icon name={playing ? "pause" : "play"} size={26} />
            </button>
            <Ctl icon="next" label="Next touch" onClick={byHand(nextStep)} disabled={pos.rally === list.length - 1 && pos.step === steps - 1} />
            <Ctl icon="last" label="Next rally" onClick={byHand(() => go(pos.rally + 1))} disabled={pos.rally === list.length - 1} />
          </nav>
        </>
      )}

      {filtering && (
        <FilterSheet
          state={state}
          names={names}
          query={query}
          count={countFor}
          onClose={() => setFiltering(false)}
          onApply={(q) => {
            setFiltering(false);
            setQuery(q);
            const first = everything.filter((r) => matchesQuery(state, r, q))[0];
            setPos({ rally: 0, step: first ? focusStep(first.rally, q) : 0 });
          }}
        />
      )}

    </div>
  );
}

function Ctl({ icon, label, onClick, disabled }: { icon: IconName; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} aria-label={label} title={label} className="flex min-h-14 flex-col items-center justify-center rounded-xl text-white transition-colors duration-150 active:bg-white/15 disabled:opacity-30">
      <Icon name={icon} size={24} />
      <span className="text-[11px] font-semibold text-[#9fb0cc]">{label.replace("Previous", "Prev")}</span>
    </button>
  );
}

const SHORT: Record<string, string> = { serve: "Serve", receive: "Pass", set: "Set", attack: "Attack", block: "Block", dig: "Dig", freeball: "Free" };
const chip = (t: { jersey: number; skill: string }) => `#${t.jersey} ${SHORT[t.skill] ?? t.skill}`;

function stepLabel(r: { touches: Parameters<typeof describeTouch>[0][]; winner?: Side; reason?: string }, step: number, names: Record<Side, string>) {
  const t = r.touches[step];
  if (t) return `${names[t.side]} ${describeTouch(t)}`;
  return `Point ${names[r.winner!]} · ${REASON[r.reason ?? "other"]}`;
}

function Scoreline({ rally, names }: { rally: { scoreBefore: Record<Side, number>; serving: Side; winner?: Side }; names: Record<Side, string> }) {
  const after = rally.winner ? { ...rally.scoreBefore, [rally.winner]: rally.scoreBefore[rally.winner] + 1 } : rally.scoreBefore;
  return (
    <p className="font-display text-2xl font-extrabold tabular-nums leading-tight" aria-label={`Score after this rally: ${names.home} ${after.home}, ${names.away} ${after.away}`}>
      <span className={rally.winner === "home" ? "text-ball" : ""}>{after.home}</span>
      <span className="px-1.5 text-[#9fb0cc]">–</span>
      <span className={rally.winner === "away" ? "text-ball" : ""}>{after.away}</span>
    </p>
  );
}

/** One bar per rally of the set, above the line for home points and below for away: the run of play at a glance. */
function Momentum({ rallies, colors, onPick }: { rallies: { key: number; winner: Side; on: boolean }[]; colors: Record<Side, string>; onPick: (i: number) => void }) {
  const cur = rallies.findIndex((r) => r.on);
  return (
    <div className="bg-navy/40 px-3 pb-1 pt-2">
      <div className="flex h-9 items-center gap-px" aria-hidden="true">
        {rallies.map((r, i) => (
          <button
            key={r.key}
            tabIndex={-1}
            onClick={() => onPick(i)}
            className="flex h-full min-w-0 flex-1 flex-col justify-center"
          >
            <span
              className={`block w-full rounded-sm ${r.on ? "outline-2 outline-ball" : ""}`}
              style={{ height: r.on ? 16 : 12, background: colors[r.winner], transform: `translateY(${r.winner === "home" ? 6 : -6}px)`, opacity: r.on ? 1 : 0.85 }}
            />
          </button>
        ))}
      </div>
      <label className="block">
        <span className="sr-only">Rally in this set</span>
        <input type="range" min={0} max={Math.max(0, rallies.length - 1)} value={Math.max(0, cur)} onChange={(e) => onPick(Number(e.target.value))} className="h-6 w-full accent-[#ffd23f]" />
      </label>
    </div>
  );
}

function TeamTag({ name, color, className }: { side: Side; name: string; color: string; className: string }) {
  return (
    <span className={`pointer-events-none absolute left-3 flex items-center gap-1.5 rounded-full bg-navy/80 px-2.5 py-1 text-xs font-bold ${className}`}>
      <span className="h-2.5 w-2.5 rounded-full ring-1 ring-white" style={{ background: color }} aria-hidden="true" />
      {name}
    </span>
  );
}
