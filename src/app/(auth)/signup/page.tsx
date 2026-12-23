import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { Page } from "@/components/motion/page";
import { getPageUser } from "@/server/page-user";

export const metadata: Metadata = { title: "Sign up" };

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  if (await getPageUser()) redirect("/chat");
  const { ask } = await searchParams;
  return (
    <Page>
      <div className="rise-in">
        <AuthForm mode="signup" ask={typeof ask === "string" ? ask : ""} />
      </div>
    </Page>
  );
}
