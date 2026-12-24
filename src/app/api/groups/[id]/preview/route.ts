import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { previewGroup } from "@/server/groups";
import { route } from "@/server/http";

export const POST = route(async (request, ctx: RouteContext<"/api/groups/[id]/preview">) => {
  const user = await requireUser(request);
  const { id } = await ctx.params;
  return NextResponse.json(await previewGroup(id, user.id));
});
