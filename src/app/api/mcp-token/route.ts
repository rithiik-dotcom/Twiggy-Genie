import { NextResponse } from "next/server";
import { replaceMcpToken, requireUser } from "@/server/auth";
import { route } from "@/server/http";

export const POST = route(async (request) => {
  const user = await requireUser(request);
  const { token, expiresAt } = await replaceMcpToken(user.id);
  return NextResponse.json({ token, expires_at: expiresAt.toISOString() });
});
