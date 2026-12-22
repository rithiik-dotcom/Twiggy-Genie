import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/logout-button";
import { McpToken } from "@/components/mcp-token";
import { ProfileForm } from "@/components/profile-form";
import { getPageUser } from "@/server/page-user";
import { getProfile } from "@/server/profiles";

export default async function ProfilePage() {
  const user = await getPageUser();
  if (!user) redirect("/login");
  return (
    <>
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">Hi, {user.name}</h1>
        <LogoutButton />
      </div>
      <p className="mt-2 text-stone-600">
        Your diet, allergies and address for every order.
      </p>
      <ProfileForm profile={await getProfile(user.id)} />
      <McpToken />
    </>
  );
}
