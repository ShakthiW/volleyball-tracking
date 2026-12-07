"use server";

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { updateTag } from "next/cache";
import { editorScope, requireScope } from "@/lib/auth";
import { isUuid, tags } from "@/lib/cache-tags";
import { readEvents } from "@/lib/data";
import { db } from "@/lib/db";
import { match, player, team } from "@/lib/db/schema";
import { POSITIONS, RULES, type MatchEvent, type MatchSetup, type Position } from "@/lib/engine/types";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string; code?: "stale" };

const VIEW_ONLY = { ok: false, error: "You have view-only access to this club." } as const;

const clean = (v: unknown, max = 80) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// Every action resolves the club from the session (a signed cookie) and checks the coach may change it, then keeps its own
// database work to as few sequential round trips as possible: the database can be far from the server.
// updateTag() expires the user's cached lists and sends the refreshed page back in the same response.

// ---------- teams ----------

export async function saveTeam(input: { id?: string; name: string; shortName?: string; color?: string; isOwn?: boolean }): Promise<ActionResult<{ id: string }>> {
  const s = await editorScope();
  if (!s) return VIEW_ONLY;
  const name = clean(input.name);
  if (!name) return { ok: false, error: "Give the team a name." };
  const values = {
    name,
    shortName: clean(input.shortName, 6) || null,
    color: /^#[0-9a-f]{6}$/i.test(input.color ?? "") ? input.color! : "#0d1b33",
    isOwn: !!input.isOwn,
    updatedAt: new Date(),
  };
  let id = input.id;
  if (id) {
    if (!isUuid(id)) return { ok: false, error: "Unknown team." };
    await db.update(team).set(values).where(and(eq(team.id, id), eq(team.userId, s.ownerId)));
  } else {
    [{ id }] = await db.insert(team).values({ ...values, userId: s.ownerId }).returning({ id: team.id });
  }
  updateTag(tags.teams(s.ownerId));
  return { ok: true, data: { id: id! } };
}

export async function deleteTeam(id: string): Promise<ActionResult> {
  const s = await editorScope();
  if (!s) return VIEW_ONLY;
  if (!isUuid(id)) return { ok: false, error: "Team not found." };
  // matches keep their own copy of the teams (see match.setup), so deleting a team never changes past matches
  const gone = await db.delete(team).where(and(eq(team.id, id), eq(team.userId, s.ownerId))).returning({ id: team.id });
  if (!gone.length) return { ok: false, error: "Team not found." };
  updateTag(tags.teams(s.ownerId));
  updateTag(tags.matches(s.ownerId));
  return { ok: true, data: undefined };
}

// ---------- players ----------

export async function savePlayer(input: { id?: string; teamId: string; jersey: number; name?: string; position?: string | null }): Promise<ActionResult> {
  const s = await editorScope();
  if (!s) return VIEW_ONLY;
  if (!isUuid(input.teamId)) return { ok: false, error: "Unknown team." };
  const jersey = Math.trunc(Number(input.jersey));
  if (!Number.isFinite(jersey) || jersey < 0 || jersey > 99) return { ok: false, error: "Jersey must be 0–99." };
  const position = POSITIONS.includes(input.position as Position) ? (input.position as Position) : null;
  const name = clean(input.name) || null;
  try {
    if (input.id) {
      if (!isUuid(input.id)) return { ok: false, error: "Unknown player." };
      await db.update(player).set({ jersey, name, position }).where(and(eq(player.id, input.id), eq(player.userId, s.ownerId)));
    } else {
      // one statement: only inserts when the team belongs to this user
      const r = await db.execute(sql`
        insert into ${player} (team_id, user_id, jersey, name, position)
        select ${team.id}, ${team.userId}, ${jersey}, ${name}, ${position} from ${team}
        where ${team.id} = ${input.teamId}::uuid and ${team.userId} = ${s.ownerId}
        returning id`);
      if (!r.rows.length) return { ok: false, error: "Unknown team." };
    }
  } catch {
    return { ok: false, error: `#${jersey} is already on this team.` };
  }
  updateTag(tags.teams(s.ownerId));
  return { ok: true, data: undefined };
}

export async function deletePlayer(id: string) {
  const s = await editorScope();
  if (!s) return;
  if (!isUuid(id)) return;
  await db.delete(player).where(and(eq(player.id, id), eq(player.userId, s.ownerId)));
  updateTag(tags.teams(s.ownerId));
}

// ---------- matches ----------

export async function createMatch(input: { homeTeamId: string; awayTeamId: string; rules: string; venue?: string }): Promise<ActionResult<{ id: string }>> {
  const s = await editorScope();
  if (!s) return VIEW_ONLY;
  if (!isUuid(input.homeTeamId) || !isUuid(input.awayTeamId) || input.homeTeamId === input.awayTeamId)
    return { ok: false, error: "Pick two different teams." };
  const ids = [input.homeTeamId, input.awayTeamId];
  const [teams, players] = await Promise.all([
    db.select().from(team).where(and(eq(team.userId, s.ownerId), inArray(team.id, ids))),
    db.select().from(player).where(and(eq(player.userId, s.ownerId), inArray(player.teamId, ids))).orderBy(asc(player.jersey)),
  ]);
  if (teams.length !== 2) return { ok: false, error: "Pick two of your teams." };
  const snap = (id: string) => ({
    name: teams.find((x) => x.id === id)!.name,
    roster: players.filter((p) => p.teamId === id && p.active).map((p) => ({ jersey: p.jersey, name: p.name, position: p.position })),
  });
  const home = snap(input.homeTeamId);
  const away = snap(input.awayTeamId);
  if (home.roster.length < 6 || away.roster.length < 6) return { ok: false, error: "Each team needs at least 6 players on its roster." };
  const setup: MatchSetup = { home, away, rules: RULES[input.rules] ?? RULES.FIVB };
  const [{ id }] = await db
    .insert(match)
    .values({ userId: s.ownerId, homeTeamId: input.homeTeamId, awayTeamId: input.awayTeamId, setup, venue: clean(input.venue) || null })
    .returning({ id: match.id });
  updateTag(tags.matches(s.ownerId));
  return { ok: true, data: { id } };
}

export async function deleteMatch(id: string): Promise<ActionResult> {
  const s = await editorScope();
  if (!s) return VIEW_ONLY;
  if (!isUuid(id)) return { ok: false, error: "Match not found." };
  const gone = await db.delete(match).where(and(eq(match.id, id), eq(match.userId, s.ownerId))).returning({ id: match.id });
  if (!gone.length) return { ok: false, error: "Match not found." };
  updateTag(tags.matches(s.ownerId));
  return { ok: true, data: undefined };
}

type Summary = { setsWon: { home: number; away: number }; sets: [number, number][] };

/** Events the phone does not have yet, from position `fromSeq` on. */
export async function loadEvents(matchId: string, fromSeq: number): Promise<ActionResult<MatchEvent[]>> {
  const s = await requireScope();
  if (!isUuid(matchId) || !Number.isInteger(fromSeq) || fromSeq < 0) return { ok: false, error: "Bad request." };
  return { ok: true, data: await readEvents(s.ownerId, matchId, fromSeq) };
}

/**
 * Save events recorded on the phone, in a single database statement. Safe to retry: ids are generated on the
 * phone and duplicates are ignored. `fromSeq` is the position of events[0] in the match log.
 *
 * A copy of the match that has fallen behind (another tab, another phone, a page left open) is refused with code
 * "stale": saving it would put its entries where newer ones already are, and the match would replay out of order.
 */
export async function appendEvents(matchId: string, fromSeq: number, events: MatchEvent[], summary: Summary, finished: boolean): Promise<ActionResult<{ saved: number }>> {
  const s = await editorScope();
  if (!s) return VIEW_ONLY;
  if (!isUuid(matchId) || !Number.isInteger(fromSeq) || fromSeq < 0 || !Array.isArray(events) || events.length > 500) return { ok: false, error: "Bad request." };
  const rows = events
    .filter((e) => isUuid(e?.id) && typeof e.type === "string" && !Number.isNaN(Date.parse(e.t)))
    .map((e, i) => ({ id: e.id, seq: fromSeq + i, type: e.type, payload: e, t: e.t }));
  const okSummary = summary && Array.isArray(summary.sets) && typeof summary.setsWon?.home === "number" && typeof summary.setsWon?.away === "number";
  const summaryJson = okSummary ? JSON.stringify({ setsWon: summary.setsWon, sets: summary.sets }) : null;
  const status = finished ? "finished" : "live";

  // The update proves the match belongs to this user; events are only inserted if it did.
  // `old` sees the row as it was, so we know whether the score shown in match lists changed.
  const r = await db.execute<{ owned: number; inserted: number; changed: boolean; stale: boolean }>(sql`
    with old as (
      select summary, status from ${match} where id = ${matchId}::uuid and user_id = ${s.ownerId}
    ), batch as (
      select * from jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) as r(id uuid, seq int, type text, payload jsonb, t timestamptz)
    ), stale as (
      select (
        -- the server already holds a different entry where this batch would go
        exists (select 1 from match_event e join batch b on e.seq = b.seq where e.match_id = ${matchId}::uuid and e.id <> b.id)
        -- or entries beyond this batch: this copy is behind
        or exists (select 1 from match_event e where e.match_id = ${matchId}::uuid and e.seq >= ${fromSeq + rows.length})
        -- or entries before it are missing, so the batch would leave a gap
        or (${fromSeq} > 0 and not exists (select 1 from match_event e where e.match_id = ${matchId}::uuid and e.seq = ${fromSeq - 1}))
      ) as v
    ), upd as (
      update ${match} set updated_at = now(), status = ${status}, summary = coalesce(${summaryJson}::jsonb, summary)
      where id = ${matchId}::uuid and user_id = ${s.ownerId} and not (select v from stale)
      returning id
    ), ins as (
      insert into match_event (id, match_id, user_id, seq, type, payload, t)
      select b.id, ${matchId}::uuid, ${s.ownerId}, b.seq, b.type, b.payload, b.t
      from batch b
      where exists (select 1 from upd)
      on conflict (id) do nothing
      returning 1
    )
    select
      (select count(*) from old)::int as owned,
      (select v from stale) as stale,
      (select count(*) from ins)::int as inserted,
      coalesce((select o.status is distinct from ${status} or (${summaryJson}::jsonb is not null and o.summary is distinct from ${summaryJson}::jsonb) from old o), false) as changed`);
  const res = r.rows[0];
  if (!res?.owned) return { ok: false, error: "Match not found." };
  if (res.stale) return { ok: false, error: "This match has newer entries from another screen.", code: "stale" };
  // only when a set or the match ended: the score in the match list changed
  if (res.changed) updateTag(tags.matches(s.ownerId));
  return { ok: true, data: { saved: res.inserted } };
}
