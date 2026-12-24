"use client";

import { MapPin, MessageCircle, Plug, ReceiptText, Store, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef } from "react";
import { BACK, FORWARD } from "./motion/page";

const PAGES = [
  { href: "/chat", label: "Genie", Icon: MessageCircle },
  { href: "/restaurants", label: "Restaurants", Icon: Store },
  { href: "/orders", label: "Orders", Icon: ReceiptText },
  { href: "/connect", label: "Connect AI", Icon: Plug },
  { href: "/profile", label: "Profile", Icon: UserRound },
];

function useCurrentPage() {
  const path = usePathname();
  const now = PAGES.findIndex(({ href }) => path.startsWith(href));
  return PAGES.map((page, i) => ({
    ...page,
    current: i === now ? ("page" as const) : undefined,
    // Pages slide the way the links lie: to the right means forward.
    transitionTypes: i > now ? FORWARD : BACK,
  }));
}

export function TopLinks() {
  const pages = useCurrentPage();
  const nav = useRef<HTMLElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const now = pages.findIndex(({ current }) => current);

  // One dark pill slides between the links. Without it, the link is dark itself.
  useLayoutEffect(() => {
    function place() {
      const link = nav.current?.querySelector<HTMLElement>('[aria-current="page"]');
      if (!pill.current || !nav.current) return;
      pill.current.style.opacity = link ? "1" : "0";
      if (!link) return;
      pill.current.style.width = `${link.offsetWidth}px`;
      pill.current.style.transform = `translateX(${link.offsetLeft}px)`;
      nav.current.dataset.pill = "";
    }
    place();
    // Links change their size when the font arrives or the window does.
    const observer = new ResizeObserver(place);
    if (nav.current) observer.observe(nav.current);
    return () => observer.disconnect();
  }, [now]);

  return (
    <nav ref={nav} aria-label="Main" className="group/nav relative hidden gap-1 lg:flex">
      <span ref={pill} aria-hidden="true" className="absolute inset-y-0 left-0 rounded-xl bg-night opacity-0 transition-[transform,width] duration-400 ease-[cubic-bezier(0.25,1.3,0.5,1)]" />
      {pages.map(({ href, label, Icon, current, transitionTypes }) => (
        <Link
          key={href}
          href={href}
          transitionTypes={transitionTypes}
          aria-current={current}
          className="relative flex min-h-11 items-center gap-2 rounded-xl px-4 pt-0.5 font-semibold transition-colors duration-300 not-aria-[current=page]:hover:bg-ink/8 aria-[current=page]:text-white group-not-data-pill/nav:aria-[current=page]:bg-night"
        >
          <Icon className="nav-icon -mt-0.5 size-5" aria-hidden="true" /> {label}
        </Link>
      ))}
    </nav>
  );
}

export function TabBar() {
  const pages = useCurrentPage();
  const now = pages.findIndex(({ current }) => current);
  return (
    <nav
      aria-label="Main"
      style={{ viewTransitionName: "tab-bar" }}
      className="relative grid shrink-0 grid-cols-5 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {now >= 0 && (
        <span
          aria-hidden="true"
          className="absolute top-0 left-0 flex w-1/5 justify-center transition-transform duration-400 ease-[cubic-bezier(0.25,1.3,0.5,1)]"
          style={{ transform: `translateX(${now * 100}%)` }}
        >
          <span className="h-1 w-10 rounded-b-full bg-action" />
        </span>
      )}
      {pages.map(({ href, label, Icon, current, transitionTypes }) => (
        <Link
          key={href}
          href={href}
          transitionTypes={transitionTypes}
          aria-current={current}
          className="flex h-15 flex-col items-center justify-center gap-0.5 text-[13px] font-medium text-muted aria-[current=page]:font-bold aria-[current=page]:text-action-text"
        >
          <Icon className="nav-icon size-6" aria-hidden="true" /> {label}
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
      <MapPin className="hidden size-5 shrink-0 sm:block" aria-hidden="true" />
    </Link>
  );
}
