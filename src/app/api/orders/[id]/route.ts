import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { route } from "@/server/http";
import { trackOrder } from "@/server/orders";

export const GET = route(
  async (request, ctx: RouteContext<"/api/orders/[id]">) => {
    const user = await requireUser(request);
    const { id } = await ctx.params;
    return NextResponse.json(await trackOrder(user.id, id));
  },
);
