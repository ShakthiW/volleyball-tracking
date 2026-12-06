/** A file name safe for Content-Disposition: letters, digits and dashes only. */
export const fileSlug = (s: string) => s.normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").toLowerCase().slice(0, 60) || "export";

export function csvResponse(body: string, name: string) {
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}.csv"`,
      // personal data: never stored by shared caches
      "Cache-Control": "private, no-store",
    },
  });
}
