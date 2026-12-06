"use client";

import { useRouter } from "next/navigation";
import { clearOfflinePages } from "@/components/ServiceWorker";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui";

export function SignOutButton() {
  const router = useRouter();
  return (
    <Button
      variant="ghost"
      className="mt-4 w-full"
      onClick={async () => {
        await authClient.signOut();
        await clearOfflinePages();
        router.replace("/sign-in");
        router.refresh();
      }}
    >
      Sign out
    </Button>
  );
}
