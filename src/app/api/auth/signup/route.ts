import { NextResponse } from "next/server";
import { createAccount, signupInput } from "@/server/accounts";
import { startSession } from "@/server/auth";
import { readJson, route } from "@/server/http";

export const POST = route(async (request) => {
  const user = await createAccount(signupInput.parse(await readJson(request)));
  return startSession(NextResponse.json({ user }, { status: 201 }), user.id);
});
