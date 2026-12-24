import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { readJson, route } from "@/server/http";
import { previewSchedule, previewScheduleInput } from "@/server/schedules";

export const POST = route(async (request) => {
  const user = await requireUser(request);
  const input = previewScheduleInput.parse(await readJson(request));
  return NextResponse.json(await previewSchedule(user.id, input));
});
