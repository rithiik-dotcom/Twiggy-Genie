import { NextRequest } from "next/server";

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
