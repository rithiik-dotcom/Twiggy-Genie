import { NextResponse } from "next/server";
import { endAllAccess, requireSession, startSession } from "@/server/auth";
import { route } from "@/server/http";

/** Every other browser and every assistant. This browser gets a new session. */
export const POST = route(async (request) => {
  const user = await requireSession(request);
  await endAllAccess(user.id);
  return startSession(NextResponse.json({ ok: true }), user.id);
});
