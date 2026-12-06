import { describe, expect, it } from "vitest";
import { CHART_SURFACE, contrast, deltaE, teamSeries } from "./chart-colors";

describe("team chart colours", () => {
  it("lifts a dark team colour until it reads on the dark surface", () => {
    const s = teamSeries({ home: "#0d1b33", away: "#d7263d" });
    expect(contrast(s.home, CHART_SURFACE)).toBeGreaterThanOrEqual(3);
    expect(contrast(s.away, CHART_SURFACE)).toBeGreaterThanOrEqual(3);
  });
  it("keeps two teams apart when their colours are alike", () => {
    const s = teamSeries({ home: "#0f8a5f", away: "#11905f" });
    expect(deltaE(s.home, s.away)).toBeGreaterThanOrEqual(15);
  });
  it("leaves readable, distinct colours alone", () => {
    expect(teamSeries({ home: "#ef8a3a", away: "#ffd23f" })).toEqual({ home: "#ef8a3a", away: "#ffd23f" });
  });
});

describe("every pair of the app's team colours", () => {
  const TEAM = ["#0d1b33", "#1c4fa3", "#d7263d", "#0a8f5a", "#6b2fb3", "#e07a12", "#111111", "#0f7c8c"];
  it("ends up readable and distinct on charts", () => {
    for (const home of TEAM)
      for (const away of TEAM) {
        const s = teamSeries({ home, away });
        expect(contrast(s.home, CHART_SURFACE), `${home}`).toBeGreaterThanOrEqual(3);
        expect(contrast(s.away, CHART_SURFACE), `${away}`).toBeGreaterThanOrEqual(3);
        expect(deltaE(s.home, s.away), `${home} vs ${away}`).toBeGreaterThanOrEqual(15);
      }
  });
});
