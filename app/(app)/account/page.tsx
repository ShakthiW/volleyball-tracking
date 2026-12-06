import { Suspense } from "react";
import { SignOutButton } from "@/components/SignOutButton";
import { Card, PageTitle, Skeleton } from "@/components/ui";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "Account" };

export default function AccountPage() {
  return (
    <>
      <PageTitle>Account</PageTitle>
      <Suspense fallback={<Skeleton rows={1} />}>
        <Me />
      </Suspense>
    </>
  );
}

async function Me() {
  const u = await requireUser();
  return (
    <Card>
      <p className="font-display text-2xl font-bold">{u.name}</p>
      <p className="text-muted">{u.email}</p>
      <SignOutButton />
    </Card>
  );
}
