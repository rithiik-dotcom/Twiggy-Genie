import Link from "next/link";
import { redirect } from "next/navigation";
import { Chat } from "@/components/chat";
import { getPageUser } from "@/server/page-user";
import { getProfile } from "@/server/profiles";

export default async function ChatPage() {
  const user = await getPageUser();
  if (!user) redirect("/login");
  const profile = await getProfile(user.id);
  if (!profile) redirect("/profile");

  return (
    <div className="mx-auto flex h-dvh max-w-5xl flex-col px-4">
      <header className="flex items-center justify-between py-4">
        <h1 className="text-lg font-semibold text-green-800">Twiggy Genie</h1>
        <Link href="/profile" className="text-sm underline">
          {profile.city}, {profile.diet}
        </Link>
      </header>
      <Chat />
    </div>
  );
}
