import { zoneOf } from "@/lib/engine/court";
import { other, type Touch } from "@/lib/engine/types";

// Short, coach-readable text for touches and rally endings, shared by the rally list and the 3D replay.

export const REASON: Record<string, string> = {
  kill: "Kill",
  ace: "Ace",
  block: "Block",
  attack_error: "Attack error",
  serve_error: "Serve error",
  reception_error: "Ace (pass shanked)",
  fault: "Fault",
  other: "Point",
};

export function describeTouch(t: Touch): string {
  const g = t.grade && !t.gradeInferred ? ` ${t.grade}` : "";
  switch (t.skill) {
    case "serve":
      return `#${t.jersey} serve${t.to ? ` to ${zoneOf(other(t.side), t.to)?.zone ?? "out"}` : ""}${g}`;
    case "attack": {
      const land = t.to ? zoneOf(other(t.side), t.to) : null;
      const blk = t.blockers?.length ? ` vs ${t.blockers.length}-block` : "";
      return `#${t.jersey} ${t.combo ?? "attack"}${blk}${t.to ? ` → ${land ? land.zone + land.sub : "out"}` : ""} ${t.grade ?? ""}`;
    }
    default:
      return `#${t.jersey} ${t.skill}${g}`;
  }
}
