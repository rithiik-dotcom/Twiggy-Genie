import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { readJson, route } from "@/server/http";
import { previewOrder, previewOrderInput } from "@/server/orders";

export const POST = route(async (request) => {
  const user = await requireUser(request);
  // The body is optional.
  const input = previewOrderInput.parse(
    request.body ? await readJson(request) : {},
  );
  return NextResponse.json(await previewOrder(user.id, input));
});
