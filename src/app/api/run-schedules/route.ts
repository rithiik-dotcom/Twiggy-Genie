import { NextResponse } from "next/server";
import { route } from "@/server/http";
import { runDueSchedules } from "@/server/schedules";

export const maxDuration = 60;

/**
 * Vercel's timer calls this every 15 minutes, and there it has no public
 * address (see vercel.json). It only does what is due, so nobody could gain
 * anything by calling it.
 */
export const POST = route(async () => NextResponse.json(await runDueSchedules()));
