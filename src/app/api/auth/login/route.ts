import { NextResponse } from "next/server";
import { checkLogin, loginInput } from "@/server/accounts";
import { startSession } from "@/server/auth";
import { readJson, route } from "@/server/http";

export const POST = route(async (request) => {
  const user = await checkLogin(loginInput.parse(await readJson(request)));
  return startSession(NextResponse.json({ user }), user.id);
});
