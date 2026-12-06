"use client";

import { useState, useTransition } from "react";
import { acceptInvite } from "@/app/staff-actions";
import { Button } from "@/components/ui";

export function AcceptInvite({ token }: { token: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <Button
        className="mt-4 w-full"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await acceptInvite(token);
            if (r && !r.ok) setError(r.error);
          })
        }
      >
        {pending ? "Joining…" : "Join club"}
      </Button>
      {error && <p className="mt-2 text-sm font-semibold text-opp">{error}</p>}
    </>
  );
}
