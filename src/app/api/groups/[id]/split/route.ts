import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { setSplit, splitInput } from "@/server/groups";
import { readJson, route } from "@/server/http";

export const PUT = route(async (request, ctx: RouteContext<"/api/groups/[id]/split">) => {
  const user = await requireUser(request);
  const { id } = await ctx.params;
  const input = splitInput.parse(await readJson(request));
  return NextResponse.json(await setSplit(id, user.id, input));
});
