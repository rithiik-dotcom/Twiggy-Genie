import Link from "next/link";

/** A bowl whose steam curls up into a twig. */
export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex shrink-0 items-center gap-2.5 text-xl font-bold tracking-tight">
      <svg viewBox="0 0 40 40" className="size-9" aria-hidden="true">
        <rect width="40" height="40" rx="11" fill="var(--action)" />
        <path d="M7 22h26c0 7-5 11.500-10 12h-6C12 33.500 7 29 7 22Z" fill="var(--brand)" />
        <path d="M20 19c-5-3-4-7 0-8.500" fill="none" stroke="#fff" strokeWidth="2.800" strokeLinecap="round" />
        <path d="M20 11c0-5 4-7 10-7 0 6-4 9-10 7Z" fill="#fff" />
      </svg>
      <span className="pt-0.5">Twiggy Genie</span>
    </Link>
  );
}
