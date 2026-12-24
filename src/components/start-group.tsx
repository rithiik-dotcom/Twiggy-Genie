"use client";

import { Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { call } from "./api";

/** Opens a group order for this restaurant, with a link to share. */
export function StartGroup({ restaurantId }: { restaurantId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    const { data, error } = await call<{ group_id: string }>("POST", "/api/groups", {
      restaurant_id: restaurantId,
    });
    if (data) return router.push(`/group/${data.group_id}`);
    setBusy(false);
    setProblem(error.message);
  }

  return (
    <div className="mt-4">
      <button type="button" className="button-secondary" disabled={busy} onClick={() => void start()}>
        <Users className="size-4" aria-hidden="true" /> Order with friends
      </button>
      {problem && <p role="alert" className="mt-2 text-chilli">{problem}.</p>}
    </div>
  );
}
