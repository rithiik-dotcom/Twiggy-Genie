import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { readJson, route } from "@/server/http";
import { changeSchedule, changeScheduleInput } from "@/server/schedules";

export const PATCH = route(
  async (request, ctx: RouteContext<"/api/schedules/[id]">) => {
    const user = await requireUser(request);
    const { id } = await ctx.params;
    const input = changeScheduleInput.parse(await readJson(request));
    return NextResponse.json(await changeSchedule(user.id, id, input));
  },
);
