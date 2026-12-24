import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { placeGroup } from "@/server/groups";
import { readJson, route } from "@/server/http";
import { checkoutInput } from "@/server/orders";

export const POST = route(async (request, ctx: RouteContext<"/api/groups/[id]/order">) => {
  const user = await requireUser(request);
  const { id } = await ctx.params;
  const input = checkoutInput.parse(await readJson(request));
  return NextResponse.json(await placeGroup(id, user.id, input), { status: 201 });
});
