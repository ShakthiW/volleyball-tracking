import { getMatchExport } from "@/lib/data";
import { csvResponse, fileSlug } from "@/lib/download";
import { replay } from "@/lib/engine/engine";
import { matchTouchesCsv } from "@/lib/engine/export";

/** Every touch of a match as CSV. */
export async function GET(_req: Request, ctx: RouteContext<"/export/match/[id]">) {
  const { id } = await ctx.params;
  const m = await getMatchExport(id);
  if (!m) return new Response("Not found", { status: 404 });
  const day = m.playedAt.toISOString().slice(0, 10);
  return csvResponse(matchTouchesCsv(m.setup, replay(m.setup, m.events)), `${day}-${fileSlug(m.setup.home.name)}-vs-${fileSlug(m.setup.away.name)}`);
}
