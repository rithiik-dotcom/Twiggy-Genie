import { redirect } from "next/navigation";
import { ConversationProvider } from "@/components/conversation";
import { allergenName } from "@/components/food-marks";
import { Logo } from "@/components/logo";
import { LookButton } from "@/components/look";
import { DeliveryChip, TabBar, TopLinks } from "@/components/navigation";
import { ShopProvider } from "@/components/shop";
import { DIET_NAMES } from "@/domain/food";
import { getPageProfile, getPageUser } from "@/server/page-user";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await getPageUser();
  if (!user) redirect("/login");
  const profile = await getPageProfile(user.id);
  return (
    <ShopProvider hasProfile={profile !== null}>
      <ConversationProvider key={user.id} userId={user.id}>
        <div className="flex h-dvh flex-col">
          <header style={{ viewTransitionName: "site-header" }} className="flex shrink-0 items-center justify-between gap-4 bg-brand px-4 py-2 lg:px-6">
            <Logo href="/chat" />
            {profile && <TopLinks />}
            <div className="flex min-w-0 items-center gap-1">
              {profile && (
                <DeliveryChip
                  address={`${profile.address}, ${profile.city}`}
                  rules={[
                    DIET_NAMES[profile.diet],
                    ...profile.allergens.map((name) => `no ${allergenName(name)}`),
                  ].join(", ")}
                />
              )}
              <LookButton />
            </div>
          </header>
          {children}
          {profile && <TabBar />}
        </div>
      </ConversationProvider>
    </ShopProvider>
  );
}
