import { isActive } from "@/domain/order-status";
import { listOrdersForPage } from "./orders";

const CHECK_MS = 2000;
/** Shorter than the route's `maxDuration`. The browser then connects again. */
const LIFETIME_MS = 100_000;

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted) return resolve();
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", done);
  });

/**
 * The user's orders, now and again after every change. It looks in the database
 * each time, so a cancel from another assistant shows up too. It ends when no
 * order is on its way.
 */
export async function* watchOrders(userId: string, signal: AbortSignal) {
  const endsAt = Date.now() + LIFETIME_MS;
  let sent = "";
  while (!signal.aborted && Date.now() < endsAt) {
    const orders = await listOrdersForPage(userId);
    const current = JSON.stringify(orders);
    if (current !== sent) yield orders;
    sent = current;
    if (!orders.some(isActive)) return;
    await pause(CHECK_MS, signal);
  }
}
