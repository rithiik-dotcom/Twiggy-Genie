import { NextResponse } from "next/server";
import { requireSession, requireUser } from "@/server/auth";
import { readJson, route } from "@/server/http";
import { topUp, topUpInput, viewWallet } from "@/server/wallet";

export const GET = route(async (request) => {
  const user = await requireUser(request);
  return NextResponse.json(await viewWallet(user.id));
});

/** Adding money is for the person in the browser, never for an assistant. */
export const POST = route(async (request) => {
  const user = await requireSession(request);
  const input = topUpInput.parse(await readJson(request));
  return NextResponse.json(await topUp(user.id, input), { status: 201 });
});
