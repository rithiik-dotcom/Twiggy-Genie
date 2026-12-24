import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  toUIMessageStream,
  validateUIMessages,
} from "ai";
import type { NextResponse } from "next/server";
import { z } from "zod";
import { createGenie } from "@/genie/agent";
import { describeModelError } from "@/genie/model-errors";
import { availableModels } from "@/genie/models";
import { requireUser } from "@/server/auth";
import { countGenieMessage } from "@/server/limits";
import { HttpError, readJson, route } from "@/server/http";
import { requireProfile } from "@/server/profiles";

/** Leaves time to try every backup model. */
export const maxDuration = 120;

/** Older messages are left out. The cart itself is saved on the server. */
const KEEP_MESSAGES = 40;
const MAX_TEXT = 2000;

const chatInput = z.object({
  messages: z.array(z.unknown()).min(1).max(1000),
});

export const POST = route(async (request) => {
  const user = await requireUser(request);
  await requireProfile(user.id);
  if (availableModels().length === 0) {
    throw new HttpError(503, "no_model", "Genie is not connected to a model yet");
  }

  const input = chatInput.parse(await readJson(request));
  const messages = await validateUIMessages({ messages: input.messages }).catch(
    () => {
      throw new HttpError(400, "invalid_messages", "Could not read this chat");
    },
  );
  const last = messages[messages.length - 1];
  const length = last.parts.reduce(
    (sum, part) => sum + (part.type === "text" ? part.text.length : 0),
    0,
  );
  if (last.role !== "user" || length === 0 || length > MAX_TEXT) {
    throw new HttpError(
      400,
      "invalid_messages",
      `Send a message of up to ${MAX_TEXT} characters`,
    );
  }

  await countGenieMessage(user);

  const recent = messages.slice(-KEEP_MESSAGES);
  // A conversation has to start with the user, not halfway through an answer.
  const start = recent.findIndex(({ role }) => role === "user");

  const genie = await createGenie(user.id);
  const result = await genie.stream({
    messages: await convertToModelMessages(recent.slice(start), {
      tools: genie.tools,
      ignoreIncompleteToolCalls: true,
    }),
    abortSignal: request.signal,
  });
  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      sendReasoning: false,
      onError: describeModelError,
    }),
  }) as NextResponse;
});
