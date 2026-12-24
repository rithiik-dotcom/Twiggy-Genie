import type { Metadata } from "next";
import { OrderList } from "@/components/order-list";
import { Page } from "@/components/motion/page";
import { Words } from "@/components/motion/text";
import { simulatorSpeed } from "@/server/orders";
import { requirePageProfile } from "@/server/page-user";

export const metadata: Metadata = { title: "Orders" };

export default async function OrdersPage() {
  const { user } = await requirePageProfile();
  return (
    <Page>
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
          <h1 className="text-4xl leading-tight"><Words text="Your orders" /></h1>
          <OrderList speed={simulatorSpeed()} isGuest={user.email === null} />
        </div>
      </main>
    </Page>
  );
}
