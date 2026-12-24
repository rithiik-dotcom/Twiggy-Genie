import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { readJson, route } from "@/server/http";
import { approveSchedule, approveScheduleInput, listSchedules } from "@/server/schedules";

export const GET = route(async (request) => {
  const user = await requireUser(request);
  return NextResponse.json(await listSchedules(user.id));
});

export const POST = route(async (request) => {
  const user = await requireUser(request);
  const input = approveScheduleInput.parse(await readJson(request));
  return NextResponse.json(await approveSchedule(user.id, input), { status: 201 });
});
