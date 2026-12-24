import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth";
import { removeMember } from "@/server/groups";
import { route } from "@/server/http";

export const DELETE = route(
  async (request, ctx: RouteContext<"/api/groups/[id]/members/[memberId]">) => {
    const user = await requireUser(request);
    const { id, memberId } = await ctx.params;
    return NextResponse.json(await removeMember(id, user.id, z.uuid().parse(memberId)));
  },
);
