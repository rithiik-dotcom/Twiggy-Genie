import { NextResponse } from "next/server";
import { startSession } from "@/server/auth";
import { route } from "@/server/http";
import { limitByAddress } from "@/server/limits";
import { createDemoUser } from "@/server/profiles";

/** Every visitor gets their own user, so nobody shares a cart. */
export const POST = route(async (request) => {
  await limitByAddress(request, "demo");
  const userId = await createDemoUser();
  return startSession(NextResponse.json({ ok: true }, { status: 201 }), userId);
});
