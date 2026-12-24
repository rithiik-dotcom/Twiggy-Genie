import { CalendarClock, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { OrderList } from "@/components/order-list";
import { Page } from "@/components/motion/page";
import { Words } from "@/components/motion/text";
import { simulatorSpeed } from "@/server/orders";
import { requirePageProfile } from "@/server/page-user";
import { failedSchedules, runDueSchedules } from "@/server/schedules";

export const metadata: Metadata = { title: "Orders" };

export default async function OrdersPage() {
  const { user } = await requirePageProfile();
  await runDueSchedules(user.id);
  const failed = await failedSchedules(user.id);
  return (
    <Page>
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-4xl leading-tight"><Words text="Your orders" /></h1>
            <div className="flex flex-wrap gap-2">
              <Link href="/wallet" className="button-secondary">
                <Wallet className="size-4" aria-hidden="true" /> <span>Wallet<span className="max-sm:hidden"> and refunds</span></span>
              </Link>
              <Link href="/orders/schedules" className="button-secondary">
                <CalendarClock className="size-4" aria-hidden="true" /> My schedules
              </Link>
            </div>
          </div>
          {failed.map(({ schedule_id, restaurant, problem }) => (
            <p key={schedule_id} className="mt-5 rounded-xl bg-brand-soft px-4 pt-3 pb-2.5">
              <span className="font-semibold">
                Your planned order from {restaurant} was not placed.
              </span>{" "}
              {problem}.{" "}
              <Link href="/orders/schedules" className="font-semibold underline underline-offset-2">
                See the plan
              </Link>
            </p>
          ))}
          <OrderList speed={simulatorSpeed()} isGuest={user.email === null} />
        </div>
      </main>
    </Page>
  );
}
