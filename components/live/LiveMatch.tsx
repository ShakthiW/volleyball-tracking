"use client";

import { Icon } from "@/components/icons";
import { BackArrow, DialogLink, useBackGuard, useCloseOnBack } from "@/components/nav";
import { useIsOffline } from "@/components/OfflineBanner";
import { useEffect, useRef, useState } from "react";
import { currentServer, currentSet, lastTouchEvent, onCourt, positionOf, roleBadge, setterOnCourt, type MatchState } from "@/lib/engine/engine";
import { attackCombo, clamp, dist, fromLocal, serverPoint, sideOfPoint, slotPoint, toLocal, zoneOf } from "@/lib/engine/court";
import { phaseOf, type Phase } from "@/lib/engine/flow";
import { gradeWord, other, SIDES, type EventInput, type Grade, type Lineup, type MatchEvent, type MatchSetup, type Pt, type Side, type Tempo, type Touch } from "@/lib/engine/types";
import { RotationFix, ScoreFix } from "./Corrections";
import { Court, type Arrow, type Gesture, type Token, type TokenMark } from "./Court";
import { RallyList } from "./RallyList";
import { SetSetup } from "./SetSetup";
import { StatsView } from "./StatsView";
import { TimeoutCard } from "./TimeoutCard";
import { useMatchLog, useWakeLock, type SyncState } from "./useMatchLog";

type View = "court" | "rallies" | "stats";

interface Draft {
  pos: Record<string, Pt>;
  serveTo?: Pt;
  attacker?: number;
  from?: Pt;
  via?: Pt;
  to?: Pt;
  tempo?: Tempo;
  grade?: Grade;
  gradesOpen?: boolean;
}
const EMPTY: Draft = { pos: {} };
/** a defender closer than this to the net (metres) counts as blocking */
const BLOCK_DEPTH = 1.0;

const keyOf = (side: Side, jersey: number) => `${side}:${jersey}`;
const parseKey = (k: string) => {
  const [side, j] = k.split(":");
  return { side: side as Side, jersey: Number(j) };
};
const clampHalf = (side: Side, p: Pt): Pt => {
  const l = toLocal(side, p);
  return fromLocal(side, clamp(l.depth, 0.25, 10), clamp(l.lateral, -0.8, 9.8));
};

const FIRST_GRADES: { g: Grade; label: string }[] = [
  { g: "#", label: "Perfect" },
  { g: "+", label: "Good" },
  { g: "!", label: "OK" },
  { g: "-", label: "Poor" },
];

export function LiveMatch({ matchId, setup, colors, initialEvents, savedCount }: { matchId: string; setup: MatchSetup; colors: Record<Side, string>; initialEvents: MatchEvent[]; savedCount: number }) {
  useWakeLock();
  const { events, state, push, undo, canUndo, sync, unsaved } = useMatchLog(matchId, setup, initialEvents, savedCount);
  // a finished match opens on its stats, read-only, until someone chooses to reopen it for corrections
  const [view, setView] = useState<View>(() => (state.finished ? "stats" : "court"));
  const [reopened, setReopened] = useState(false);
  const locked = state.finished && !reopened;
  const [flip, setFlip] = useState(false);
  const [menu, setMenu] = useState(false);
  // a stray back gesture mid-rally stays here and says how to leave; the arrow at the top still leaves
  const [held, setHeld] = useState(0);
  useBackGuard(!state.finished, () => setHeld((n) => n + 1));
  useEffect(() => {
    if (!held) return;
    const t = setTimeout(() => setHeld(0), 3500);
    return () => clearTimeout(t);
  }, [held]);
  // no swipe-to-go-back animation from a trackpad or an overscrolling drag while drawing on the court
  useEffect(() => {
    const html = document.documentElement;
    const before = html.style.overscrollBehaviorX;
    html.style.overscrollBehaviorX = "none";
    return () => {
      html.style.overscrollBehaviorX = before;
    };
  }, []);
  const [timeoutBy, setTimeoutBy] = useState<Side | null>(null);
  const [subFor, setSubFor] = useState<string | null>(null);
  const [fix, setFix] = useState<"score" | "rotation" | null>(null);

  const phase = phaseOf(state);
  const set = currentSet(state);
  const rally = state.rally;
  const phaseKey = `${state.sets.length}:${set?.rallies.length ?? 0}:${rally?.touches.length ?? 0}:${phase.kind}`;
  const [ds, setDs] = useState<{ key: string; d: Draft }>({ key: "", d: EMPTY });
  const draft = ds.key === phaseKey ? ds.d : EMPTY;
  const update = (fn: (d: Draft) => Draft) => setDs((s) => ({ key: phaseKey, d: fn(s.key === phaseKey ? s.d : EMPTY) }));

  const server = currentServer(state);
  const lastTouch = rally?.touches.at(-1);
  const names = { home: setup.home.name, away: setup.away.name };

  // ---------- tokens on the court ----------
  const basePos = (side: Side, jersey: number, slot: number): Pt => {
    const k = keyOf(side, jersey);
    if (draft.pos[k]) return draft.pos[k];
    if (phase.kind === "serve" && server?.side === side && server.jersey === jersey) return serverPoint(side);
    return slotPoint(side, slot);
  };
  const court: Record<Side, ReturnType<typeof onCourt>> = { home: onCourt(state, "home"), away: onCourt(state, "away") };
  const suggested = (() => {
    if ((phase.kind !== "receive" && phase.kind !== "dig") || !lastTouch?.to) return undefined;
    let best: number | undefined;
    let bd = Infinity;
    for (const p of court[phase.side]) {
      const d = dist(basePos(phase.side, p.jersey, p.slot), lastTouch.to);
      if (d < bd) {
        bd = d;
        best = p.jersey;
      }
    }
    return best;
  })();

  const tokens: Token[] = [];
  for (const side of SIDES)
    for (const p of court[side]) {
      const key = keyOf(side, p.jersey);
      let at = basePos(side, p.jersey, p.slot);
      const marks: TokenMark[] = [];
      if (phase.kind === "serve" && server?.side === side && server.jersey === p.jersey) marks.push("server", "glow");
      if (phase.kind === "attack" && side === phase.side && draft.attacker === p.jersey) {
        if (draft.via) at = draft.via;
        marks.push("selected");
      }
      if (phase.kind === "attack" && side !== phase.side && toLocal(side, at).depth < BLOCK_DEPTH) marks.push("blocker");
      if ((phase.kind === "receive" || phase.kind === "dig") && side === phase.side && suggested === p.jersey) marks.push("glow");
      if ((phase.kind === "receive" || phase.kind === "dig") && side !== phase.side) marks.push("dim");
      tokens.push({ key, side, jersey: p.jersey, at, libero: p.isLibero, role: roleBadge(setup, side, p.jersey, p.isLibero), marks });
    }
  const tokenAt = (k: string) => tokens.find((t) => t.key === k)?.at;

  // ---------- arrows and ball ----------
  const arrows: Arrow[] = [];
  const ghosts: Pt[] = [];
  let ball: Pt | null = null;
  if (phase.kind === "serve" && server && draft.serveTo) {
    arrows.push({ from: serverPoint(server.side), to: draft.serveTo, kind: "serve" });
    ball = draft.serveTo;
  }
  if ((phase.kind === "receive" || phase.kind === "dig") && lastTouch?.to) {
    arrows.push({ from: lastTouch.via ?? lastTouch.from ?? lastTouch.to, to: lastTouch.to, kind: "ghost" });
    ball = lastTouch.to;
  }
  if (phase.kind === "attack") {
    // after a covered attack, keep the blocked shot on screen until the next attacker is picked
    if (lastTouch?.skill === "attack" && lastTouch.grade === "!" && draft.attacker === undefined && lastTouch.via) {
      if (lastTouch.to) arrows.push({ from: lastTouch.via, to: lastTouch.to, kind: "ghost" });
      ball = lastTouch.via;
    }
    if (draft.from && draft.via && dist(draft.from, draft.via) > 0.6) {
      arrows.push({ from: draft.from, to: draft.via, kind: "approach" });
      ghosts.push(draft.from);
    }
    if (draft.via && draft.to) {
      arrows.push({ from: draft.via, to: draft.to, kind: "attack" });
      ball = draft.to;
    }
  }

  // ---------- committing entries ----------
  const touch = (t: Touch): EventInput => ({ type: "touch", touch: t });
  const regrade = (grade: Grade): EventInput[] => {
    const e = lastTouchEvent(events);
    return e ? [{ type: "void", target: e.id }, touch({ ...e.touch, grade, gradeInferred: false })] : [];
  };

  function commitServe(kind: "in" | "ace" | "error", to?: Pt) {
    if (!server) return;
    const t: Touch = { side: server.side, jersey: server.jersey, skill: "serve", from: serverPoint(server.side), to, grade: kind === "ace" ? "#" : kind === "error" ? "=" : "!", gradeInferred: kind === "in" };
    if (kind === "in") push([touch(t)]);
    else if (kind === "ace") push([touch(t), { type: "rally_end", winner: server.side, reason: "ace" }]);
    else push([touch(t), { type: "rally_end", winner: other(server.side), reason: "serve_error" }]);
  }

  function commitFirstContact(side: Side, jersey: number) {
    const skill = phase.kind === "receive" ? "receive" : "dig";
    const grade = draft.grade ?? "+";
    const t = touch({ side, jersey, skill, grade, gradeInferred: !draft.grade, from: lastTouch?.to });
    if (grade === "=") {
      // a failed pass or dig: the serve was an ace / the attack was a kill
      push([...regrade("#"), t, { type: "rally_end", winner: other(side), reason: skill === "receive" ? "reception_error" : "kill" }]);
    } else push([t]);
  }

  function commitAttack(outcome: "kill" | "dug" | "blocked" | "covered" | "error") {
    if (phase.kind !== "attack" || draft.attacker === undefined) return;
    const A = phase.side;
    const D = other(A);
    const via = draft.via ?? tokenAt(keyOf(A, draft.attacker));
    const tempo = draft.tempo ?? (positionOf(setup, A, draft.attacker) === "MB" ? "quick" : "high");
    const blockers = tokens.filter((t) => t.side === D && t.marks?.includes("blocker")).map((t) => ({ jersey: t.jersey, at: t.at }));
    const grade: Grade = { kill: "#", dug: "-", blocked: "/", covered: "!", error: "=" }[outcome] as Grade;
    const inputs: EventInput[] = [];
    const setter = setterOnCourt(state, A);
    if (setter !== undefined && setter !== draft.attacker && lastTouch?.jersey !== setter)
      inputs.push(touch({ side: A, jersey: setter, skill: "set", to: via }));
    inputs.push(
      touch({
        side: A,
        jersey: draft.attacker,
        skill: "attack",
        grade,
        gradeInferred: true,
        from: draft.from,
        via,
        to: draft.to,
        tempo,
        combo: via ? attackCombo(zoneOf(A, via)?.zone, tempo) : undefined,
        blockers,
      }),
    );
    if (outcome === "kill") inputs.push({ type: "rally_end", winner: A, reason: "kill" });
    if (outcome === "error") inputs.push({ type: "rally_end", winner: D, reason: "attack_error" });
    if (outcome === "blocked") {
      const stuff = nearestBlocker(blockers, via, draft.to);
      if (stuff !== undefined) inputs.push(touch({ side: D, jersey: stuff, skill: "block", grade: "#", to: via }));
      inputs.push({ type: "rally_end", winner: D, reason: "block" });
    }
    push(inputs);
  }

  // ---------- gestures ----------
  function onGesture(g: Gesture) {
    if (locked) return;
    if (g.type === "long-press") {
      setSubFor(g.key);
      return;
    }
    if (phase.kind === "serve" && server) {
      const sk = keyOf(server.side, server.jersey);
      const isTarget = (p: Pt) => sideOfPoint(p) !== server.side;
      if ((g.type === "drag-token" && g.key === sk) || g.type === "drag-court") {
        if (isTarget(g.at)) {
          if (g.end) commitServe("in", g.at);
          else update((d) => ({ ...d, serveTo: g.at }));
        } else if (g.end) update((d) => ({ ...d, serveTo: undefined }));
      } else if (g.type === "tap-court" && isTarget(g.at)) commitServe("in", g.at);
      else if (g.type === "tap-token" && parseKey(g.key).side !== server.side) {
        // the serve went to a receiver: their spot is the landing
        const at = tokenAt(g.key);
        if (at) commitServe("in", at);
      }
      return;
    }
    if (phase.kind === "receive" || phase.kind === "dig") {
      if (g.type === "tap-token") {
        const { side, jersey } = parseKey(g.key);
        if (side === phase.side) commitFirstContact(side, jersey);
      }
      return;
    }
    if (phase.kind === "attack") {
      const A = phase.side;
      if (g.type === "tap-token" || g.type === "drag-token") {
        const { side, jersey } = parseKey(g.key);
        if (side === A) {
          const own = sideOfPoint(g.type === "drag-token" ? g.at : { x: 9, y: 0 }) === A;
          update((d) => {
            const start = tokenAt(g.key)!;
            const fresh = d.attacker !== jersey ? { ...d, attacker: jersey, from: start, via: start, to: undefined } : d;
            if (g.type === "tap-token") return fresh;
            return own ? { ...fresh, via: clampHalf(A, g.at) } : { ...fresh, to: g.at };
          });
        } else {
          // defenders: drag to the net to block, tap to toggle at the net
          update((d) => {
            const cur = tokenAt(g.key)!;
            let at: Pt;
            if (g.type === "drag-token") at = clampHalf(side, g.at);
            else at = toLocal(side, cur).depth < BLOCK_DEPTH ? slotPoint(side, court[side].find((p) => p.jersey === jersey)?.slot ?? 2) : fromLocal(side, 0.45, toLocal(side, cur).lateral);
            return { ...d, pos: { ...d.pos, [g.key]: at } };
          });
        }
        return;
      }
      if (draft.attacker === undefined) return;
      const at = g.at;
      if (sideOfPoint(at) === A) update((d) => ({ ...d, via: clampHalf(A, at) }));
      else update((d) => ({ ...d, to: at }));
    }
  }

  // ---------- render ----------
  const between = phase.kind === "set_setup";
  const prev = state.sets.at(-1);
  const undoOk = canUndo && !locked;
  return (
    <Shell>
      <Header state={state} names={names} sync={sync} canUndo={undoOk} onUndo={undo} onMenu={() => setMenu(true)} />
      <div className="relative min-h-0 flex-1">
        {view === "court" &&
          (phase.kind === "set_setup" ? (
            <SetSetup setup={setup} setNo={phase.set} previous={prev?.lineups} defaultServer={prev ? other(prev.firstServer) : "home"} colors={colors} onStart={(lineups: Record<Side, Lineup>, firstServer: Side) => push([{ type: "set_start", set: phase.set, lineups, firstServer }])} />
          ) : (
            <Court tokens={tokens} arrows={arrows} ghosts={ghosts} ball={ball} flip={flip} colors={colors} names={names} onGesture={onGesture} />
          ))}
        {view === "rallies" && <RallyList matchId={matchId} state={state} names={names} colors={colors} />}
        {view === "stats" && <StatsView state={state} names={names} colors={colors} />}
      </div>
      {view === "court" && !between && (
        <Sheet
          phase={phase}
          state={state}
          draft={draft}
          update={update}
          names={names}
          server={server}
          suggested={suggested}
          onUndo={undo}
          canUndo={undoOk}
          locked={locked}
          reopened={reopened && state.finished}
          onReopen={() => setReopened(true)}
          onServe={commitServe}
          onAttack={commitAttack}
          onNotDug={() => phase.kind === "dig" && push([...regrade("#"), { type: "rally_end", winner: other(phase.side), reason: "kill" }])}
          onAceNoTouch={() => phase.kind === "receive" && push([...regrade("#"), { type: "rally_end", winner: other(phase.side), reason: "ace" }])}
        />
      )}
      <ViewTabs view={view} setView={setView} first={between ? `Set ${phase.set} lineups` : state.finished ? "Court" : "Live"} />
      {sync === "stale" && <StaleNotice unsaved={unsaved} />}
      {held > 0 && (
        <p role="status" className="pointer-events-none fixed inset-x-4 top-[calc(env(safe-area-inset-top)+64px)] z-50 mx-auto max-w-sm rounded-xl bg-white px-4 py-3 text-center text-sm font-semibold text-navy shadow-lg">
          Still scouting, and everything is saved. To leave the match, use the arrow at the top left.
        </p>
      )}
      {menu && <Menu matchId={matchId} onClose={() => setMenu(false)} state={state} names={names} push={push} flip={flip} setFlip={setFlip} onTimeout={setTimeoutBy} onFix={setFix} />}
      {fix && state.rally && (
        <Overlay title={fix === "score" ? "Fix the score" : "Fix the rotation"} onClose={() => setFix(null)}>
          {fix === "score" ? <ScoreFix state={state} names={names} push={push} onDone={() => setFix(null)} /> : <RotationFix state={state} names={names} push={push} onDone={() => setFix(null)} />}
        </Overlay>
      )}
      {timeoutBy && (
        <Overlay title="Timeout card" onClose={() => setTimeoutBy(null)}>
          <TimeoutCard state={state} caller={timeoutBy} names={names} />
        </Overlay>
      )}
      {subFor && <SubSheet k={subFor} state={state} names={names} onClose={() => setSubFor(null)} push={push} />}
    </Shell>
  );
}

function nearestBlocker(blockers: { jersey: number; at: Pt }[], via?: Pt, to?: Pt): number | undefined {
  if (!blockers.length) return undefined;
  if (!via || !to) return blockers[0].jersey;
  const t = (9 - via.x) / (to.x - via.x || 1);
  const yAtNet = via.y + (to.y - via.y) * t;
  return blockers.reduce((b, c) => (Math.abs(c.at.y - yAtNet) < Math.abs(b.at.y - yAtNet) ? c : b)).jersey;
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="fixed inset-0 flex flex-col bg-fzd text-white">{children}</div>;
}

function Header({ state, names, sync, canUndo, onUndo, onMenu }: { state: MatchState; names: Record<Side, string>; sync: SyncState; canUndo: boolean; onUndo: () => void; onMenu: () => void }) {
  const set = currentSet(state);
  const serving = state.rally?.serving;
  // a save that is waiting for the connection shows as offline, not as saving forever
  const offline = useIsOffline();
  const shown: SyncState = sync !== "saved" && sync !== "stale" && offline ? "offline" : sync;
  const [word, dot, full] = {
    saved: ["Saved", "bg-[#2ecc71]", "Every rally is saved"],
    saving: ["Saving…", "bg-ball", "Saving the last entry"],
    offline: ["Offline", "bg-opp", "Offline: rallies are kept on this phone and upload when the connection is back"],
    error: ["Retrying", "bg-opp", "Not saved to the server yet: retrying. Rallies are kept on this phone"],
    stale: ["Not saved", "bg-opp", "Not saved: this match has newer entries from another screen"],
  }[shown];
  return (
    <header className="flex items-center gap-1 bg-navy px-2 pb-2 pt-[max(8px,env(safe-area-inset-top))]">
      <BackArrow fallback="/" label="Back" />
      <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        <TeamScore name={names.home} sets={state.setsWon.home} pts={set?.score.home ?? 0} serving={serving === "home"} align="right" />
        <span className="text-center text-xs font-semibold text-[#9fb0cc]">
          Set {set?.n ?? 1}
          {/* words only when something needs attention: saved and saving change with every tap, and would make the names jump */}
          <span role="status" aria-label={full} title={full} className="mt-0.5 flex items-center justify-center gap-1 text-[11px] leading-none text-white">
            <span aria-hidden="true" className={`h-2 w-2 rounded-full ${dot}`} />
            {shown === "offline" || shown === "error" || shown === "stale" ? word : <span className="sr-only">{word}</span>}
          </span>
        </span>
        <TeamScore name={names.away} sets={state.setsWon.away} pts={set?.score.away ?? 0} serving={serving === "away"} align="left" />
      </div>
      <button onClick={onUndo} disabled={!canUndo} aria-label="Undo last entry" className="flex h-11 w-11 items-center justify-center rounded-lg active:bg-white/15 disabled:opacity-30">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5" /><path d="M4 9h11a5 5 0 0 1 0 10h-3" /></svg>
      </button>
      <button onClick={onMenu} aria-label="Match menu" className="flex h-11 w-10 items-center justify-center rounded-lg active:bg-white/15"><Icon name="more" size={24} className="rotate-90" /></button>
    </header>
  );
}

function TeamScore({ name, sets, pts, serving, align }: { name: string; sets: number; pts: number; serving: boolean; align: "left" | "right" }) {
  return (
    <div className={`flex min-w-0 items-center gap-2 ${align === "right" ? "flex-row-reverse text-right" : ""}`}>
      <span className="font-display text-4xl font-extrabold tabular-nums leading-none">{pts}</span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold">{serving && <span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-ball align-middle" aria-label="serving" />}{name}</span>
        <span className="block text-xs text-[#9fb0cc]">Sets {sets}</span>
      </span>
    </div>
  );
}

function Sheet(p: {
  phase: Phase;
  state: MatchState;
  draft: Draft;
  update: (fn: (d: Draft) => Draft) => void;
  names: Record<Side, string>;
  server: { side: Side; jersey: number } | null;
  suggested?: number;
  onUndo: () => void;
  canUndo: boolean;
  locked: boolean;
  reopened: boolean;
  onReopen: () => void;
  onServe: (k: "in" | "ace" | "error", to?: Pt) => void;
  onAttack: (o: "kill" | "dug" | "blocked" | "covered" | "error") => void;
  onNotDug: () => void;
  onAceNoTouch: () => void;
}) {
  const { phase, draft, update, names } = p;
  const strip = useRef<{ x: number } | null>(null);
  const touches = p.state.rally?.touches ?? [];
  const btn = "min-h-12 rounded-lg px-2 font-semibold active:scale-[.98]";

  let title = "";
  let hint = "";
  let body: React.ReactNode = null;
  if (phase.kind === "serve" && p.server) {
    title = `#${p.server.jersey} serving · ${names[p.server.side]}`;
    hint = "Drag from the server to where the serve went, or tap the spot or the player it went to.";
    body = (
      <div className="grid grid-cols-3 gap-2">
        <button className={`${btn} bg-ball text-navy`} onClick={() => p.onServe("ace", draft.serveTo)}>Ace</button>
        <button className={`${btn} bg-opp`} onClick={() => p.onServe("error", draft.serveTo)}>Serve error</button>
        <button className={`${btn} bg-white/10`} onClick={() => p.onServe("in", draft.serveTo)}>In play</button>
      </div>
    );
  }
  if (phase.kind === "receive" || phase.kind === "dig") {
    const word = phase.kind === "receive" ? "passed" : "dug it";
    title = `${names[phase.side]}: who ${word}?`;
    hint = p.suggested !== undefined ? `Tap the player. #${p.suggested} is closest.` : "Tap the player.";
    body = (
      <div className="space-y-2">
        <div className="grid grid-cols-3 gap-2">
          {phase.kind === "receive" ? (
            <button className={`${btn} bg-ball text-navy`} onClick={p.onAceNoTouch}>Ace, no touch</button>
          ) : (
            <button className={`${btn} bg-ball text-navy`} onClick={p.onNotDug}>Not dug: kill</button>
          )}
          <button aria-pressed={draft.grade === "="} className={`${btn} ${draft.grade === "=" ? "bg-opp" : "bg-white/10"}`} onClick={() => update((d) => ({ ...d, grade: d.grade === "=" ? undefined : "=" }))}>
            {phase.kind === "receive" ? "Shanked" : "Dig error"}
          </button>
          <button aria-pressed={draft.grade === "/"} className={`${btn} ${draft.grade === "/" ? "bg-white text-navy" : "bg-white/10"}`} onClick={() => update((d) => ({ ...d, grade: d.grade === "/" ? undefined : "/" }))}>
            Overpass
          </button>
        </div>
        {draft.gradesOpen ? (
          <div className="grid grid-cols-4 gap-2">
            {FIRST_GRADES.map(({ g, label }) => (
              <button key={g} aria-pressed={draft.grade === g} className={`${btn} min-h-11 text-sm ${draft.grade === g ? "bg-white text-navy" : "bg-white/10"}`} onClick={() => update((d) => ({ ...d, grade: g }))}>
                {label} {g}
              </button>
            ))}
          </div>
        ) : (
          <button className="min-h-11 text-sm font-semibold text-[#cfdcff] underline" onClick={() => update((d) => ({ ...d, gradesOpen: true }))}>
            Grade it (optional{draft.grade ? `: ${gradeWord(phase.kind === "receive" ? "receive" : "dig", draft.grade)}` : ""})
          </button>
        )}
      </div>
    );
  }
  if (phase.kind === "attack") {
    const A = phase.side;
    const pos = draft.attacker !== undefined ? positionOf(p.state.setup, A, draft.attacker) : null;
    const tempo = draft.tempo ?? (pos === "MB" ? "quick" : "high");
    const z = draft.via ? zoneOf(A, draft.via)?.zone : undefined;
    const landing = draft.to ? zoneOf(other(A), draft.to) : null;
    const covered = p.state.rally?.touches.at(-1);
    const wasCovered = covered?.skill === "attack" && covered.grade === "!";
    title = draft.attacker === undefined ? (wasCovered ? `Covered · ${names[A]} attack again` : `${names[A]} attack`) : `#${draft.attacker}${pos ? ` ${pos}` : ""} · zone ${z ?? "?"} · ${attackCombo(z, tempo) ?? ""}${draft.to ? ` → ${landing ? `zone ${landing.zone}${landing.sub}` : "out"}` : ""}`;
    hint = draft.attacker === undefined && wasCovered ? `Saved: #${covered.jersey}'s attack came back off the block and ${names[A]} kept it up. Drag whoever hits next.` : draft.attacker === undefined ? "Drag the attacker to draw the approach, then drag into their court where the ball went." : draft.to ? "Drag their front row to the net to set the block. Then pick the result." : "Now drag from the attacker into their court where the ball went.";
    const need = draft.attacker === undefined;
    body = (
      <div className="space-y-2">
        <div className="flex gap-2">
          {(["quick", "high"] as Tempo[]).map((t) => (
            <button key={t} aria-pressed={tempo === t} className={`min-h-11 flex-1 rounded-lg text-sm font-semibold ${tempo === t ? "bg-white text-navy" : "bg-white/10"}`} onClick={() => update((d) => ({ ...d, tempo: t }))}>
              {t === "quick" ? "Quick" : "High"} set
            </button>
          ))}
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          <button disabled={need} className={`${btn} bg-ball text-navy disabled:opacity-40`} onClick={() => p.onAttack("kill")}>Kill</button>
          <button disabled={need} className={`${btn} bg-white/10 disabled:opacity-40`} onClick={() => p.onAttack("dug")}>Dug</button>
          <button disabled={need} className={`${btn} bg-white/10 disabled:opacity-40`} onClick={() => p.onAttack("blocked")}>Blocked</button>
          <button disabled={need} className={`${btn} bg-white/10 text-sm disabled:opacity-40`} onClick={() => p.onAttack("covered")}>Covered</button>
          <button disabled={need} className={`${btn} bg-opp disabled:opacity-40`} onClick={() => p.onAttack("error")}>Error</button>
        </div>
      </div>
    );
  }
  if (phase.kind === "finished") {
    title = `${names[phase.winner]} win ${p.state.setsWon[phase.winner]}–${p.state.setsWon[other(phase.winner)]}`;
    if (p.locked) {
      hint = "Match over. Stats and Rallies are below. Nothing here changes unless you reopen the match.";
      body = (
        <button className={`${btn} w-full border border-white/30 bg-transparent`} onClick={p.onReopen}>
          Reopen to correct the last point
        </button>
      );
    } else hint = "Reopened. Undo (top right) takes back the last point and the match goes back to live.";
  }

  return (
    <section className="border-t border-white/10 bg-navy px-3 pt-2" aria-live="polite">
      <div
        className="mb-2 flex min-h-8 touch-pan-y items-center gap-1 overflow-x-auto text-xs"
        onPointerDown={(e) => (strip.current = { x: e.clientX })}
        onPointerUp={(e) => {
          if (strip.current && e.clientX - strip.current.x > 70 && p.canUndo) p.onUndo();
          strip.current = null;
        }}
        aria-label="This rally. Swipe right to undo."
      >
        {phase.kind === "finished" ? (
          <span className="text-[#9fb0cc]">Match over</span>
        ) : touches.length ? (
          touches.map((t, i) => (
            <span key={i} className="shrink-0 rounded bg-white/10 px-1.5 py-1 font-semibold">
              {SKILL_SHORT[t.skill]} #{t.jersey}
              {t.grade && !t.gradeInferred ? ` · ${gradeWord(t.skill, t.grade)}` : ""}
            </span>
          ))
        ) : (
          <span className="text-[#9fb0cc]">New rally · swipe here to undo</span>
        )}
      </div>
      <p className="font-display text-xl font-bold leading-tight">{title}</p>
      <p className="mb-2 text-sm text-[#cfdcff]">{hint}</p>
      {body}
      <div className="h-2" />
    </section>
  );
}

const SKILL_SHORT: Record<string, string> = { serve: "Serve", receive: "Pass", set: "Set", attack: "Attack", block: "Block", dig: "Dig", freeball: "Free" };

function ViewTabs({ view, setView, first }: { view: View; setView: (v: View) => void; first: string }) {
  const tabs: [View, string][] = [
    ["court", first],
    ["rallies", "Rallies"],
    ["stats", "Stats"],
  ];
  return (
    <nav className="grid grid-cols-3 border-t border-white/10 bg-navy pb-[env(safe-area-inset-bottom)]" aria-label="Match views">
      {tabs.map(([v, label]) => (
        <button key={v} aria-current={view === v ? "page" : undefined} onClick={() => setView(v)} className={`min-h-12 text-sm font-bold ${view === v ? "text-ball" : "text-[#9fb0cc]"}`}>
          {label}
        </button>
      ))}
    </nav>
  );
}

/**
 * This copy of the match fell behind: the match was scouted on another screen (another tab, another phone) since it
 * loaded. Its newest entries were refused, so they cannot land on top of the other screen's; reloading shows the match
 * as saved.
 */
function StaleNotice({ unsaved }: { unsaved: number }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/60 sm:items-center sm:justify-center" role="alertdialog" aria-modal="true" aria-labelledby="stale-title" aria-describedby="stale-text">
      <div className="w-full rounded-t-2xl bg-surface p-4 pb-[max(16px,env(safe-area-inset-bottom))] text-ink sm:max-w-md sm:rounded-2xl">
        <h2 id="stale-title" className="font-display text-2xl font-bold">This match changed on another screen</h2>
        <p id="stale-text" className="mt-2 text-muted">
          It was scouted somewhere else after this screen loaded it. To keep those newer entries in order,{" "}
          {unsaved === 1 ? "the last entry made here was" : `the last ${unsaved} entries made here were`} not saved. Load the match as it is saved, then carry on from there.
        </p>
        <p className="mt-2 text-sm text-muted">To avoid this, scout each match on one screen at a time.</p>
        <button autoFocus onClick={() => window.location.reload()} className="mt-4 min-h-12 w-full rounded-lg bg-fz font-semibold text-white">
          Load the saved match
        </button>
      </div>
    </div>
  );
}

function Overlay({ children, onClose, title }: { children: React.ReactNode; onClose: () => void; title: string }) {
  useCloseOnBack(onClose);
  return (
    <div className="fixed inset-0 z-40 flex items-end bg-black/50" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className="max-h-[80vh] w-full overflow-y-auto rounded-t-2xl bg-surface p-4 pb-[max(16px,env(safe-area-inset-bottom))] text-ink" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold">{title}</h2>
          <button onClick={onClose} className="min-h-11 px-3 font-semibold text-fz">Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Menu({ matchId, onClose, state, names, push, flip, setFlip, onTimeout, onFix }: { matchId: string; onClose: () => void; state: MatchState; names: Record<Side, string>; push: (i: EventInput[]) => void; flip: boolean; setFlip: (f: boolean) => void; onTimeout: (s: Side) => void; onFix: (f: "score" | "rotation") => void }) {
  const set = currentSet(state);
  const live = !!state.rally;
  const b = "flex min-h-12 w-full items-center gap-3 rounded-lg border border-line px-3 text-left font-semibold transition-colors duration-150 active:bg-bg disabled:opacity-40";
  return (
    <Overlay onClose={onClose} title="Match">
      <div className="space-y-2">
        <p className="text-sm font-semibold text-muted">Point without a recorded touch (net, rotation fault, referee call)</p>
        <div className="grid grid-cols-2 gap-2">
          {SIDES.map((s) => (
            <button key={s} disabled={!live} className={b} onClick={() => { push([{ type: "rally_end", winner: s, reason: "fault" }]); onClose(); }}>
              Point {names[s]}
            </button>
          ))}
        </div>
        <p className="pt-2 text-sm font-semibold text-muted">Timeouts this set</p>
        <div className="grid grid-cols-2 gap-2">
          {SIDES.map((s) => (
            <button key={s} disabled={!live || !set || set.timeouts[s] >= state.setup.rules.timeoutsPerSet} className={b} onClick={() => { push([{ type: "timeout", side: s }]); onClose(); onTimeout(s); }}>
              Timeout {names[s]} ({set?.timeouts[s] ?? 0}/{state.setup.rules.timeoutsPerSet})
            </button>
          ))}
        </div>
        {live && (
          <>
            <p className="pt-2 text-sm font-semibold text-muted">Corrections, when the scoreboard disagrees</p>
            <div className="grid grid-cols-2 gap-2">
              <button className={b} onClick={() => { onClose(); onFix("score"); }}>Fix the score</button>
              <button className={b} onClick={() => { onClose(); onFix("rotation"); }}>Fix the rotation</button>
            </div>
          </>
        )}
        <p className="pt-2 text-sm font-semibold text-muted">Match</p>
        <button className={b} onClick={() => { setFlip(!flip); onClose(); }}><Icon name="court" className="text-muted" />Swap ends: put {flip ? names.home : names.away} at the bottom</button>
        {live && <p className="pt-1 text-sm text-muted">Substitution: press and hold a player on the court.</p>}
        <DialogLink href={`/matches/${matchId}/review`} className={b} onClick={onClose}><Icon name="steps" className="text-muted" />Step through rallies</DialogLink>
        <a href={`/export/match/${matchId}`} download className={b}><Icon name="download" className="text-muted" />Download every touch (CSV)</a>
        <p className="text-xs text-muted">Includes the rallies already saved to the server.</p>
      </div>
    </Overlay>
  );
}

function SubSheet({ k, state, names, onClose, push }: { k: string; state: MatchState; names: Record<Side, string>; onClose: () => void; push: (i: EventInput[]) => void }) {
  const { side, jersey } = parseKey(k);
  const set = currentSet(state);
  if (!set) return null;
  const lu = set.lineups[side];
  const isLib = lu.liberos.includes(jersey);
  const bench = state.setup[side].roster.filter((p) => !set.rot[side].includes(p.jersey) && !lu.liberos.includes(p.jersey));
  const left = state.setup.rules.subsPerSet - set.subs[side];
  return (
    <Overlay onClose={onClose} title={`Substitute #${jersey}`}>
      <p className="mb-3 text-sm text-muted">{names[side]} · {left} of {state.setup.rules.subsPerSet} subs left this set</p>
      {isLib ? (
        <p>The libero swaps in and out automatically for the back-row players you chose at the start of the set.</p>
      ) : (
        <div className="grid grid-cols-4 gap-2">
          {bench.map((p) => (
            <button key={p.jersey} disabled={left <= 0} onClick={() => { push([{ type: "sub", side, out: jersey, in: p.jersey }]); onClose(); }} className="flex min-h-14 flex-col items-center justify-center rounded-lg bg-fz text-white disabled:opacity-40">
              <span className="font-display text-2xl font-extrabold leading-none">{p.jersey}</span>
              <span className="text-[11px]">{p.position ?? ""}</span>
            </button>
          ))}
          {!bench.length && <p className="col-span-4 text-muted">No one on the bench.</p>}
        </div>
      )}
    </Overlay>
  );
}
