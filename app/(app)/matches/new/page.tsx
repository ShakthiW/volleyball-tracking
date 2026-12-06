import Link from "next/link";
import { Suspense } from "react";
import { NewMatchForm } from "@/components/NewMatchForm";
import { PageTitle, Skeleton } from "@/components/ui";
import { listTeams } from "@/lib/data";

export const metadata = { title: "New match" };

export default function NewMatchPage() {
  return (
    <>
      <Link href="/" className="mb-2 inline-flex min-h-11 items-center font-semibold text-fz">‹ Matches</Link>
      <PageTitle>New match</PageTitle>
      <Suspense fallback={<Skeleton />}>
        <Form />
      </Suspense>
    </>
  );
}

async function Form() {
  const teams = await listTeams();
  return <NewMatchForm teams={teams.map((t) => ({ id: t.id, name: t.name, color: t.color, isOwn: t.isOwn, count: t.players.length }))} />;
}
