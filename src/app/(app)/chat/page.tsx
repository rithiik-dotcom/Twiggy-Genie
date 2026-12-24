import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { hatFor } from "@/components/art/genie";
import { CartPanel } from "@/components/cart-panel";
import { Chat } from "@/components/chat";
import { Page } from "@/components/motion/page";
import { withAsk } from "@/domain/ask";
import { celebrationOn } from "@/domain/festivals";
import { getPageProfile, getPageUser } from "@/server/page-user";
import { celebrationDishes, MEAL_TITLES, mealTime, suggestDishes } from "@/server/suggestions";

export const metadata: Metadata = { title: "Genie" };

export default async function ChatPage({ searchParams }: PageProps<"/chat">) {
  const { ask, festival } = await searchParams;
  const user = await getPageUser();
  if (!user) redirect("/login");
  const profile = await getPageProfile(user.id);
  if (!profile) redirect(withAsk("/profile", ask));

  const now = new Date();
  const { greeting, meal } = mealTime(now);
  const suggestions = await suggestDishes(user.id, profile, now);
  const today = celebrationOn(now, typeof festival === "string" ? festival : undefined);
  const { title, line, scene } = today;
  const dishes = await celebrationDishes(
    profile,
    today.dishes,
    suggestions.map(({ dish }) => dish),
  );
  return (
    <Page>
      <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <Chat
          greeting={`${greeting}, ${user.name.split(" ")[0]}`}
          goodFor={MEAL_TITLES[meal]}
          suggestions={suggestions}
          celebration={{ title, line, scene, dishes }}
          hat={hatFor(today.id)}
          ask={typeof ask === "string" ? ask : ""}
        />
        <CartPanel />
      </main>
    </Page>
  );
}
