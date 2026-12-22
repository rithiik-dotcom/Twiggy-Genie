import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { readJson, route } from "@/server/http";
import { listOrders, placeOrder, placeOrderInput } from "@/server/orders";

export const GET = route(async (request) => {
  const user = await requireUser(request);
  return NextResponse.json({ orders: await listOrders(user.id) });
});

export const POST = route(async (request) => {
  const user = await requireUser(request);
  const input = placeOrderInput.parse(await readJson(request));
  return NextResponse.json(await placeOrder(user.id, input), { status: 201 });
});
