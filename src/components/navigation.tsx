"use client";

import { MapPin, MessageCircle, Plug, ReceiptText, Store, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const PAGES = [
  { href: "/chat", label: "Genie", Icon: MessageCircle },
  { href: "/restaurants", label: "Restaurants", Icon: Store },
  { href: "/orders", label: "Orders", Icon: ReceiptText },
  { href: "/connect", label: "Connect AI", Icon: Plug },
  { href: "/profile", label: "Profile", Icon: UserRound },
];

function useCurrentPage() {
  const path = usePathname();
  return (href: string) => (path.startsWith(href) ? "page" : undefined);
}

export function TopLinks() {
  const current = useCurrentPage();
  return (
    <nav aria-label="Main" className="hidden gap-1 lg:flex">
      {PAGES.map(({ href, label, Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={current(href)}
          className="flex min-h-11 items-center gap-2 rounded-xl px-4 pt-0.5 font-semibold hover:bg-ink/8 aria-[current=page]:bg-ink aria-[current=page]:text-white"
        >
          <Icon className="-mt-0.5 size-5" aria-hidden="true" /> {label}
        </Link>
      ))}
    </nav>
  );
}

export function TabBar() {
  const current = useCurrentPage();
  return (
    <nav
      aria-label="Main"
      className="grid shrink-0 grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {PAGES.map(({ href, label, Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={current(href)}
          className="flex h-15 flex-col items-center justify-center gap-0.5 text-[13px] font-medium text-muted aria-[current=page]:font-bold aria-[current=page]:text-chilli"
        >
          <Icon className="size-6" aria-hidden="true" /> {label}
        </Link>
      ))}
    </nav>
  );
}

export function DeliveryChip({ address, rules }: { address: string; rules: string }) {
  return (
    <Link href="/profile" className="flex min-w-0 items-center gap-2 rounded-xl px-2 py-1 text-right text-base leading-tight hover:bg-ink/8">
      <span className="min-w-0">
        <span className="block truncate font-semibold">{address}</span>
        <span className="block truncate text-sm">{rules}</span>
      </span>
      <MapPin className="size-5 shrink-0" aria-hidden="true" />
    </Link>
  );
}
