import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { readJson, route } from "@/server/http";
import { checkoutInput, listOrders, listOrdersForPage, placeOrder } from "@/server/orders";
import { runDueSchedules } from "@/server/schedules";

export const GET = route(async (request) => {
  const user = await requireUser(request);
  // The page also shows the demo payment and the user's own rating.
  const forPage = request.nextUrl.searchParams.get("include") === "extras";
  // With the app open, a planned order need not wait for the timer.
  if (forPage) await runDueSchedules(user.id);
  const orders = await (forPage ? listOrdersForPage : listOrders)(user.id);
  return NextResponse.json({ orders });
});

export const POST = route(async (request) => {
  const user = await requireUser(request);
  const input = checkoutInput.parse(await readJson(request));
  return NextResponse.json(await placeOrder(user.id, input), { status: 201 });
});
