import "server-only";
import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { cacheLife, cacheTag } from "next/cache";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { isUuid, tags } from "@/lib/cache-tags";
import { db } from "@/lib/db";
import { match, matchEvent, player, team } from "@/lib/db/schema";
import { replay } from "@/lib/engine/engine";
import { buildReport, type ReportInput } from "@/lib/engine/report";
import type { MatchEvent, Side } from "@/lib/engine/types";

// Data access layer. Every read resolves the signed-in user from the session first, then passes the user id to a
// cached function: the cache is keyed by that id, so one coach's data can never be served to another.
// Cached reads are tagged per user, and the server actions that change them call updateTag().

export async function listTeams() {
  const u = await requireUser();
  return teamsFor(u.id);
}

async function teamsFor(userId: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.teams(userId));
  const [teams, players] = await Promise.all([
    db.select().from(team).where(eq(team.userId, userId)).orderBy(desc(team.isOwn), asc(team.name)),
    db.select().from(player).where(eq(player.userId, userId)).orderBy(asc(player.jersey)),
  ]);
  return teams.map((t) => ({ ...t, players: players.filter((p) => p.teamId === t.id) }));
}

export async function getTeam(id: string) {
  const u = await requireUser();
  const t = isUuid(id) ? await teamFor(u.id, id) : null;
  if (!t) notFound();
  return t;
}

async function teamFor(userId: string, id: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.teams(userId));
  const [[t], players] = await Promise.all([
    db.select().from(team).where(and(eq(team.id, id), eq(team.userId, userId))),
    db.select().from(player).where(and(eq(player.teamId, id), eq(player.userId, userId))).orderBy(asc(player.jersey)),
  ]);
  return t ? { ...t, players } : null;
}

export async function listMatches() {
  const u = await requireUser();
  return matchesFor(u.id);
}

async function matchesFor(userId: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.matches(userId));
  return db
    .select({ id: match.id, setup: match.setup, status: match.status, summary: match.summary, playedAt: match.playedAt, venue: match.venue })
    .from(match)
    .where(eq(match.userId, userId))
    .orderBy(desc(match.playedAt));
}

const homeTeam = alias(team, "home_team");
const awayTeam = alias(team, "away_team");

/**
 * A match without its events, in one query: the phone usually has the events already, so it fetches only
 * what it is missing (see loadEvents). `eventCount` and `lastEventId` let it check its copy is current.
 * Not cached: it must always reflect the latest saved rally.
 */
export async function getMatch(id: string) {
  const u = await requireUser();
  if (!isUuid(id)) notFound();
  const [m] = await db
    .select({
      id: match.id,
      setup: match.setup,
      status: match.status,
      homeColor: homeTeam.color,
      awayColor: awayTeam.color,
      eventCount: sql<number>`(select count(*)::int from ${matchEvent} where ${matchEvent.matchId} = ${match.id})`,
      lastEventId: sql<string | null>`(select ${matchEvent.id} from ${matchEvent} where ${matchEvent.matchId} = ${match.id} order by ${matchEvent.seq} desc limit 1)`,
    })
    .from(match)
    .leftJoin(homeTeam, eq(homeTeam.id, match.homeTeamId))
    .leftJoin(awayTeam, eq(awayTeam.id, match.awayTeamId))
    .where(and(eq(match.id, id), eq(match.userId, u.id)));
  if (!m) notFound();
  return m;
}

/** Events of one of the user's matches, from position `fromSeq` on. */
export async function readEvents(userId: string, matchId: string, fromSeq = 0): Promise<MatchEvent[]> {
  const rows = await db
    .select({ payload: matchEvent.payload })
    .from(matchEvent)
    .where(and(eq(matchEvent.matchId, matchId), eq(matchEvent.userId, userId), sql`${matchEvent.seq} >= ${fromSeq}`))
    .orderBy(asc(matchEvent.seq));
  return rows.map((r) => r.payload);
}


/**
 * Scouting report for one team over every match it played, built on the server so the phone only receives the
 * numbers. Three queries run together: the team with its roster, its matches, and those matches' events.
 */
export async function getTeamReport(id: string) {
  const u = await requireUser();
  const r = isUuid(id) ? await reportFor(u.id, id) : null;
  if (!r) notFound();
  return r;
}

async function reportFor(userId: string, teamId: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag(tags.teams(userId), tags.matches(userId));
  const inTeam = and(eq(match.userId, userId), or(eq(match.homeTeamId, teamId), eq(match.awayTeamId, teamId)));
  const [[t], players, matches, events] = await Promise.all([
    db.select({ id: team.id, name: team.name, color: team.color, isOwn: team.isOwn }).from(team).where(and(eq(team.id, teamId), eq(team.userId, userId))),
    db.select({ jersey: player.jersey, name: player.name, position: player.position }).from(player).where(and(eq(player.teamId, teamId), eq(player.userId, userId))).orderBy(asc(player.jersey)),
    db.select({ id: match.id, setup: match.setup, homeTeamId: match.homeTeamId, playedAt: match.playedAt, status: match.status, summary: match.summary }).from(match).where(inTeam).orderBy(desc(match.playedAt)),
    db
      .select({ matchId: matchEvent.matchId, payload: matchEvent.payload })
      .from(matchEvent)
      .innerJoin(match, eq(match.id, matchEvent.matchId))
      .where(and(eq(matchEvent.userId, userId), inTeam))
      .orderBy(asc(matchEvent.matchId), asc(matchEvent.seq)),
  ]);
  if (!t) return null;

  const byMatch = new Map<string, MatchEvent[]>();
  for (const e of events) byMatch.set(e.matchId, [...(byMatch.get(e.matchId) ?? []), e.payload]);
  const inputs: ReportInput[] = [];
  const list = matches.map((m) => {
    const side: Side = m.homeTeamId === teamId ? "home" : "away";
    const opp = side === "home" ? "away" : "home";
    inputs.push({ state: replay(m.setup, byMatch.get(m.id) ?? []), side });
    return {
      id: m.id,
      opponent: m.setup[opp].name,
      playedAt: m.playedAt,
      status: m.status,
      sets: m.summary ? `${m.summary.setsWon[side]}–${m.summary.setsWon[opp]}` : "0–0",
    };
  });
  return { team: t, players, matches: list, report: buildReport(inputs) };
}
