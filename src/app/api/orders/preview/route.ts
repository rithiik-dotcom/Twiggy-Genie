import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { route } from "@/server/http";
import { previewOrder } from "@/server/orders";

export const POST = route(async (request) => {
  const user = await requireUser(request);
  return NextResponse.json(await previewOrder(user.id));
});
