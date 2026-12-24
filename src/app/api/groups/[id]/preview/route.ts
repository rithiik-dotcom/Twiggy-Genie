import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { previewGroup } from "@/server/groups";
import { readJson, route } from "@/server/http";
import { payInput } from "@/server/wallet";

export const POST = route(async (request, ctx: RouteContext<"/api/groups/[id]/preview">) => {
  const user = await requireUser(request);
  const { id } = await ctx.params;
  const pay = payInput.parse(request.body ? await readJson(request) : {});
  return NextResponse.json(await previewGroup(id, user.id, pay));
});
