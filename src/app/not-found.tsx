import Link from "next/link";
import { Genie } from "@/components/art/genie";
import { Words } from "@/components/motion/text";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <Genie mood="lost" className="w-44" />
      <h1 className="mt-6 text-3xl leading-tight"><Words text="There is nothing in this bowl" /></h1>
      <p className="mt-2 text-muted">The page you wanted does not exist.</p>
      <Link href="/" className="button mt-6">
        Back to Twiggy
      </Link>
    </main>
  );
}
