import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/motion/page";
import { Words } from "@/components/motion/text";
import { WalletView } from "@/components/wallet-view";
import { requirePageProfile } from "@/server/page-user";
import { viewWallet } from "@/server/wallet";

export const metadata: Metadata = { title: "Twiggy Wallet" };

export default async function WalletPage() {
  const { user } = await requirePageProfile();
  const wallet = await viewWallet(user.id);
  return (
    <Page>
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
          <Link href="/orders" className="button-quiet">
            <ArrowLeft className="size-4" aria-hidden="true" /> Orders
          </Link>
          <h1 className="mt-2 text-4xl leading-tight"><Words text="Twiggy Wallet" /></h1>
          <WalletView initial={wallet} />
        </div>
      </main>
    </Page>
  );
}
