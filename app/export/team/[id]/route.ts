import { getTeamExport } from "@/lib/data";
import { csvResponse, fileSlug } from "@/lib/download";
import { teamPlayersCsv } from "@/lib/engine/export";

/** Player totals for one team over every scouted match, as CSV. */
export async function GET(_req: Request, ctx: RouteContext<"/export/team/[id]">) {
  const { id } = await ctx.params;
  const r = await getTeamExport(id);
  if (!r) return new Response("Not found", { status: 404 });
  return csvResponse(teamPlayersCsv(r.report, r.players), `${fileSlug(r.team.name)}-players`);
}
