import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { startGroup, startGroupInput } from "@/server/groups";
import { readJson, route } from "@/server/http";

export const POST = route(async (request) => {
  const user = await requireUser(request);
  const input = startGroupInput.parse(await readJson(request));
  return NextResponse.json(await startGroup(user.id, input), { status: 201 });
});
