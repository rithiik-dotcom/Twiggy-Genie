import { NextResponse } from "next/server";
import { profileInput } from "@/domain/profile";
import { saveProfile } from "@/server/addresses";
import { requireUser } from "@/server/auth";
import { readJson, route } from "@/server/http";
import { getProfile } from "@/server/profiles";

export const GET = route(async (request) => {
  const user = await requireUser(request);
  return NextResponse.json({ user, profile: await getProfile(user.id) });
});

export const PUT = route(async (request) => {
  const user = await requireUser(request);
  const input = profileInput.parse(await readJson(request));
  return NextResponse.json({ profile: await saveProfile(user.id, input) });
});
