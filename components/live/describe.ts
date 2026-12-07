import { zoneOf } from "@/lib/engine/court";
import { gradeWord, other, SKILL_NAME, type Touch } from "@/lib/engine/types";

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

/** "#3 serve → zone 1 · ace", "#4 pass · good", "#8 X5 vs 2-block → zone 2B · kill". Inferred grades are left out. */
export function describeTouch(t: Touch): string {
  const word = t.grade && (!t.gradeInferred || t.skill === "attack") ? ` · ${gradeWord(t.skill, t.grade)}` : "";
  switch (t.skill) {
    case "serve": {
      const land = t.to ? zoneOf(other(t.side), t.to) : null;
      return `#${t.jersey} serve${t.to ? ` → ${land ? `zone ${land.zone}` : "out"}` : ""}${word}`;
    }
    case "attack": {
      const land = t.to ? zoneOf(other(t.side), t.to) : null;
      const blk = t.blockers?.length ? ` vs ${t.blockers.length}-block` : "";
      return `#${t.jersey} ${t.combo ?? "attack"}${blk}${t.to ? ` → ${land ? `zone ${land.zone}${land.sub}` : "out"}` : ""}${word}`;
    }
    default:
      return `#${t.jersey} ${SKILL_NAME[t.skill]}${word}`;
  }
}
