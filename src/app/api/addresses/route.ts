import { NextResponse } from "next/server";
import { listAddresses } from "@/server/addresses";
import { requireSession } from "@/server/auth";
import { route } from "@/server/http";

export const GET = route(async (request) => {
  const user = await requireSession(request);
  return NextResponse.json({ addresses: await listAddresses(user.id) });
});
