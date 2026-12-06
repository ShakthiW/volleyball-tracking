import { Suspense } from "react";
import { SignOutButton } from "@/components/SignOutButton";
import { ClubSwitcher, StaffPanel } from "@/components/staff/StaffPanel";
import { Card, PageTitle, Skeleton } from "@/components/ui";
import { getStaffOverview } from "@/lib/data";

export const metadata = { title: "Account" };

export default function AccountPage() {
  return (
    <>
      <PageTitle>Account</PageTitle>
      <Suspense fallback={<Skeleton rows={3} />}>
        <Me />
      </Suspense>
    </>
  );
}

async function Me() {
  const { scope, members, invites, clubs } = await getStaffOverview();
  const u = scope.user;
  return (
    <>
      <Card>
        <p className="font-display text-2xl font-bold">{u.name}</p>
        <p className="text-muted">{u.email}</p>
        <SignOutButton />
      </Card>
      <ClubSwitcher me={{ id: u.id, name: u.name }} viewing={scope.ownerId} clubs={clubs} />
      <StaffPanel ownerId={u.id} members={members} invites={invites} />
    </>
  );
}
