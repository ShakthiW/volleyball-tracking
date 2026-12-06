import type { Pt, Side, Tempo } from "./types";

export const NET_X = 9;

/** Convert a canonical point into a team's own view: depth from the net and distance from their left sideline. */
export function toLocal(side: Side, p: Pt): { depth: number; lateral: number } {
  return side === "home" ? { depth: NET_X - p.x, lateral: p.y } : { depth: p.x - NET_X, lateral: 9 - p.y };
}

export function fromLocal(side: Side, depth: number, lateral: number): Pt {
  return side === "home" ? { x: NET_X - depth, y: lateral } : { x: NET_X + depth, y: 9 - lateral };
}

export const sideOfPoint = (p: Pt): Side => (p.x < NET_X ? "home" : "away");

export function inCourt(p: Pt): boolean {
  return p.x >= 0 && p.x <= 18 && p.y >= 0 && p.y <= 9;
}

// 9 zones per side, DataVolley layout: front 4-3-2, middle 7-8-9, back 5-6-1 (from the team's own view)
const ZONES = [
  [4, 3, 2],
  [7, 8, 9],
  [5, 6, 1],
];

export interface ZoneHit {
  zone: number;
  /** A front-left, B front-right, C back-right, D back-left, within the zone */
  sub: "A" | "B" | "C" | "D";
}

/** Zone of a point on a given side's half, or null if it isn't inside that half. */
export function zoneOf(side: Side, p: Pt): ZoneHit | null {
  const { depth, lateral } = toLocal(side, p);
  if (depth < 0 || depth > 9 || lateral < 0 || lateral > 9) return null;
  const row = Math.min(2, Math.floor(depth / 3));
  const col = Math.min(2, Math.floor(lateral / 3));
  const front = depth - row * 3 < 1.5;
  const left = lateral - col * 3 < 1.5;
  const sub = front ? (left ? "A" : "B") : left ? "D" : "C";
  return { zone: ZONES[row][col], sub };
}

/** Where a player in rotation slot P1..P6 (0..5) stands by default. */
export function slotPoint(side: Side, slot: number): Pt {
  const spots: [number, number][] = [
    [6.8, 7.5], // P1 right back
    [1.4, 7.5], // P2 right front
    [1.4, 4.5], // P3 middle front
    [1.4, 1.5], // P4 left front
    [6.8, 1.5], // P5 left back
    [6.8, 4.5], // P6 middle back
  ];
  const [d, l] = spots[slot];
  return fromLocal(side, d, l);
}

/** Server stands behind their own end line, on the right. */
export const serverPoint = (side: Side): Pt => fromLocal(side, 9.8, 7.2);

/** Attack combination code (DataVolley style) from the start zone and tempo. */
export function attackCombo(startZone: number | undefined, tempo: Tempo): string | undefined {
  if (startZone === undefined) return undefined;
  const map: Record<number, [string, string]> = {
    4: ["X5", "V5"],
    3: ["X1", "V3"],
    2: ["X6", "V6"],
    1: ["X8", "V8"],
    6: ["XP", "VP"],
    7: ["X5", "V5"],
    9: ["X6", "V6"],
    8: ["XP", "VP"],
  };
  const pair = map[startZone];
  return pair ? (tempo === "quick" ? pair[0] : pair[1]) : undefined;
}

export type Direction = "line" | "straight" | "cross" | "sharp cross" | "tip";

/** Shot direction from the takeoff point to where the ball landed. */
export function shotDirection(from: Pt, to: Pt): Direction {
  const depth = Math.max(0.01, Math.abs(to.x - from.x));
  const lat = Math.abs(to.y - from.y);
  const ang = (Math.atan2(lat, depth) * 180) / Math.PI;
  if (Math.abs(to.x - NET_X) < 1.6 && depth < 3) return "tip";
  if (ang < 14) return from.y < 2.2 || from.y > 6.8 ? "line" : "straight";
  return ang < 42 ? "cross" : "sharp cross";
}

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
