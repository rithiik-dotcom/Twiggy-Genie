import Link from "next/link";
import { redirect } from "next/navigation";
import { getPageUser } from "@/server/page-user";

export default async function Home() {
  if (await getPageUser()) redirect("/profile");
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">
        Order food by just asking
      </h1>
      <p className="mt-3 text-stone-600">
        Tell Twiggy your diet and allergies once. Every order respects them.
      </p>
      <div className="mt-8 flex gap-3">
        <Link className="button" href="/signup">
          Create account
        </Link>
        <Link className="button-secondary" href="/login">
          Log in
        </Link>
      </div>
    </>
  );
}
