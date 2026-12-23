import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/logout-button";
import { McpToken } from "@/components/mcp-token";
import { ProfileForm } from "@/components/profile-form";
import { getPageProfile, getPageUser } from "@/server/page-user";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage({ searchParams }: PageProps<"/profile">) {
  const user = await getPageUser();
  if (!user) redirect("/login");
  const [profile, { ask }, requestHeaders] = await Promise.all([
    getPageProfile(user.id),
    searchParams,
    headers(),
  ]);
  const host = requestHeaders.get("host") ?? "";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "http";
  return (
    <main className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl space-y-10 px-4 py-8 sm:py-10">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-4xl leading-tight">
              {profile ? `Hi, ${user.name}` : `Welcome, ${user.name}`}
            </h1>
            <p className="mt-1 text-muted">
              {profile
                ? "Every search and every order follows what you set here."
                : "Three quick things, so every dish Genie finds is one you can eat."}
            </p>
          </div>
          <LogoutButton />
        </div>
        <ProfileForm profile={profile} ask={typeof ask === "string" ? ask : ""} />
        {profile && <McpToken url={`${protocol}://${host}/mcp`} />}
      </div>
    </main>
  );
}
