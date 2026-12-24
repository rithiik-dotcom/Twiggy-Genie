import { NextResponse } from "next/server";
import { deleteAccount, deleteAccountInput, nameInput, renameUser } from "@/server/accounts";
import { requireSession, SESSION_COOKIE } from "@/server/auth";
import { readJson, route } from "@/server/http";

export const PATCH = route(async (request) => {
  const user = await requireSession(request);
  const input = nameInput.parse(await readJson(request));
  return NextResponse.json(await renameUser(user.id, input));
});

export const DELETE = route(async (request) => {
  const user = await requireSession(request);
  await deleteAccount(user, deleteAccountInput.parse(await readJson(request)));
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(SESSION_COOKIE);
  return response;
});
