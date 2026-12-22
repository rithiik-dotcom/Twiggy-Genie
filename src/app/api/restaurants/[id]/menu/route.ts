import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { getMenu } from "@/server/catalogue";
import { route } from "@/server/http";

export const GET = route(
  async (request, ctx: RouteContext<"/api/restaurants/[id]/menu">) => {
    const user = await requireUser(request);
    const { id } = await ctx.params;
    return NextResponse.json(await getMenu(user.id, id));
  },
);
