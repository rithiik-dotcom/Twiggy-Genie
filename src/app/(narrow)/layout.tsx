import Link from "next/link";
import type { ReactNode } from "react";

export default function NarrowLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto max-w-md px-5 py-12">
      <Link href="/" className="mb-8 block text-lg font-semibold text-green-800">
        Twiggy Genie
      </Link>
      {children}
    </main>
  );
}
