import type { Side } from "@/lib/engine/types";

// Team colours are picked for jerseys, not for a dark chart: a navy team would vanish on the match screen.
// Charts keep each team's own hue, lifted until it reads on the surface, and fall back to a validated
// slot when the two teams would be hard to tell apart.

/** the match screen's chart surface (bg-fzd) */
export const CHART_SURFACE = "#10306a";
/** reference categorical slots, stepped for this dark surface and validated as a set (contrast, CVD) */
export const SLOTS = ["#338ced", "#e76624", "#00a888", "#d28e05"] as const;

/**
 * Outcomes keep one colour on every chart, the court shot charts included: kill yellow, error red, block teal,
 * kept in play blue (covered a lighter blue), ace violet. Checked with the dataviz validator on the dark surface
 * (CVD and normal-vision separation pass; the yellow sits above the lightness band, so bars also carry numbers).
 */
export const OUTCOME = { kill: "#f5c518", error: "#ff5a6e", block: "#00a888", play: "#338ced", covered: "#7fd0ff", ace: "#a07cff" } as const;

/** What an attack became. */
export const ATTACK_COLORS = { kill: OUTCOME.kill, error: OUTCOME.error, blocked: OUTCOME.block, play: OUTCOME.play } as const;

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const toHex = (c: number[]) => `#${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0")).join("")}`;
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luminance = (hex: string) => {
  const [r, g, b] = rgb(hex).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const oklab = (hex: string) => {
  const [r, g, b] = rgb(hex).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
/** perceptual distance, OKLab ×100 (15 is the floor for telling two series apart) */
export const deltaE = (a: string, b: string) => {
  const [p, q] = [oklab(a), oklab(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 100;
};

/** mix toward white until the colour clears 3:1 on the surface */
export function lift(hex: string, surface = CHART_SURFACE) {
  const c = /^#[0-9a-f]{6}$/i.test(hex) ? hex : "#8a94a6";
  for (let k = 0; k <= 10; k++) {
    const mixed = toHex(rgb(c).map((v) => v + (1 - v) * (k / 10)));
    if (contrast(mixed, surface) >= 3) return mixed;
  }
  return "#ffffff";
}

/** Series colours for the two teams on the dark chart surface. */
export function teamSeries(colors: Record<Side, string>): Record<Side, string> {
  const home = lift(colors.home);
  let away = lift(colors.away);
  if (deltaE(home, away) < 15) away = SLOTS.find((s) => deltaE(home, s) >= 15) ?? "#ffffff";
  return { home, away };
}
