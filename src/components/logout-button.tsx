"use client";

import { useRouter } from "next/navigation";
import { send } from "./api";

export function LogoutButton() {
  const router = useRouter();

  async function logOut() {
    if (await send("POST", "/api/auth/logout")) return;
    router.push("/");
    router.refresh();
  }

  return (
    <button type="button" className="text-sm underline" onClick={logOut}>
      Log out
    </button>
  );
}
