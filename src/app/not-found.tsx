import Link from "next/link";
import { DishArt } from "@/components/art/dish-art";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <DishArt name="Medu Vada" className="size-44 rounded-full" />
      <h1 className="mt-6 text-3xl leading-tight">There is nothing on this plate</h1>
      <p className="mt-2 text-muted">The page you wanted does not exist.</p>
      <Link href="/" className="button mt-6">
        Back to Twiggy
      </Link>
    </main>
  );
}
