"use client";

import { RoleBadge } from "@/components/live/Court";
import type { Frame } from "@/lib/engine/review";
import type { Side } from "@/lib/engine/types";

// The court from above, home team at the bottom: where everyone stands at this step and where the ball has been.
// Match frame (metres): x along the court, 0 = home end line, 9 = net, 18 = away end line; y across it, 0–9.
// Screen: across the court left to right, the away end at the top.

const K = 20;
const sx = (y: number) => y * K;
const sy = (x: number) => (18 - x) * K;
const PAD = { x: 2.2, top: 3, bottom: 3 };

export function RallyDiagram({ frame, colors, label, roles }: { frame: Frame; colors: Record<Side, string>; label: string; roles?: Record<string, string | null> }) {
  const lines = [0, 6, 12, 18].map((x) => sy(x));
  const last = frame.trail.length - 1;
  return (
    <svg
      viewBox={`${-PAD.x * K} ${-PAD.top * K} ${(9 + 2 * PAD.x) * K} ${(18 + PAD.top + PAD.bottom) * K}`}
      className="mx-auto block h-full max-h-full w-auto max-w-full"
      role="img"
      aria-label={label}
    >
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0 0 10 5 0 10z" fill="#ffd23f" />
        </marker>
      </defs>
      <rect x={0} y={0} width={9 * K} height={18 * K} fill="#ef8a3a" stroke="#fff" strokeWidth={3} />
      {lines.slice(1, 3).map((y) => (
        <line key={y} x1={0} x2={9 * K} y1={y} y2={y} stroke="#fff" strokeWidth={2} />
      ))}
      <line x1={-0.6 * K} x2={9.6 * K} y1={sy(9)} y2={sy(9)} stroke="#0d1b33" strokeWidth={6} strokeLinecap="round" />

      {frame.trail.map(([a, b], i) => (
        <line
          key={i}
          x1={sx(a.y)}
          y1={sy(a.x)}
          x2={sx(b.y)}
          y2={sy(b.x)}
          stroke={i === last ? "#ffd23f" : "#ffffff"}
          strokeOpacity={i === last ? 1 : 0.55}
          strokeWidth={i === last ? 4 : 2.5}
          strokeDasharray={i === last ? undefined : "6 6"}
          strokeLinecap="round"
          markerEnd={i === last ? "url(#arrow)" : undefined}
        />
      ))}

      {frame.players.map((p) => {
        const c = colors[p.side];
        const active = p.key === frame.active;
        return (
          <g key={p.key} className="transition-transform duration-500 ease-out" style={{ transform: `translate(${sx(p.p.y)}px, ${sy(p.p.x)}px)` }}>
            {active && <circle r={17} fill="none" stroke="#ffd23f" strokeWidth={4} />}
            <circle r={12.5} fill={p.libero ? "#fff" : c} stroke={p.libero ? c : "#fff"} strokeWidth={2.5} />
            <text y={5} textAnchor="middle" fontSize={14} fontWeight={800} fill={p.libero ? c : "#fff"} style={{ fontFamily: "var(--font-barlow-condensed)" }}>
              {p.jersey}
            </text>
            {roles?.[p.key] && <RoleBadge x={10} y={10} r={6.5} letter={roles[p.key]!} />}
            {/* in the air (jumping to attack, block or serve): a small caret, which stays legible when blockers stand together */}
            {p.up && (
              <path d="M-5,-17 L0,-23 L5,-17Z" fill="#fff" stroke="#0d1b33" strokeWidth={1}>
                <title>In the air</title>
              </path>
            )}
          </g>
        );
      })}

      {frame.ball && (
        <g className="transition-transform duration-500 ease-out" style={{ transform: `translate(${sx(frame.ball.y)}px, ${sy(frame.ball.x)}px)` }}>
          <circle r={7} fill="#ffd23f" stroke="#0d1b33" strokeWidth={2.5} />
          {frame.end && <circle r={13} fill="none" stroke="#ffd23f" strokeWidth={2} strokeDasharray="3 3" />}
        </g>
      )}
    </svg>
  );
}
