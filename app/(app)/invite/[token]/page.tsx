import Link from "next/link";
import { Suspense } from "react";
import { AcceptInvite } from "@/components/staff/AcceptInvite";
import { Card, PageTitle, Skeleton } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getInvite } from "@/lib/data";

export const metadata = { title: "Invite" };

export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <>
      <PageTitle>Join a club</PageTitle>
      <Suspense fallback={<Skeleton rows={2} />}>
        <Invite params={params} />
      </Suspense>
    </>
  );
}

async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [u, inv] = await Promise.all([requireUser(), getInvite(token)]);
  const dead = !inv || !!inv.usedBy || inv.expiresAt < new Date();
  if (dead)
    return (
      <Card>
        <p className="font-display text-2xl font-bold">This link no longer works</p>
        <p className="mt-1 text-muted">Invite links work once and expire after 7 days. Ask the coach for a new one.</p>
        <Link href="/" className="mt-4 inline-flex min-h-11 items-center font-semibold text-fz">Go to my matches</Link>
      </Card>
    );
  if (inv.ownerId === u.id)
    return (
      <Card>
        <p className="font-display text-2xl font-bold">This is your own invite</p>
        <p className="mt-1 text-muted">Send the link to the coach you want to add. It stays valid until they use it.</p>
      </Card>
    );
  return (
    <Card>
      <p className="font-display text-2xl font-bold">{inv.ownerName} invited you</p>
      <p className="mt-1 text-muted">
        {inv.role === "editor"
          ? "You will see their teams and matches, and can scout matches and edit rosters."
          : "You will see their teams, matches and scouting reports. You cannot change anything."}
      </p>
      <p className="mt-1 text-sm text-muted">Signed in as {u.email}. Your own teams stay yours; switch between clubs on the Account page.</p>
      <AcceptInvite token={token} />
    </Card>
  );
}
