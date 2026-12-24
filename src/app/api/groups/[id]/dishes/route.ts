import { NextResponse } from "next/server";
import { groupDishInput, groupVisitor, setGroupDish } from "@/server/groups";
import { readJson, route } from "@/server/http";

export const PUT = route(async (request, ctx: RouteContext<"/api/groups/[id]/dishes">) => {
  const { id } = await ctx.params;
  const input = groupDishInput.parse(await readJson(request));
  return NextResponse.json(await setGroupDish(id, await groupVisitor(request), input));
});
