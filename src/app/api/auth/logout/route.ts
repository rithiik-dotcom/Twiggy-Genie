import { NextResponse } from "next/server";
import { endSession } from "@/server/auth";
import { route } from "@/server/http";

export const POST = route((request) =>
  endSession(request, NextResponse.json({ ok: true })),
);
