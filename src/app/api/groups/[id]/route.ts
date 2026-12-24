import { NextResponse } from "next/server";
import { groupVisitor, viewGroup } from "@/server/groups";
import { route } from "@/server/http";

export const GET = route(async (request, ctx: RouteContext<"/api/groups/[id]">) => {
  const { id } = await ctx.params;
  return NextResponse.json(await viewGroup(id, await groupVisitor(request)));
});
