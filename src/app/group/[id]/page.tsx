import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GroupOrder } from "@/components/group-order";
import { Logo } from "@/components/logo";
import { LookButton } from "@/components/look";
import { groupMenu, viewGroup } from "@/server/groups";
import { HttpError } from "@/server/http";
import { getPageProfile, getPageUser, getPageVisitor } from "@/server/page-user";

export const metadata: Metadata = {
  title: "Group order",
  // The link is the key to the group, so it must not end up in a search engine.
  robots: { index: false, follow: false },
};

export default async function GroupPage({ params }: PageProps<"/group/[id]">) {
  const { id } = await params;
  const visitor = await getPageVisitor();
  const [group, menu, user] = await Promise.all([
    viewGroup(id, visitor),
    groupMenu(id, visitor),
    getPageUser(),
  ]).catch((error) => {
    if (error instanceof HttpError && error.status === 404) notFound();
    throw error;
  });
  const profile = user ? await getPageProfile(user.id) : null;
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between gap-4 bg-brand px-4 py-2 lg:px-6">
        <Logo href={user ? "/chat" : "/"} />
        <LookButton />
      </header>
      <GroupOrder
        initial={group}
        dishes={menu?.dishes.toSorted((a, b) => b.rating - a.rating) ?? null}
        guess={{
          name: user?.name ?? "",
          diet: profile?.diet ?? null,
          allergens: profile?.allergens ?? [],
        }}
      />
    </div>
  );
}
