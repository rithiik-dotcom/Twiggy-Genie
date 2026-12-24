import { NextResponse } from "next/server";
import { groupVisitor, markPaid } from "@/server/groups";
import { route } from "@/server/http";

export const POST = route(async (request, ctx: RouteContext<"/api/groups/[id]/paid">) => {
  const { id } = await ctx.params;
  return NextResponse.json(await markPaid(id, await groupVisitor(request)));
});
