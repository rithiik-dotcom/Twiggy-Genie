import { NextResponse } from "next/server";
import { checkLogin, loginInput } from "@/server/accounts";
import { startSession } from "@/server/auth";
import { readJson, route } from "@/server/http";
import { limitByAddress } from "@/server/limits";

export const POST = route(async (request) => {
  await limitByAddress(request, "login");
  const user = await checkLogin(loginInput.parse(await readJson(request)));
  return startSession(NextResponse.json({ user }), user.id);
});
