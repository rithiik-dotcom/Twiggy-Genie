import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { route } from "@/server/http";
import { countOrderStream } from "@/server/limits";
import { watchOrders } from "@/server/order-updates";

export const maxDuration = 120;

/** Pushes order changes to the page as server-sent events. */
export const GET = route(async (request) => {
  const user = await requireUser(request);
  await countOrderStream(user.id);

  const closed = new AbortController();
  const signal = AbortSignal.any([request.signal, closed.signal]);
  const updates = watchOrders(user.id, signal);
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { value, done } = await updates.next();
        if (done || signal.aborted) return controller.close();
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ orders: value })}\n\n`));
      } catch (error) {
        // The status is already sent, so the browser learns it by reconnecting.
        console.error(error);
        controller.close();
      }
    },
    cancel: () => closed.abort(),
  });
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/event-stream",
      // Without no-transform, a proxy may hold updates back to compress them.
      "Cache-Control": "no-cache, no-transform",
    },
  });
});
