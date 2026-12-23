import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CartPanel } from "@/components/cart-panel";
import { Chat } from "@/components/chat";
import { Page } from "@/components/motion/page";
import { withAsk } from "@/domain/ask";
import { getPageProfile, getPageUser } from "@/server/page-user";
import { MEAL_TITLES, mealTime, suggestDishes } from "@/server/suggestions";

export const metadata: Metadata = { title: "Genie" };

export default async function ChatPage({ searchParams }: PageProps<"/chat">) {
  const { ask } = await searchParams;
  const user = await getPageUser();
  if (!user) redirect("/login");
  const profile = await getPageProfile(user.id);
  if (!profile) redirect(withAsk("/profile", ask));

  const now = new Date();
  const { greeting, meal } = mealTime(now);
  return (
    <Page>
      <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <Chat
          greeting={`${greeting}, ${user.name.split(" ")[0]}`}
          goodFor={MEAL_TITLES[meal]}
          suggestions={await suggestDishes(user.id, profile, now)}
          ask={typeof ask === "string" ? ask : ""}
        />
        <CartPanel />
      </main>
    </Page>
  );
}
