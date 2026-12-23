import { NextRequest } from "next/server";
import { afterEach, expect, test, vi } from "vitest";
import { POST } from "@/app/api/transcribe/route";
import { toWav } from "@/components/recorder";
import { transcribe } from "@/genie/transcribe";
import { newUser } from "./helpers";
import { scriptedModel } from "./scripted-model";

afterEach(() => vi.unstubAllEnvs());

const post = (body: BodyInit, token?: string) => {
  vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "test");
  return POST(
    new NextRequest("http://localhost/api/transcribe", {
      method: "POST",
      headers: token ? { authorization: `Bearer ${token}` } : {},
      body,
    }),
  );
};

test("a recording is sent to the model as WAV and comes back as text", async () => {
  const model = scriptedModel([{ text: " मुझे डोसा चाहिए " }, { text: "[silence]" }]);
  const wav = new Uint8Array(await toWav(new Float32Array(160)).arrayBuffer());
  expect(wav).toHaveLength(44 + 320);
  expect(await transcribe(wav, model)).toBe("मुझे डोसा चाहिए");
  expect(await transcribe(wav, model)).toBe("");
  expect(model.doGenerateCalls[0].prompt[1].content[0]).toMatchObject({
    type: "file",
    mediaType: "audio/wav",
  });
});

test("only logged-in users can send recordings, and only short WAV files", async () => {
  const { token } = await newUser();
  expect((await post("RIFF")).status).toBe(401);
  expect((await post("not sound", token)).status).toBe(400);
  expect((await post(new Uint8Array(1_000_001), token)).status).toBe(413);
});
