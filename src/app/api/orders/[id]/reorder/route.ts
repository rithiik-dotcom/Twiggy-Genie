import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { reorder } from "@/server/history";
import { route } from "@/server/http";

export const POST = route(
  async (request, ctx: RouteContext<"/api/orders/[id]/reorder">) => {
    const user = await requireUser(request);
    const { id } = await ctx.params;
    return NextResponse.json(await reorder(user.id, id));
  },
);
