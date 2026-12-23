import { NextResponse } from "next/server";
import { startSession } from "@/server/auth";
import { countDemoStart } from "@/server/guests";
import { route } from "@/server/http";
import { createDemoUser } from "@/server/profiles";

/** Every visitor gets their own user, so nobody shares a cart. */
export const POST = route(async (request) => {
  await countDemoStart(request);
  const userId = await createDemoUser();
  return startSession(NextResponse.json({ ok: true }, { status: 201 }), userId);
});
