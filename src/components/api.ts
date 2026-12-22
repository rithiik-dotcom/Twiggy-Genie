/** Calls our JSON API. Returns an error message to show, or null on success. */
export async function send(
  method: "POST" | "PUT",
  url: string,
  body: unknown = {},
): Promise<string | null> {
  try {
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.ok) return null;
    const data = await response.json();
    return data.error?.message ?? "Something went wrong";
  } catch {
    return "Could not reach Twiggy. Check your connection and try again";
  }
}
