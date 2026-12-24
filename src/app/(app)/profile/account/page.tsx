import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountSettings } from "@/components/account-settings";
import { Page } from "@/components/motion/page";
import { Words } from "@/components/motion/text";
import { getPageUser } from "@/server/page-user";

export const metadata: Metadata = { title: "Account settings" };

export default async function AccountPage() {
  const user = await getPageUser();
  if (!user) redirect("/login");
  return (
    <Page>
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:py-10">
          <div>
            <Link href="/profile" className="button-quiet">
              <ArrowLeft className="size-4" aria-hidden="true" /> Profile
            </Link>
            <h1 className="mt-2 text-4xl leading-tight"><Words text="Account settings" /></h1>
          </div>
          <AccountSettings name={user.name} email={user.email} />
        </div>
      </main>
    </Page>
  );
}
