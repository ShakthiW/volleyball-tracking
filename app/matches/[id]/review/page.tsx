import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MatchReview } from "@/components/review/MatchReview";
import { matchColors } from "@/lib/match-colors";
import { getMatchExport } from "@/lib/data";

export const metadata = { title: "Step through" };

export default function ReviewPage({ params, searchParams }: PageProps<"/matches/[id]/review">) {
  return (
    <Suspense fallback={<div className="fixed inset-0 grid place-items-center bg-fzd font-display text-2xl font-bold text-white">Loading rallies…</div>}>
      <Review params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Review({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id }, q] = await Promise.all([params, searchParams]);
  const m = await getMatchExport(id);
  if (!m) notFound();
  const n = (v: unknown) => (typeof v === "string" && /^\d{1,3}$/.test(v) ? Number(v) : null);
  const set = n(q.set);
  const rally = n(q.rally);
  const { home, away } = matchColors(m.homeColor, m.awayColor);
  return <MatchReview matchId={m.id} setup={m.setup} events={m.events} colors={{ home, away }} start={set && rally ? { set, rally } : null} />;
}
