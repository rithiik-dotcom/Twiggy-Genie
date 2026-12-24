import { NextResponse } from "next/server";
import { labelInput } from "@/domain/profile";
import { pickAddress } from "@/server/addresses";
import { requireSession } from "@/server/auth";
import { route } from "@/server/http";

/** Sends the next orders to this address. */
export const POST = route(
  async (request, ctx: RouteContext<"/api/addresses/[label]/use">) => {
    const user = await requireSession(request);
    const label = labelInput.parse((await ctx.params).label);
    return NextResponse.json({ addresses: await pickAddress(user.id, label) });
  },
);
