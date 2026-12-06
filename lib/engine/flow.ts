import type { MatchState } from "./engine";
import { other, type Side } from "./types";

/** What the live screen should ask for next. Derived from the log, so undo just works. */
export type Phase =
  | { kind: "set_setup"; set: number }
  | { kind: "serve"; side: Side }
  | { kind: "receive"; side: Side }
  | { kind: "attack"; side: Side }
  | { kind: "dig"; side: Side }
  | { kind: "finished"; winner: Side };

export function phaseOf(s: MatchState): Phase {
  if (s.finished && s.winner) return { kind: "finished", winner: s.winner };
  if (!s.rally) return { kind: "set_setup", set: s.sets.length + 1 };
  const last = s.rally.touches.at(-1);
  if (!last) return { kind: "serve", side: s.rally.serving };
  switch (last.skill) {
    case "serve":
      return { kind: "receive", side: other(last.side) };
    case "receive":
    case "dig":
      // "/" = overpass: the ball went straight back over the net
      if (last.grade === "/") return { kind: "attack", side: other(last.side) };
      return { kind: "attack", side: last.side };
    case "set":
    case "freeball":
      return { kind: "attack", side: last.side };
    case "attack":
      // "!" = blocked back but covered: the same team attacks again
      if (last.grade === "!") return { kind: "attack", side: last.side };
      return { kind: "dig", side: other(last.side) };
    case "block":
      // a soft block touch keeps the ball on the attacking side's opponents to play
      return { kind: "attack", side: last.side };
  }
}
