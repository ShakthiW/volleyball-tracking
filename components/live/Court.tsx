"use client";

import { useEffect, useRef, useState } from "react";
import { zoneOf } from "@/lib/engine/court";
import type { Pt, Side } from "@/lib/engine/types";

export type TokenMark = "glow" | "selected" | "dim" | "server" | "blocker";

export interface Token {
  key: string;
  side: Side;
  jersey: number;
  at: Pt;
  libero?: boolean;
  /** a role letter drawn on the token, such as S for the setter */
  role?: string | null;
  marks?: TokenMark[];
}

export interface Arrow {
  from: Pt;
  to: Pt;
  kind: "approach" | "attack" | "serve" | "ghost";
}

export type Gesture =
  | { type: "tap-token"; key: string }
  | { type: "tap-court"; at: Pt }
  | { type: "drag-token"; key: string; at: Pt; end: boolean }
  | { type: "drag-court"; from: Pt; at: Pt; end: boolean }
  | { type: "long-press"; key: string };

interface Props {
  tokens: Token[];
  arrows: Arrow[];
  ball?: Pt | null;
  /** start points of approaches, drawn as dashed circles */
  ghosts?: Pt[];
  flip: boolean;
  colors: Record<Side, string>;
  names: Record<Side, string>;
  onGesture: (g: Gesture) => void;
}

const MARGIN = 1.0; // metres of free zone drawn beside the court
/** metres drawn behind each end line: room for the server standing 0.8 m back, their token and the team name */
const END_MARGIN = 1.8;

export function Court({ tokens, arrows, ball, ghosts = [], flip, colors, names, onGesture }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const g = useRef<{ key: string | null; sx: number; sy: number; from: Pt; moved: boolean; timer: ReturnType<typeof setTimeout> | null; long: boolean } | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { w, h } = size;
  const k = Math.min(w / (9 + 2 * MARGIN), h / (18 + 2 * END_MARGIN)) || 1;
  const ox = (w - 9 * k) / 2;
  const oy = (h - 18 * k) / 2;
  const X = (p: Pt) => ox + (flip ? 9 - p.y : p.y) * k;
  const Y = (p: Pt) => oy + (flip ? p.x : 18 - p.x) * k;
  const toCourt = (cx: number, cy: number): Pt => {
    const r = wrap.current!.getBoundingClientRect();
    const sx = (cx - r.left - ox) / k;
    const sy = (cy - r.top - oy) / k;
    return { x: flip ? sy : 18 - sy, y: flip ? 9 - sx : sx };
  };
  const R = Math.max(17, k * 0.46);

  function down(e: React.PointerEvent) {
    const key = (e.target as Element).closest("[data-key]")?.getAttribute("data-key") ?? null;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const state = { key, sx: e.clientX, sy: e.clientY, from: toCourt(e.clientX, e.clientY), moved: false, timer: null as ReturnType<typeof setTimeout> | null, long: false };
    if (key)
      state.timer = setTimeout(() => {
        state.long = true;
        onGesture({ type: "long-press", key });
      }, 480);
    g.current = state;
  }
  function move(e: React.PointerEvent) {
    const s = g.current;
    if (!s || s.long) return;
    if (!s.moved && Math.hypot(e.clientX - s.sx, e.clientY - s.sy) < 8) return;
    s.moved = true;
    if (s.timer) clearTimeout(s.timer);
    const at = toCourt(e.clientX, e.clientY);
    onGesture(s.key ? { type: "drag-token", key: s.key, at, end: false } : { type: "drag-court", from: s.from, at, end: false });
  }
  function up(e: React.PointerEvent) {
    const s = g.current;
    g.current = null;
    if (!s) return;
    if (s.timer) clearTimeout(s.timer);
    if (s.long) return;
    const at = toCourt(e.clientX, e.clientY);
    if (!s.moved) onGesture(s.key ? { type: "tap-token", key: s.key } : { type: "tap-court", at });
    else onGesture(s.key ? { type: "drag-token", key: s.key, at, end: true } : { type: "drag-court", from: s.from, at, end: true });
  }
  function cancel() {
    if (g.current?.timer) clearTimeout(g.current.timer);
    g.current = null;
  }

  // `key` goes on the element directly: React rejects a key spread in with the other props
  const line = (a: Pt, b: Pt, { key, ...extra }: React.SVGProps<SVGLineElement>) => <line key={key} x1={X(a)} y1={Y(a)} x2={X(b)} y2={Y(b)} {...extra} />;
  // shorten an arrow so it starts and ends at the edge of the circles it joins
  const trim = (a: Pt, b: Pt, ra: number, rb: number): [Pt, Pt] => {
    const dx = X(b) - X(a);
    const dy = Y(b) - Y(a);
    const L = Math.hypot(dx, dy) || 1;
    const ux = dx / L;
    const uy = dy / L;
    return [toPt(X(a) + ux * ra, Y(a) + uy * ra), toPt(X(b) - ux * rb, Y(b) - uy * rb)];
  };
  const toPt = (sx: number, sy: number): Pt => {
    const cx = (sx - ox) / k;
    const cy = (sy - oy) / k;
    return { x: flip ? cy : 18 - cy, y: flip ? 9 - cx : cx };
  };

  const fs = Math.max(12, Math.min(22, k * 0.6));
  const zoneLabels: { p: Pt; z: number }[] = [];
  for (const side of ["home", "away"] as Side[])
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) {
        const p = { x: side === "home" ? 1.5 + i * 3 : 10.5 + i * 3, y: 1.5 + j * 3 };
        zoneLabels.push({ p, z: zoneOf(side, p)!.zone });
      }
  const bottomSide: Side = flip ? "away" : "home";

  return (
    <div
      ref={wrap}
      className="relative h-full w-full touch-none select-none"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={cancel}
      role="application"
      aria-label="Court. Tap or drag players and the ball."
    >
      {w > 0 && (
        <svg width={w} height={h} className="absolute inset-0">
          <defs>
            <marker id="ah-w" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto">
              <path d="M0 0L10 5L0 10z" fill="#fff" />
            </marker>
            <marker id="ah-y" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto">
              <path d="M0 0L10 5L0 10z" fill="#ffd23f" />
            </marker>
          </defs>
          <rect x={ox} y={oy} width={9 * k} height={18 * k} fill="#ef8a3a" />
          {[3, 6, 12, 15].map((x) => line({ x, y: 0 }, { x, y: 9 }, { key: `x${x}`, stroke: "#fff", strokeWidth: x === 6 || x === 12 ? 2 : 1, strokeOpacity: x === 6 || x === 12 ? 1 : 0.35, strokeDasharray: x === 6 || x === 12 ? undefined : "4 5" }))}
          {[3, 6].map((y) => line({ x: 0, y }, { x: 18, y }, { key: `y${y}`, stroke: "#fff", strokeOpacity: 0.35, strokeDasharray: "4 5" }))}
          <rect x={ox} y={oy} width={9 * k} height={18 * k} fill="none" stroke="#fff" strokeWidth={3} />
          {zoneLabels.map(({ p, z }, i) => (
            <text key={i} x={X(p)} y={Y(p) + fs * 0.35} fontSize={fs} textAnchor="middle" fill="#fff" fillOpacity={0.45} fontWeight={700} pointerEvents="none">
              {z}
            </text>
          ))}
          {line({ x: 9, y: -0.6 }, { x: 9, y: 9.6 }, { stroke: "#0d1b33", strokeWidth: Math.max(4, k * 0.16), strokeLinecap: "round" })}
          <text x={ox} y={oy + 18 * k + Math.min(MARGIN * k, 26) - 6} fontSize={13} fill="#fff" fontWeight={700} pointerEvents="none">
            {names[bottomSide]}
          </text>
          {/* top team's name on the right: their server stands back on the left (as seen from the bottom) */}
          <text x={ox + 9 * k} y={oy - 8} fontSize={13} fill="#fff" fontWeight={700} textAnchor="end" pointerEvents="none">
            {names[flip ? "home" : "away"]}
          </text>

          {tokens
            .filter((t) => t.marks?.includes("blocker"))
            .map((t) => {
              const a = { x: t.side === "home" ? 8.9 : 9.1, y: t.at.y - 0.45 };
              const b = { x: a.x, y: t.at.y + 0.45 };
              return (
                <g key={`blk${t.key}`} pointerEvents="none">
                  {line(a, b, { stroke: "#fff", strokeWidth: Math.max(9, k * 0.3), strokeLinecap: "round" })}
                  {line(a, b, { stroke: colors[t.side], strokeWidth: Math.max(5, k * 0.18), strokeLinecap: "round" })}
                </g>
              );
            })}

          {ghosts.map((p, i) => (
            <circle key={`g${i}`} cx={X(p)} cy={Y(p)} r={R * 0.8} fill="#fff" fillOpacity={0.15} stroke="#fff" strokeWidth={2} strokeDasharray="4 3" pointerEvents="none" />
          ))}

          {arrows.map((a, i) => {
            const [s, e] = trim(a.from, a.to, a.kind === "approach" ? R * 0.8 : R * 1.05, a.kind === "approach" ? R * 1.1 + 6 : R * 0.6 + 8);
            const yellow = a.kind === "attack";
            return line(s, e, {
              key: `a${i}`,
              stroke: yellow ? "#ffd23f" : "#fff",
              strokeOpacity: a.kind === "ghost" ? 0.5 : 1,
              strokeWidth: 3.5,
              strokeDasharray: a.kind === "approach" ? undefined : "9 6",
              markerEnd: `url(#${yellow ? "ah-y" : "ah-w"})`,
              pointerEvents: "none",
            });
          })}

          {ball && (
            <g pointerEvents="none">
              <circle cx={X(ball)} cy={Y(ball)} r={R * 1.1} fill="#ffd23f" opacity={0.3} />
              <circle cx={X(ball)} cy={Y(ball)} r={R * 0.55} fill="#ffd23f" stroke="#0d1b33" strokeWidth={2} />
            </g>
          )}

          {tokens.map((t) => {
            const m = t.marks ?? [];
            const cx = X(t.at);
            const cy = Y(t.at);
            const fill = t.libero ? "#fff" : colors[t.side];
            const text = t.libero ? colors[t.side] : "#fff";
            return (
              <g key={t.key} data-key={t.key} opacity={m.includes("dim") ? 0.45 : 1} style={{ cursor: "grab" }}>
                <circle cx={cx} cy={cy} r={R + 10} fill="transparent" />
                {m.includes("glow") && <circle cx={cx} cy={cy} r={R + 6} fill="none" stroke="#ffd23f" strokeWidth={3} className="animate-pulse" />}
                {m.includes("selected") && <circle cx={cx} cy={cy} r={R + 6} fill="none" stroke="#ffd23f" strokeWidth={4} />}
                <circle cx={cx} cy={cy} r={R} fill={fill} stroke={t.libero ? colors[t.side] : "#fff"} strokeWidth={2.5} />
                <text x={cx} y={cy + R * 0.36} fontSize={R * 1.0} textAnchor="middle" fill={text} fontWeight={800} className="font-display" pointerEvents="none">
                  {t.jersey}
                </text>
                {m.includes("server") && <circle cx={cx + R * 0.8} cy={cy - R * 0.8} r={R * 0.38} fill="#ffd23f" stroke="#0d1b33" strokeWidth={1.5} pointerEvents="none" />}
                {t.role && <RoleBadge x={cx + R * 0.78} y={cy + R * 0.78} r={R * 0.48} letter={t.role} />}
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

/** A small navy disc with a white letter, tucked on a token's lower right: S for the setter, L for a libero. */
export function RoleBadge({ x, y, r, letter }: { x: number; y: number; r: number; letter: string }) {
  return (
    <g pointerEvents="none" aria-hidden="true">
      <circle cx={x} cy={y} r={r} fill="#0d1b33" stroke="#fff" strokeWidth={1.5} />
      <text x={x} y={y + r * 0.42} fontSize={r * 1.25} textAnchor="middle" fill="#fff" fontWeight={800}>
        {letter}
      </text>
    </g>
  );
}
