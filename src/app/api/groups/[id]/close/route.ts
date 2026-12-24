import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { closeGroup } from "@/server/groups";
import { route } from "@/server/http";

export const POST = route(async (request, ctx: RouteContext<"/api/groups/[id]/close">) => {
  const user = await requireUser(request);
  const { id } = await ctx.params;
  return NextResponse.json(await closeGroup(id, user.id));
});
