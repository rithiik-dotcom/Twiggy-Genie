import { NextResponse } from "next/server";
import { evalProfileInput } from "@/domain/profile";
import { readJson, route } from "@/server/http";
import { limitByAddress } from "@/server/limits";
import { createEvalUser } from "@/server/profiles";

/** Public by contract: the contest's tests call this before connecting to MCP. */
export const POST = route(async (request) => {
  await limitByAddress(request, "eval_token");
  const input = evalProfileInput.parse(await readJson(request));
  const { token, expiresAt } = await createEvalUser(input.profile);
  return NextResponse.json({
    token,
    expires_at: expiresAt.toISOString(),
    ...(input.unknownAllergens.length > 0 && {
      warnings: [
        `Our dishes have no data for these allergens: ${input.unknownAllergens.join(", ")}`,
      ],
    }),
  });
});
