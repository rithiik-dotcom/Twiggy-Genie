import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { route } from "@/server/http";
import { cancelOrder } from "@/server/orders";

export const POST = route(
  async (request, ctx: RouteContext<"/api/orders/[id]/cancel">) => {
    const user = await requireUser(request);
    const { id } = await ctx.params;
    return NextResponse.json(await cancelOrder(user.id, id));
  },
);
