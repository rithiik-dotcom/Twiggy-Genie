import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { readJson, route } from "@/server/http";
import { rateOrder, rateOrderInput } from "@/server/orders";

export const PUT = route(
  async (request, ctx: RouteContext<"/api/orders/[id]/rating">) => {
    const user = await requireUser(request);
    const { id } = await ctx.params;
    const input = rateOrderInput.parse(await readJson(request));
    return NextResponse.json(await rateOrder(user.id, id, input));
  },
);
