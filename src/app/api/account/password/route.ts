import { NextResponse } from "next/server";
import { changePassword, changePasswordInput } from "@/server/accounts";
import { requireSession, startSession } from "@/server/auth";
import { readJson, route } from "@/server/http";

/** Ends all access, then logs this browser in again. */
export const POST = route(async (request) => {
  const user = await requireSession(request);
  await changePassword(user, changePasswordInput.parse(await readJson(request)));
  return startSession(NextResponse.json({ ok: true }), user.id);
});
