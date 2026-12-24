import { NextResponse } from "next/server";
import { describeModelError } from "@/genie/model-errors";
import { transcribe } from "@/genie/transcribe";
import { requireUser } from "@/server/auth";
import { countGenieMessage } from "@/server/limits";
import { HttpError, route } from "@/server/http";

export const maxDuration = 30;

/** 30 seconds of the 16 kHz mono sound that the chat page sends. */
const MAX_BYTES = 1_000_000;

const isWav = (bytes: Uint8Array) =>
  new TextDecoder("latin1").decode(bytes.subarray(0, 4)) === "RIFF";

/** For browsers that cannot turn speech into text themselves. */
export const POST = route(async (request) => {
  const user = await requireUser(request);
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    throw new HttpError(503, "no_model", "Genie is not connected to a model yet");
  }
  if (Number(request.headers.get("content-length")) > MAX_BYTES) {
    throw new HttpError(413, "too_long", "Keep it under 30 seconds");
  }
  const wav = new Uint8Array(await request.arrayBuffer());
  if (wav.length > MAX_BYTES) {
    throw new HttpError(413, "too_long", "Keep it under 30 seconds");
  }
  if (!isWav(wav)) {
    throw new HttpError(400, "invalid_audio", "Send a WAV recording");
  }
  await countGenieMessage(user);
  try {
    return NextResponse.json({ text: await transcribe(wav) });
  } catch (error) {
    throw new HttpError(502, "model_failed", describeModelError(error));
  }
});
