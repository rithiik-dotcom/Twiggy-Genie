import { NextResponse } from "next/server";
import { addressInput, labelInput } from "@/domain/profile";
import { deleteAddress, saveAddress } from "@/server/addresses";
import { requireSession } from "@/server/auth";
import { readJson, route } from "@/server/http";

type Context = RouteContext<"/api/addresses/[label]">;

export const PUT = route(async (request, ctx: Context) => {
  const user = await requireSession(request);
  const label = labelInput.parse((await ctx.params).label);
  const place = addressInput.parse(await readJson(request));
  return NextResponse.json({ addresses: await saveAddress(user.id, label, place) });
});

export const DELETE = route(async (request, ctx: Context) => {
  const user = await requireSession(request);
  const label = labelInput.parse((await ctx.params).label);
  return NextResponse.json({ addresses: await deleteAddress(user.id, label) });
});
