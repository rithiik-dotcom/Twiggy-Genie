import { NextResponse } from "next/server";
import { groupVisitor, joinGroup, joinGroupInput, rememberFriend } from "@/server/groups";
import { readJson, route } from "@/server/http";
import { limitByAddress } from "@/server/limits";

export const POST = route(async (request, ctx: RouteContext<"/api/groups/[id]/join">) => {
  await limitByAddress(request, "group_join");
  const { id } = await ctx.params;
  const input = joinGroupInput.parse(await readJson(request));
  const { group, newSecret } = await joinGroup(id, await groupVisitor(request), input);
  return rememberFriend(NextResponse.json(group, { status: 201 }), newSecret);
});
