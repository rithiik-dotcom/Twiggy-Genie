import type { Metadata } from "next";
import { OrderList } from "@/components/order-list";
import { simulatorSpeed } from "@/server/orders";
import { requirePageProfile } from "@/server/page-user";

export const metadata: Metadata = { title: "Orders" };

export default async function OrdersPage() {
  await requirePageProfile();
  return (
    <main className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
        <h1 className="text-4xl leading-tight">Your orders</h1>
        <OrderList speed={simulatorSpeed()} />
      </div>
    </main>
  );
}
