import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { requireUser } from "@/server/auth";
import {
  addToCart,
  addToCartInput,
  clearCart,
  setQuantity,
  setQuantityInput,
  viewCart,
} from "@/server/carts";
import { readJson, route } from "@/server/http";

export const GET = route(async (request) => {
  const user = await requireUser(request);
  return NextResponse.json(await viewCart(user.id));
});

export const POST = route(async (request) => {
  const user = await requireUser(request);
  const input = addToCartInput.parse(await readJson(request));
  return NextResponse.json(await addToCart(user.id, input));
});

export const PATCH = route(async (request) => {
  const user = await requireUser(request);
  const input = setQuantityInput.parse(await readJson(request));
  return NextResponse.json(await setQuantity(user.id, input));
});

export const DELETE = route(async (request) => {
  const user = await requireUser(request);
  await clearCart(getDb(), user.id);
  return NextResponse.json(await viewCart(user.id));
});
