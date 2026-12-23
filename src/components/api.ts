type Failure = { code: string; message: string; confirmation_id?: string };
export type Reply<T> =
  | { data: T; error?: undefined }
  | { data?: undefined; error: Failure };

/** Calls our JSON API. Never throws, so callers always have a message to show. */
export async function call<T = unknown>(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  url: string,
  body?: unknown,
): Promise<Reply<T>> {
  try {
    const response = await fetch(url, {
      method,
      headers: body === undefined ? {} : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json();
    if (response.ok) return { data };
    return {
      error: data.error ?? { code: "failed", message: "Something went wrong" },
    };
  } catch {
    return {
      error: {
        code: "offline",
        message: "Could not reach Twiggy. Check your connection and try again",
      },
    };
  }
}
