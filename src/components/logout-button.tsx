"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { call } from "./api";
import { useConversation } from "./conversation";

export function LogoutButton({ label }: { label: string }) {
  const router = useRouter();
  const { clear } = useConversation();
  const [failed, setFailed] = useState(false);

  async function logOut() {
    const { error } = await call("POST", "/api/auth/logout", {});
    setFailed(Boolean(error));
    if (error) return;
    clear();
    router.push("/");
    router.refresh();
  }

  return (
    <button type="button" className="button-secondary" onClick={logOut}>
      <LogOut className="size-4" aria-hidden="true" />
      {failed ? "That did not work. Try again" : label}
    </button>
  );
}
