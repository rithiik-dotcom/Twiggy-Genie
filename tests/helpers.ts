import { NextRequest } from "next/server";
import { POST as createToken } from "@/app/api/eval/token/route";
import { GET as getProfile } from "@/app/api/profile/route";

type Options = { body?: unknown; token?: string; cookie?: string };

export function request(method: string, { body, token, cookie }: Options = {}) {
  const headers = new Headers();
  if (token) headers.set("authorization", `Bearer ${token}`);
  if (cookie) headers.set("cookie", cookie);
  return new NextRequest("http://localhost/api", {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** The "name=value" part of the response's session cookie. */
export const sessionCookie = (response: Response) =>
  (response.headers.get("set-cookie") ?? "").split(";")[0];

/** A new user made through the real token endpoint. */
export async function newUser(profile: object = {}) {
  const response = await createToken(
    request("POST", {
      body: { diet: "nonveg", allergens: [], city: "Bengaluru", ...profile },
    }),
  );
  const { token } = await response.json();
  const { user } = await (await getProfile(request("GET", { token }))).json();
  return { token: token as string, id: user.id as string };
}
