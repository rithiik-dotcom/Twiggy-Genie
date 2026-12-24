import { Settings, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Addresses } from "@/components/addresses";
import { Page } from "@/components/motion/page";
import { nth, Words } from "@/components/motion/text";
import { LogoutButton } from "@/components/logout-button";
import { LookPicker } from "@/components/look";
import { ProfileForm } from "@/components/profile-form";
import { listAddresses } from "@/server/addresses";
import { getPageProfile, getPageUser } from "@/server/page-user";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage({ searchParams }: PageProps<"/profile">) {
  const user = await getPageUser();
  if (!user) redirect("/login");
  const [profile, { ask }] = await Promise.all([
    getPageProfile(user.id),
    searchParams,
  ]);
  const addresses = profile ? await listAddresses(user.id) : [];
  const isGuest = user.email === null;
  return (
    <Page>
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-10 px-4 py-8 sm:py-10">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-4xl leading-tight">
                <Words text={isGuest ? "Demo profile" : profile ? `Hi, ${user.name}` : `Welcome, ${user.name}`} />
              </h1>
              <p className="rise-in mt-1 text-muted" style={nth(2)}>
                {isGuest
                  ? "Change anything here and see how the menus and Genie follow it."
                  : profile
                  ? "Every search and every order follows what you set here."
                  : "Three quick things, so every dish Genie finds is one you can eat."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {profile && (
                <Link href="/wallet" className="button-secondary">
                  <Wallet className="size-4" aria-hidden="true" /> Wallet
                </Link>
              )}
              <Link href="/profile/account" className="button-secondary">
                <Settings className="size-4" aria-hidden="true" /> Account settings
              </Link>
              <LogoutButton label={isGuest ? "Leave the demo" : "Log out"} />
            </div>
          </div>
          {profile && <Addresses addresses={addresses} />}
          <ProfileForm profile={profile} ask={typeof ask === "string" ? ask : ""} />
          {profile && (
            <section>
              <h2 className="text-2xl">How the app looks</h2>
              <p className="mt-1 mb-4 text-muted">Saved on this device.</p>
              <LookPicker />
            </section>
          )}
          {profile && (
            <section className="card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
              <div>
                <h2 className="text-2xl">Order from another assistant</h2>
                <p className="mt-1 text-muted">Set up Claude, Cursor or any MCP app in a few minutes.</p>
              </div>
              <Link href="/connect" className="button-secondary">
                Connect your AI
              </Link>
            </section>
          )}
        </div>
      </main>
    </Page>
  );
}
